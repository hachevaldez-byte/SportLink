import type { FastifyInstance } from 'fastify';
import {
  ORG_TYPE_LABELS,
  createAbonoSchema,
  createCategorySchema,
  createChargeSchema,
  createVenueSchema,
  detectScheduleConflicts,
  generateWeeklyFixtureSuggestions,
  getDefaultEnabledStats,
  getSportCatalogItem,
  validateNewAbono,
} from '@rostersport/shared';
import { prisma } from '../lib/prisma.js';
import { evaluateOrgSubscription, requireRoles } from '../lib/auth-guard.js';
import { nextFolio } from '../lib/folios.js';
import { hashPassword } from '../lib/password.js';
import { notifyMany, sendNotification } from '../services/notifications.js';
import { createMercadoPagoPreference, isMercadoPagoEnabled, verifyMercadoPagoWebhookSignature } from '../services/mercadopago.js';
import { recalculateCategoryAndTournamentRatings } from '../services/ratings-service.js';
import { broadcastToTournament } from '../lib/ws.js';

async function getMyOrg(userId: string) {
  return prisma.organizacion.findFirst({ where: { ownerUserId: userId } });
}

export async function organizationsRoutes(app: FastifyInstance) {
  const guard = [requireRoles('organizador', 'super_admin')];

  app.get('/api/organizations/my', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });

    const sub = await evaluateOrgSubscription(org.id);

    const [sedes, torneos, arbitros, cargos, mpEnabled] = await Promise.all([
      prisma.sede.findMany({
        where: { organizacionId: org.id },
        include: { espacios: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.torneo.findMany({
        where: { organizacionId: org.id },
        include: {
          deporte: true,
          modalidad: true,
          categorias: true,
          categoriasEquipo: {
            include: {
              equipo: { select: { id: true, folio: true, nombre: true } },
              jugadores: {
                where: { activo: true },
                include: {
                  jugador: {
                    include: {
                      relaciones: { where: { estado: 'ACTIVO' }, include: { equipo: { select: { folio: true, nombre: true } } } },
                      revisionesDocumentales: true,
                    },
                  },
                },
              },
            },
          },
          partidos: {
            include: {
              equipoLocal: { include: { equipo: { select: { folio: true, nombre: true } } } },
              equipoVisitante: { include: { equipo: { select: { folio: true, nombre: true } } } },
              sede: true,
              espacioJuego: true,
              arbitro: { select: { id: true, nombre: true, email: true } },
              auditorias: { orderBy: { creadoEn: 'desc' }, take: 5 },
            },
            orderBy: [{ jornadaNumero: 'desc' }, { fechaHora: 'asc' }],
          },
          revisionesDocumentales: {
            include: {
              jugador: {
                select: {
                  id: true,
                  folio: true,
                  nombreCompleto: true,
                  sinCurpValidada: true,
                  alertaDuplicadoExt: true,
                  doc1Path: true,
                  doc2Path: true,
                  doc1Tipo: true,
                  doc2Tipo: true,
                  fotoPath: true,
                  relaciones: {
                    include: { equipo: { select: { folio: true, nombre: true } } },
                    orderBy: { fechaAlta: 'desc' },
                  },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.arbitroTorneo.findMany({
        where: { organizacionId: org.id },
        include: {
          usuario: { select: { id: true, email: true, nombre: true, activo: true } },
          torneo: { select: { id: true, folio: true, nombre: true } },
        },
      }),
      prisma.cargoOrganizacion.findMany({
        where: { organizacionId: org.id },
        include: {
          torneo: { select: { folio: true, nombre: true } },
          categoriaEquipo: { include: { equipo: { select: { id: true, folio: true, nombre: true } } } },
          partido: { select: { folio: true, jornadaNumero: true } },
          abonos: { orderBy: { fecha: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      isMercadoPagoEnabled(),
    ]);

    // Build operational alerts (multi-team players & players without validated CURP)
    const alerts: Array<{ tipo: string; jugadorFolio: string; jugadorNombre: string; torneoFolio: string; detalle: string }> = [];
    for (const t of torneos) {
      const seen = new Set<string>();
      for (const ce of t.categoriasEquipo) {
        for (const jc of ce.jugadores) {
          const j = jc.jugador;
          if (seen.has(`${t.id}:${j.id}`)) continue;
          seen.add(`${t.id}:${j.id}`);
          if (j.sinCurpValidada) {
            alerts.push({
              tipo: 'SIN_CURP_VALIDADA',
              jugadorFolio: j.folio,
              jugadorNombre: j.nombreCompleto,
              torneoFolio: t.folio,
              detalle: j.alertaDuplicadoExt
                ? 'Sin CURP validada + posible duplicado detectado (revisión obligatoria).'
                : 'Sin CURP validada — revisión documental requerida.',
            });
          }
          if (j.relaciones.length > 1) {
            alerts.push({
              tipo: 'MULTIEQUIPO',
              jugadorFolio: j.folio,
              jugadorNombre: j.nombreCompleto,
              torneoFolio: t.folio,
              detalle: `Activo simultáneamente en: ${j.relaciones.map((r) => `${r.equipo.nombre} (${r.equipo.folio})`).join(', ')}.`,
            });
          }
        }
      }
    }

    return {
      organizacion: { ...org, estadoSuscripcion: sub.effectiveStatus },
      canWrite: sub.canWrite,
      mercadopagoEnabled: mpEnabled,
      sedes,
      torneos: torneos.map((t) => ({
        ...t,
        tarifaArbitrajeDefault: Number(t.tarifaArbitrajeDefault),
        categorias: t.categorias.map((c) => ({
          ...c,
          tarifaArbitraje: c.tarifaArbitraje ? Number(c.tarifaArbitraje) : null,
        })),
      })),
      arbitros,
      cargos: cargos.map((c) => ({
        ...c,
        montoTotal: Number(c.montoTotal),
        totalAbonado: Number(c.totalAbonado),
        saldoPendiente: Number(c.saldoPendiente),
        abonos: c.abonos.map((a) => ({ ...a, monto: Number(a.monto) })),
      })),
      alertas: alerts,
    };
  });

  app.patch('/api/organizations/my', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });

    const body = (req.body ?? {}) as {
      nombre?: string;
      etiquetaTipo?: string;
      descripcion?: string;
      ratingsPublicos?: boolean;
      bloquearEquiposConAdeudo?: boolean;
      logoPath?: string;
    };

    const etiquetaTipo =
      body.etiquetaTipo && (ORG_TYPE_LABELS as readonly string[]).includes(body.etiquetaTipo)
        ? body.etiquetaTipo
        : undefined;

    const updated = await prisma.organizacion.update({
      where: { id: org.id },
      data: {
        ...(body.nombre ? { nombre: body.nombre.trim() } : {}),
        ...(etiquetaTipo ? { etiquetaTipo } : {}),
        ...(body.descripcion !== undefined ? { descripcion: body.descripcion } : {}),
        ...(body.ratingsPublicos !== undefined ? { ratingsPublicos: Boolean(body.ratingsPublicos) } : {}),
        ...(body.bloquearEquiposConAdeudo !== undefined
          ? { bloquearEquiposConAdeudo: Boolean(body.bloquearEquiposConAdeudo) }
          : {}),
        ...(body.logoPath !== undefined ? { logoPath: body.logoPath } : {}),
      },
    });
    return { organizacion: updated };
  });

  /**
   * Mercado Pago checkout preference (disabled by default behind MERCADOPAGO_ENABLED=false).
   */
  app.post('/api/organizations/subscription/checkout', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const { planId } = (req.body ?? {}) as { planId?: string };
    const plan = await prisma.planSuscripcion.findUnique({ where: { id: planId ?? '' } });
    if (!plan) return reply.status(404).send({ error: 'Plan no encontrado.' });

    const res = await createMercadoPagoPreference({
      organizacionId: org.id,
      organizacionFolio: org.folio,
      planId: plan.id,
      planNombre: plan.nombre,
      precioMxn: Number(plan.precioMxn),
      payerEmail: req.authUser!.email,
    });
    return res;
  });

  /**
   * Idempotent Mercado Pago webhook endpoint (inactive when flag is off).
   */
  app.post('/api/webhooks/mercadopago', async (req, reply) => {
    if (!(await isMercadoPagoEnabled())) {
      return reply.status(200).send({ ignored: true, reason: 'MERCADOPAGO_ENABLED=false' });
    }
    const sig = req.headers['x-signature'] as string | undefined;
    const raw = JSON.stringify(req.body ?? {});
    if (!verifyMercadoPagoWebhookSignature(raw, sig)) {
      return reply.status(401).send({ error: 'Firma de webhook inválida.' });
    }
    const payload = req.body as { externalId?: string; organizacionId?: string; planId?: string; montoMxn?: number };
    if (!payload.externalId || !payload.organizacionId || !payload.planId) {
      return reply.status(400).send({ error: 'Payload incompleto.' });
    }
    const existing = await prisma.pagoSuscripcion.findUnique({ where: { externalId: payload.externalId } });
    if (existing) return { idempotent: true, pagoId: existing.id };

    const plan = await prisma.planSuscripcion.findUnique({ where: { id: payload.planId } });
    if (!plan) return reply.status(404).send({ error: 'Plan no encontrado.' });

    const nextExp = new Date();
    nextExp.setMonth(nextExp.getMonth() + plan.periodoMeses);

    await prisma.$transaction([
      prisma.pagoSuscripcion.create({
        data: {
          organizacionId: payload.organizacionId,
          planId: plan.id,
          montoMxn: payload.montoMxn ?? Number(plan.precioMxn),
          metodo: 'MERCADOPAGO',
          externalId: payload.externalId,
          estado: 'APROBADO',
          pagadoEn: new Date(),
        },
      }),
      prisma.organizacion.update({
        where: { id: payload.organizacionId },
        data: { estadoSuscripcion: 'ACTIVA', fechaVencimiento: nextExp, planId: plan.id },
      }),
    ]);

    return { ok: true };
  });

  // ===========================================================================
  // SEDES Y ESPACIOS DE JUEGO (OSM / LEAFLET — SIN COSTO DE API)
  // ===========================================================================
  app.post('/api/organizations/venues', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const sub = await evaluateOrgSubscription(org.id);
    if (!sub.canWrite) {
      return reply.status(402).send({ error: 'Suscripción vencida (modo solo lectura). Renueva para crear sedes.' });
    }

    const parsed = createVenueSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Datos de sede inválidos.', details: parsed.error.flatten() });
    }

    const sede = await prisma.sede.create({
      data: {
        organizacionId: org.id,
        nombre: parsed.data.nombre.trim(),
        direccion: parsed.data.direccion.trim(),
        lat: parsed.data.lat,
        lng: parsed.data.lng,
        notasAcceso: parsed.data.notasAcceso ?? null,
        espacios: {
          create: parsed.data.espacios.map((e) => ({
            nombre: e.nombre.trim(),
            tipoEtiqueta: e.tipoEtiqueta ?? null,
          })),
        },
      },
      include: { espacios: true },
    });

    return reply.status(201).send({ sede });
  });

  // ===========================================================================
  // TORNEOS, CATEGORÍAS Y SWITCHES DE ESTADÍSTICAS
  // ===========================================================================
  app.post('/api/organizations/tournaments', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const sub = await evaluateOrgSubscription(org.id);
    if (!sub.canWrite) {
      return reply.status(402).send({
        error: 'Tu organización está en modo solo lectura por suscripción vencida. Renueva para crear torneos.',
      });
    }

    const body = (req.body ?? {}) as {
      deporteId: string;
      modalidadId: string;
      nombre: string;
      temporada: string;
      descripcion?: string;
      tarifaArbitrajeDefault?: number;
      estadisticasConfig?: Record<string, boolean>;
      desempateConfig?: string[];
      minPartidosCalibracion?: number;
      bonoPlantillaTope?: number;
    };

    if (!body.deporteId || !body.modalidadId || !body.nombre || !body.temporada) {
      return reply.status(400).send({ error: 'deporteId, modalidadId, nombre y temporada son obligatorios.' });
    }

    const deporte = await prisma.deporte.findUnique({ where: { id: body.deporteId } });
    if (!deporte) return reply.status(404).send({ error: 'Deporte no encontrado.' });
    const catalog = getSportCatalogItem(deporte.clave);

    const torneo = await prisma.$transaction(async (tx) => {
      const folio = await nextFolio('TOR', tx);
      return tx.torneo.create({
        data: {
          folio,
          organizacionId: org.id,
          deporteId: body.deporteId,
          modalidadId: body.modalidadId,
          nombre: body.nombre.trim(),
          temporada: body.temporada.trim(),
          descripcion: body.descripcion?.trim() || null,
          estado: 'ACTIVO',
          tarifaArbitrajeDefault: Number(body.tarifaArbitrajeDefault ?? 0),
          estadisticasConfigJson: (body.estadisticasConfig ?? getDefaultEnabledStats(deporte.clave)) as object,
          desempateConfigJson: (body.desempateConfig ?? catalog?.desempateDefault ?? ['puntos', 'diferencia_goles']) as object,
          minPartidosCalibracion: Number(body.minPartidosCalibracion ?? 3),
          bonoPlantillaTope: Number(body.bonoPlantillaTope ?? 120),
        },
        include: { deporte: true, modalidad: true },
      });
    });

    return reply.status(201).send({
      torneo: { ...torneo, tarifaArbitrajeDefault: Number(torneo.tarifaArbitrajeDefault) },
    });
  });

  app.patch('/api/organizations/tournaments/:torneoId', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const sub = await evaluateOrgSubscription(org.id);
    if (!sub.canWrite) return reply.status(402).send({ error: 'Organización en modo solo lectura.' });

    const { torneoId } = req.params as { torneoId: string };
    const existing = await prisma.torneo.findFirst({ where: { id: torneoId, organizacionId: org.id } });
    if (!existing) return reply.status(404).send({ error: 'Torneo no encontrado.' });

    const body = (req.body ?? {}) as {
      nombre?: string;
      estado?: 'BORRADOR' | 'ACTIVO' | 'FINALIZADO';
      tarifaArbitrajeDefault?: number;
      estadisticasConfig?: Record<string, boolean>;
      desempateConfig?: string[];
      minPartidosCalibracion?: number;
    };

    const updated = await prisma.torneo.update({
      where: { id: torneoId },
      data: {
        ...(body.nombre ? { nombre: body.nombre.trim() } : {}),
        ...(body.estado ? { estado: body.estado } : {}),
        ...(body.tarifaArbitrajeDefault !== undefined ? { tarifaArbitrajeDefault: Number(body.tarifaArbitrajeDefault) } : {}),
        ...(body.estadisticasConfig ? { estadisticasConfigJson: body.estadisticasConfig as object } : {}),
        ...(body.desempateConfig ? { desempateConfigJson: body.desempateConfig as object } : {}),
        ...(body.minPartidosCalibracion !== undefined ? { minPartidosCalibracion: Number(body.minPartidosCalibracion) } : {}),
      },
    });
    return { torneo: { ...updated, tarifaArbitrajeDefault: Number(updated.tarifaArbitrajeDefault) } };
  });

  app.post('/api/organizations/tournaments/:torneoId/categories', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const sub = await evaluateOrgSubscription(org.id);
    if (!sub.canWrite) return reply.status(402).send({ error: 'Organización en modo solo lectura.' });

    const { torneoId } = req.params as { torneoId: string };
    const torneo = await prisma.torneo.findFirst({ where: { id: torneoId, organizacionId: org.id } });
    if (!torneo) return reply.status(404).send({ error: 'Torneo no encontrado.' });

    const parsed = createCategorySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Datos de categoría inválidos.', details: parsed.error.flatten() });
    }

    const created = await prisma.categoriaTorneo.create({
      data: {
        torneoId,
        nombre: parsed.data.nombre.trim(),
        rama: parsed.data.rama,
        reglaEdadTipo: parsed.data.reglaEdadTipo,
        anoMin: parsed.data.anoMin ?? null,
        anoMax: parsed.data.anoMax ?? null,
        fechaNacimientoMin: parsed.data.fechaNacimientoMin ? new Date(parsed.data.fechaNacimientoMin) : null,
        fechaNacimientoMax: parsed.data.fechaNacimientoMax ? new Date(parsed.data.fechaNacimientoMax) : null,
        formato: parsed.data.formato ?? 'todos_contra_todos_1',
        tarifaArbitraje: parsed.data.tarifaArbitraje ?? null,
      },
    });
    return reply.status(201).send({
      categoria: { ...created, tarifaArbitraje: created.tarifaArbitraje ? Number(created.tarifaArbitraje) : null },
    });
  });

  // ===========================================================================
  // OFICIALES / ÁRBITROS Y REVISIÓN DOCUMENTAL
  // ===========================================================================
  app.post('/api/organizations/tournaments/:torneoId/officials', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const sub = await evaluateOrgSubscription(org.id);
    if (!sub.canWrite) return reply.status(402).send({ error: 'Organización en modo solo lectura.' });

    const { torneoId } = req.params as { torneoId: string };
    const torneo = await prisma.torneo.findFirst({ where: { id: torneoId, organizacionId: org.id } });
    if (!torneo) return reply.status(404).send({ error: 'Torneo no encontrado.' });

    const { email, nombre, password } = (req.body ?? {}) as {
      email?: string;
      nombre?: string;
      password?: string;
    };
    if (!email || !nombre) return reply.status(400).send({ error: 'email y nombre son requeridos.' });
    const normEmail = email.trim().toLowerCase();

    let user = await prisma.usuario.findUnique({ where: { email: normEmail } });
    if (!user) {
      if (!password || password.length < 8) {
        return reply.status(400).send({ error: 'Contraseña (mín. 8 caracteres) requerida para crear nuevo oficial.' });
      }
      user = await prisma.usuario.create({
        data: {
          email: normEmail,
          nombre: nombre.trim(),
          passwordHash: hashPassword(password),
          rol: 'arbitro',
        },
      });
    }

    const link = await prisma.arbitroTorneo.upsert({
      where: { usuarioId_torneoId: { usuarioId: user.id, torneoId } },
      update: { activo: true },
      create: { usuarioId: user.id, organizacionId: org.id, torneoId, activo: true },
    });

    return reply.status(201).send({
      arbitro: { id: user.id, email: user.email, nombre: user.nombre, linkId: link.id },
    });
  });

  app.post('/api/organizations/tournaments/:torneoId/documents/:jugadorId/review', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const { torneoId, jugadorId } = req.params as { torneoId: string; jugadorId: string };
    const { estado, motivoRechazo } = (req.body ?? {}) as {
      estado?: 'APROBADO' | 'RECHAZADO';
      motivoRechazo?: string;
    };
    if (!estado || !['APROBADO', 'RECHAZADO'].includes(estado)) {
      return reply.status(400).send({ error: 'estado debe ser APROBADO o RECHAZADO.' });
    }
    if (estado === 'RECHAZADO' && (!motivoRechazo || motivoRechazo.trim().length < 4)) {
      return reply.status(400).send({ error: 'Indica el motivo del rechazo documental.' });
    }

    const torneo = await prisma.torneo.findFirst({ where: { id: torneoId, organizacionId: org.id } });
    if (!torneo) return reply.status(404).send({ error: 'Torneo no encontrado.' });

    const review = await prisma.revisionDocumentalTorneo.upsert({
      where: { jugadorId_torneoId: { jugadorId, torneoId } },
      update: {
        estado,
        motivoRechazo: estado === 'RECHAZADO' ? motivoRechazo!.trim() : null,
        revisadoPorId: req.authUser!.sub,
        revisadoEn: new Date(),
      },
      create: {
        jugadorId,
        torneoId,
        estado,
        motivoRechazo: estado === 'RECHAZADO' ? motivoRechazo!.trim() : null,
        revisadoPorId: req.authUser!.sub,
        revisadoEn: new Date(),
      },
    });

    const jugador = await prisma.jugador.findUnique({
      where: { id: jugadorId },
      include: { equipoOrigen: true },
    });
    const targets: string[] = [];
    if (jugador?.usuarioId) targets.push(jugador.usuarioId);
    if (jugador?.equipoOrigen?.ownerUserId) targets.push(jugador.equipoOrigen.ownerUserId);

    await notifyMany(targets, {
      tipo: estado === 'APROBADO' ? 'DOCUMENTACION_APROBADA' : 'DOCUMENTACION_RECHAZADA',
      titulo:
        estado === 'APROBADO'
          ? `Documentación aprobada en ${torneo.nombre}`
          : `Documentación rechazada en ${torneo.nombre}`,
      mensaje:
        estado === 'APROBADO'
          ? `${jugador?.folio} está aprobado y elegible para jugar en ${torneo.nombre}.`
          : `${jugador?.folio} fue marcado no elegible: ${motivoRechazo}`,
    });

    return { revision: review };
  });

  // ===========================================================================
  // GENERADOR INTELIGENTE DE ROL SEMANAL + PUBLICACIÓN + ARBITRAJE AUTOMÁTICO
  // ===========================================================================
  app.post('/api/organizations/tournaments/:torneoId/fixture/suggest', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const { torneoId } = req.params as { torneoId: string };
    const body = (req.body ?? {}) as {
      categoriaTorneoId: string;
      availableTeamCatIds: string[];
      dobleJornada?: boolean;
    };

    const catTorneo = await prisma.categoriaTorneo.findFirst({
      where: { id: body.categoriaTorneoId, torneoId, torneo: { organizacionId: org.id } },
    });
    if (!catTorneo) return reply.status(404).send({ error: 'Categoría de torneo no encontrada.' });

    const [teams, matches] = await Promise.all([
      prisma.categoriaEquipo.findMany({
        where: { torneoId, categoriaTorneoId: catTorneo.id },
        include: { equipo: { select: { id: true, folio: true, nombre: true } } },
      }),
      prisma.partido.findMany({
        where: { torneoId, categoriaTorneoId: catTorneo.id },
      }),
    ]);

    const suggestion = generateWeeklyFixtureSuggestions({
      availableTeamCatIds: body.availableTeamCatIds ?? teams.map((t) => t.id),
      allTeams: teams.map((t) => ({
        categoriaEquipoId: t.id,
        equipoId: t.equipoId,
        nombre: `${t.equipo.nombre} — ${t.nombre}`,
        bloqueadoPorOrganizacion: t.bloqueadoPorOrganizacion,
      })),
      existingMatches: matches.map((m) => ({
        id: m.id,
        equipoLocalCatId: m.equipoLocalCatId,
        equipoVisitanteCatId: m.equipoVisitanteCatId,
        estado: m.estado,
        jornadaNumero: m.jornadaNumero,
      })),
      dobleJornada: Boolean(body.dobleJornada),
      vueltas: catTorneo.formato === 'todos_contra_todos_2' ? 2 : 1,
      excludeBlockedTeams: org.bloquearEquiposConAdeudo,
    });

    return suggestion;
  });

  app.post('/api/organizations/tournaments/:torneoId/matches', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const sub = await evaluateOrgSubscription(org.id);
    if (!sub.canWrite) return reply.status(402).send({ error: 'Organización en modo solo lectura.' });

    const { torneoId } = req.params as { torneoId: string };
    const torneo = await prisma.torneo.findFirst({ where: { id: torneoId, organizacionId: org.id } });
    if (!torneo) return reply.status(404).send({ error: 'Torneo no encontrado.' });

    const body = (req.body ?? {}) as {
      categoriaTorneoId: string;
      jornadaNumero: number;
      equipoLocalCatId: string;
      equipoVisitanteCatId: string;
      sedeId?: string | null;
      espacioJuegoId?: string | null;
      arbitroUserId?: string | null;
      fechaHora?: string | null;
      estado?: 'PENDIENTE' | 'PROGRAMADO' | 'REPROGRAMADO';
      esDobleJornada?: boolean;
    };

    if (body.equipoLocalCatId === body.equipoVisitanteCatId) {
      return reply.status(400).send({ error: 'Un equipo no puede jugar contra sí mismo.' });
    }

    const partido = await prisma.$transaction(async (tx) => {
      const folio = await nextFolio('JGO', tx);
      return tx.partido.create({
        data: {
          folio,
          torneoId,
          categoriaTorneoId: body.categoriaTorneoId,
          jornadaNumero: Number(body.jornadaNumero || 1),
          equipoLocalCatId: body.equipoLocalCatId,
          equipoVisitanteCatId: body.equipoVisitanteCatId,
          sedeId: body.sedeId ?? null,
          espacioJuegoId: body.espacioJuegoId ?? null,
          arbitroUserId: body.arbitroUserId ?? null,
          fechaHora: body.fechaHora ? new Date(body.fechaHora) : null,
          estado: body.estado ?? (body.fechaHora ? 'PROGRAMADO' : 'PENDIENTE'),
          esDobleJornada: Boolean(body.esDobleJornada),
          publicado: false,
        },
        include: {
          equipoLocal: { select: { id: true, equipoId: true } },
          equipoVisitante: { select: { id: true, equipoId: true } },
        },
      });
    });

    // Check conflicts across same org matches on same day
    const sameDayConflicts = body.fechaHora
      ? detectScheduleConflicts(
          (
            await prisma.partido.findMany({
              where: { torneo: { organizacionId: org.id }, fechaHora: { not: null } },
              include: {
                equipoLocal: { select: { equipoId: true } },
                equipoVisitante: { select: { equipoId: true } },
              },
            })
          ).map((m) => ({
            id: m.id,
            equipoLocalCatId: m.equipoLocalCatId,
            equipoVisitanteCatId: m.equipoVisitanteCatId,
            clubLocalId: m.equipoLocal.equipoId,
            clubVisitanteId: m.equipoVisitante.equipoId,
            espacioJuegoId: m.espacioJuegoId,
            fechaHora: m.fechaHora,
          }))
        ).filter((c) => c.matchIds.includes(partido.id))
      : [];

    return reply.status(201).send({ partido, conflictos: sameDayConflicts });
  });

  /**
   * Publishes a set of matches (finalizes the weekly fixture):
   * 1. Marks matches as `publicado = true` & `estado = 'PROGRAMADO'`.
   * 2. Generates AUTOMATIC & IDEMPOTENT arbitraje charges (Organización -> Equipo) for both teams
   *    using the category/tournament fee — NEVER duplicates if rescheduled or republished!
   * 3. Sends push & in-app notifications to team owners and players.
   */
  app.post('/api/organizations/tournaments/:torneoId/fixture/publish', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const sub = await evaluateOrgSubscription(org.id);
    if (!sub.canWrite) return reply.status(402).send({ error: 'Organización en modo solo lectura.' });

    const { torneoId } = req.params as { torneoId: string };
    const { matchIds } = (req.body ?? {}) as { matchIds?: string[] };
    if (!Array.isArray(matchIds) || matchIds.length === 0) {
      return reply.status(400).send({ error: 'Debes indicar al menos un partido a publicar.' });
    }

    const torneo = await prisma.torneo.findFirst({ where: { id: torneoId, organizacionId: org.id } });
    if (!torneo) return reply.status(404).send({ error: 'Torneo no encontrado.' });

    const matches = await prisma.partido.findMany({
      where: { id: { in: matchIds }, torneoId },
      include: {
        categoriaTorneo: true,
        equipoLocal: {
          include: {
            equipo: true,
            jugadores: { where: { activo: true }, include: { jugador: { select: { usuarioId: true } } } },
          },
        },
        equipoVisitante: {
          include: {
            equipo: true,
            jugadores: { where: { activo: true }, include: { jugador: { select: { usuarioId: true } } } },
          },
        },
        sede: true,
        espacioJuego: true,
      },
    });

    const createdCharges: string[] = [];
    const skippedExistingCharges: string[] = [];

    for (const m of matches) {
      await prisma.partido.update({
        where: { id: m.id },
        data: {
          publicado: true,
          publicadoEn: m.publicadoEn ?? new Date(),
          estado: m.estado === 'PENDIENTE' || m.estado === 'REPROGRAMADO' ? 'PROGRAMADO' : m.estado,
        },
      });

      const fee = Number(m.categoriaTorneo.tarifaArbitraje ?? torneo.tarifaArbitrajeDefault ?? 0);
      if (fee > 0) {
        for (const teamCatId of [m.equipoLocalCatId, m.equipoVisitanteCatId]) {
          const idemKey = `arbitraje:${m.id}:${teamCatId}`;
          const existing = await prisma.cargoOrganizacion.findUnique({
            where: { idempotencyKey: idemKey },
          });
          if (existing) {
            skippedExistingCharges.push(existing.folio);
          } else {
            const charge = await prisma.$transaction(async (tx) => {
              const folio = await nextFolio('COB', tx);
              return tx.cargoOrganizacion.create({
                data: {
                  folio,
                  organizacionId: org.id,
                  torneoId: torneo.id,
                  categoriaTorneoId: m.categoriaTorneoId,
                  categoriaEquipoId: teamCatId,
                  partidoId: m.id,
                  tipo: 'arbitraje',
                  concepto: `Arbitraje Jornada ${m.jornadaNumero} — ${m.folio}`,
                  montoTotal: fee,
                  totalAbonado: 0,
                  saldoPendiente: fee,
                  estado: 'PENDIENTE',
                  idempotencyKey: idemKey,
                  creadoPorId: req.authUser!.sub,
                },
              });
            });
            createdCharges.push(charge.folio);
          }
        }
      }

      // Notify both clubs + players
      const recipientIds: string[] = [
        m.equipoLocal.equipo.ownerUserId,
        m.equipoVisitante.equipo.ownerUserId,
        ...m.equipoLocal.jugadores.map((j) => j.jugador.usuarioId).filter((x): x is string => Boolean(x)),
        ...m.equipoVisitante.jugadores.map((j) => j.jugador.usuarioId).filter((x): x is string => Boolean(x)),
      ];

      const whenStr = m.fechaHora ? m.fechaHora.toISOString().slice(0, 16).replace('T', ' ') : 'Horario por confirmar';
      const whereStr = m.sede ? `${m.sede.nombre}${m.espacioJuego ? ` (${m.espacioJuego.nombre})` : ''}` : 'Sede por confirmar';

      await notifyMany(recipientIds, {
        tipo: 'ROL_PUBLICADO',
        titulo: `Rol publicado: ${m.equipoLocal.equipo.nombre} vs ${m.equipoVisitante.equipo.nombre}`,
        mensaje: `${torneo.nombre} (${m.folio}) — ${whenStr} en ${whereStr}.`,
        data: { partidoId: m.id, partidoFolio: m.folio, torneoId: torneo.id },
      });

      broadcastToTournament(torneo.id, 'fixture_published', { partidoId: m.id, folio: m.folio });
    }

    return {
      ok: true,
      publishedCount: matches.length,
      cargosArbitrajeCreados: createdCharges,
      cargosArbitrajeExistentesOmitidos: skippedExistingCharges,
    };
  });

  /**
   * Reschedules or updates schedule details of a match WITHOUT duplicating arbitraje charges,
   * notifying involved teams and players.
   */
  app.patch('/api/organizations/matches/:partidoId/schedule', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const { partidoId } = req.params as { partidoId: string };
    const body = (req.body ?? {}) as {
      fechaHora?: string | null;
      sedeId?: string | null;
      espacioJuegoId?: string | null;
      arbitroUserId?: string | null;
      estado?: 'PENDIENTE' | 'PROGRAMADO' | 'REPROGRAMADO';
      cancelarYRevertirArbitraje?: boolean;
    };

    const match = await prisma.partido.findFirst({
      where: { id: partidoId, torneo: { organizacionId: org.id } },
      include: {
        equipoLocal: { include: { equipo: true } },
        equipoVisitante: { include: { equipo: true } },
      },
    });
    if (!match) return reply.status(404).send({ error: 'Partido no encontrado.' });

    const updated = await prisma.partido.update({
      where: { id: partidoId },
      data: {
        ...(body.fechaHora !== undefined ? { fechaHora: body.fechaHora ? new Date(body.fechaHora) : null } : {}),
        ...(body.sedeId !== undefined ? { sedeId: body.sedeId } : {}),
        ...(body.espacioJuegoId !== undefined ? { espacioJuegoId: body.espacioJuegoId } : {}),
        ...(body.arbitroUserId !== undefined ? { arbitroUserId: body.arbitroUserId } : {}),
        ...(body.estado ? { estado: body.estado } : {}),
      },
    });

    if (body.cancelarYRevertirArbitraje) {
      await prisma.cargoOrganizacion.updateMany({
        where: { partidoId: match.id, tipo: 'arbitraje', totalAbonado: 0 },
        data: { estado: 'CANCELADO', saldoPendiente: 0 },
      });
    }

    if (match.publicado) {
      await notifyMany([match.equipoLocal.equipo.ownerUserId, match.equipoVisitante.equipo.ownerUserId], {
        tipo: 'CAMBIO_HORARIO_PARTIDO',
        titulo: `Cambio de programación en ${match.folio}`,
        mensaje: `Se actualizó el horario/sede del partido ${match.folio}. Revisa el rol actualizado.`,
        data: { partidoId: match.id },
      });
    }

    return { partido: updated };
  });

  /**
   * Audited correction of an official match sheet by the organizer + full standings/ratings recalculation.
   */
  app.patch('/api/organizations/matches/:partidoId/correct', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const sub = await evaluateOrgSubscription(org.id);
    if (!sub.canWrite) return reply.status(402).send({ error: 'Organización en modo solo lectura.' });

    const { partidoId } = req.params as { partidoId: string };
    const body = (req.body ?? {}) as {
      motivo: string;
      marcadorLocal: number;
      marcadorVisitante: number;
      setsLocal?: number;
      setsVisitante?: number;
      estado?: 'JUGADO' | 'DEFAULT';
      detalleMarcadorJson?: Record<string, unknown>;
      estadisticasJugadores?: Array<{
        jugadorId: string;
        categoriaEquipoId: string;
        statsJson: Record<string, number>;
        asistio?: boolean;
        esMvp?: boolean;
      }>;
    };

    if (!body.motivo || body.motivo.trim().length < 5) {
      return reply.status(400).send({ error: 'Debes indicar el motivo de la corrección auditada del acta.' });
    }

    const existing = await prisma.partido.findFirst({
      where: { id: partidoId, torneo: { organizacionId: org.id } },
      include: { estadisticas: true },
    });
    if (!existing) return reply.status(404).send({ error: 'Partido no encontrado.' });

    const antesJson = {
      marcadorLocal: existing.marcadorLocal,
      marcadorVisitante: existing.marcadorVisitante,
      setsLocal: existing.setsLocal,
      setsVisitante: existing.setsVisitante,
      estado: existing.estado,
      estadisticas: existing.estadisticas.map((e) => ({
        jugadorId: e.jugadorId,
        statsJson: e.statsJson,
        esMvp: e.esMvp,
      })),
    };

    const updated = await prisma.$transaction(async (tx) => {
      const m = await tx.partido.update({
        where: { id: partidoId },
        data: {
          marcadorLocal: Number(body.marcadorLocal),
          marcadorVisitante: Number(body.marcadorVisitante),
          setsLocal: Number(body.setsLocal ?? existing.setsLocal),
          setsVisitante: Number(body.setsVisitante ?? existing.setsVisitante),
          estado: body.estado ?? 'JUGADO',
          detalleMarcadorJson: (body.detalleMarcadorJson ?? existing.detalleMarcadorJson ?? {}) as object,
          actaFinalizadaEn: existing.actaFinalizadaEn ?? new Date(),
        },
      });

      if (Array.isArray(body.estadisticasJugadores)) {
        for (const st of body.estadisticasJugadores) {
          await tx.estadisticaPartidoJugador.upsert({
            where: { partidoId_jugadorId: { partidoId, jugadorId: st.jugadorId } },
            update: {
              statsJson: st.statsJson as object,
              asistio: st.asistio ?? true,
              esMvp: Boolean(st.esMvp),
            },
            create: {
              partidoId,
              jugadorId: st.jugadorId,
              categoriaEquipoId: st.categoriaEquipoId,
              statsJson: st.statsJson as object,
              asistio: st.asistio ?? true,
              esMvp: Boolean(st.esMvp),
            },
          });
        }
      }

      const audit = await tx.auditoriaActa.create({
        data: {
          partidoId,
          actorUserId: req.authUser!.sub,
          motivo: body.motivo.trim(),
          antesJson: antesJson as object,
          despuesJson: {
            marcadorLocal: m.marcadorLocal,
            marcadorVisitante: m.marcadorVisitante,
            setsLocal: m.setsLocal,
            setsVisitante: m.setsVisitante,
            estado: m.estado,
            estadisticasJugadores: body.estadisticasJugadores ?? null,
          } as object,
        },
      });

      return { partido: m, auditoria: audit };
    });

    await recalculateCategoryAndTournamentRatings(existing.torneoId, existing.categoriaTorneoId);
    broadcastToTournament(existing.torneoId, 'match_corrected', {
      partidoId: existing.id,
      folio: existing.folio,
    });

    return updated;
  });

  // ===========================================================================
  // CAPA B — COBROS ORGANIZACIÓN -> EQUIPO (ABONOS PARCIALES + BLOQUEO POR ADEUDO)
  // ===========================================================================
  app.post('/api/organizations/charges', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const sub = await evaluateOrgSubscription(org.id);
    if (!sub.canWrite) return reply.status(402).send({ error: 'Organización en modo solo lectura.' });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const parsed = createChargeSchema.safeParse(body);
    const torneoId = String(body.torneoId ?? '');
    const categoriaEquipoId = String(body.categoriaEquipoId ?? '');

    if (!parsed.success || !torneoId || !categoriaEquipoId) {
      return reply.status(400).send({ error: 'Datos del cargo inválidos.' });
    }

    const tipoValid = ['inscripcion', 'arbitraje', 'otro'].includes(parsed.data.tipo)
      ? (parsed.data.tipo as 'inscripcion' | 'arbitraje' | 'otro')
      : 'otro';

    const catEq = await prisma.categoriaEquipo.findUnique({
      where: { id: categoriaEquipoId },
      include: { equipo: true },
    });
    if (!catEq) return reply.status(404).send({ error: 'Equipo en torneo no encontrado.' });

    const created = await prisma.$transaction(async (tx) => {
      const folio = await nextFolio('COB', tx);
      return tx.cargoOrganizacion.create({
        data: {
          folio,
          organizacionId: org.id,
          torneoId,
          categoriaTorneoId: catEq.categoriaTorneoId,
          categoriaEquipoId,
          tipo: tipoValid,
          concepto: parsed.data.concepto.trim(),
          montoTotal: parsed.data.montoTotal,
          totalAbonado: 0,
          saldoPendiente: parsed.data.montoTotal,
          estado: 'PENDIENTE',
          fechaVencimiento: parsed.data.fechaVencimiento ? new Date(parsed.data.fechaVencimiento) : null,
          creadoPorId: req.authUser!.sub,
        },
      });
    });

    await sendNotification({
      usuarioId: catEq.equipo.ownerUserId,
      tipo: 'NUEVO_CARGO_ORGANIZACION',
      titulo: `Nuevo cargo de ${org.nombre}`,
      mensaje: `${created.folio} — ${created.concepto}: $${Number(created.montoTotal).toFixed(2)} MXN.`,
    });

    return reply.status(201).send({
      cargo: {
        ...created,
        montoTotal: Number(created.montoTotal),
        totalAbonado: Number(created.totalAbonado),
        saldoPendiente: Number(created.saldoPendiente),
      },
    });
  });

  app.post('/api/organizations/charges/:chargeId/abonos', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });

    const { chargeId } = req.params as { chargeId: string };
    const parsed = createAbonoSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: 'Datos de abono inválidos.' });

    const charge = await prisma.cargoOrganizacion.findFirst({
      where: { id: chargeId, organizacionId: org.id },
      include: { abonos: true, categoriaEquipo: { include: { equipo: true } } },
    });
    if (!charge) return reply.status(404).send({ error: 'Cargo no encontrado.' });

    const val = validateNewAbono(
      Number(charge.montoTotal),
      charge.abonos.map((a) => ({ monto: Number(a.monto) })),
      parsed.data.monto,
      charge.estado === 'CANCELADO'
    );
    if (!val.valid || !val.nextSummary) return reply.status(400).send({ error: val.error });

    const summary = val.nextSummary;
    const [abono, updatedCharge] = await prisma.$transaction([
      prisma.abonoCargoOrganizacion.create({
        data: {
          cargoId: charge.id,
          monto: parsed.data.monto,
          metodo: parsed.data.metodo,
          referencia: parsed.data.referencia ?? null,
          notas: parsed.data.notas ?? null,
          fecha: parsed.data.fecha ? new Date(parsed.data.fecha) : new Date(),
          registradoPorId: req.authUser!.sub,
        },
      }),
      prisma.cargoOrganizacion.update({
        where: { id: charge.id },
        data: {
          totalAbonado: summary.totalAbonado,
          saldoPendiente: summary.saldoPendiente,
          estado: summary.estado,
        },
      }),
    ]);

    await sendNotification({
      usuarioId: charge.categoriaEquipo.equipo.ownerUserId,
      tipo: 'ABONO_CARGO_ORGANIZACION',
      titulo:
        summary.estado === 'LIQUIDADO'
          ? `Cargo ${charge.folio} liquidado`
          : `Abono aplicado a ${charge.folio}`,
      mensaje: `Abono de $${parsed.data.monto.toFixed(2)}. Saldo pendiente: $${summary.saldoPendiente.toFixed(2)}.`,
    });

    return reply.status(201).send({
      abono: { ...abono, monto: Number(abono.monto) },
      cargo: {
        ...updatedCharge,
        montoTotal: Number(updatedCharge.montoTotal),
        totalAbonado: Number(updatedCharge.totalAbonado),
        saldoPendiente: Number(updatedCharge.saldoPendiente),
      },
    });
  });

  /**
   * Organization configurable team debt block (block/unblock team from fixture & match sheet).
   */
  app.patch('/api/organizations/team-categories/:catEqId/debt-block', { preHandler: guard }, async (req, reply) => {
    const org = await getMyOrg(req.authUser!.sub);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    const { catEqId } = req.params as { catEqId: string };
    const { bloqueado, motivo } = (req.body ?? {}) as { bloqueado?: boolean; motivo?: string };

    const catEq = await prisma.categoriaEquipo.findFirst({
      where: { id: catEqId, torneo: { organizacionId: org.id } },
    });
    if (!catEq) return reply.status(404).send({ error: 'Equipo en torneo no encontrado.' });

    const updated = await prisma.categoriaEquipo.update({
      where: { id: catEqId },
      data: {
        bloqueadoPorOrganizacion: Boolean(bloqueado),
        motivoBloqueoOrg: bloqueado ? motivo?.trim() || 'Bloqueado por adeudo con la organización' : null,
      },
    });

    return { categoriaEquipo: updated };
  });
}
