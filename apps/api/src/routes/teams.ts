import type { FastifyInstance } from 'fastify';
import {
  PRIVACY_NOTICE_VERSION,
  calculateChargeBalance,
  canBlockPlayerForDebt,
  createAbonoSchema,
  createCategorySchema,
  createChargeSchema,
  createPlayerSchema,
  evaluatePlayerEligibility,
  generateSyntheticExtCode,
  isMinorPlayer,
  maskCurp,
  maskPhone,
  nameSimilarity,
  normalizeCurp,
  toInitials,
  validateCurp,
  validateNewAbono,
} from '@rostersport/shared';
import { prisma } from '../lib/prisma.js';
import { requireRoles } from '../lib/auth-guard.js';
import { nextFolio } from '../lib/folios.js';
import { notifyMany, sendNotification } from '../services/notifications.js';
import {
  buildMaskedCredentialMeta,
  generateClubFinancialCsv,
  generateClubFinancialExcel,
  generateClubFinancialPdf,
  generateCredentialsCr80Pdf,
  type CredentialCardData,
  type FinancialReportRow,
} from '../services/documents.js';

async function getMyClub(userId: string) {
  return prisma.equipo.findFirst({ where: { ownerUserId: userId } });
}

function sanitizePlayerForClub(
  jugador: {
    id: string;
    folio: string;
    nombreCompleto: string;
    telefono: string;
    fechaNacimiento: Date;
    sexo: 'M' | 'F';
    tipoSangre: string;
    tipoIdentificador: string;
    curpNormalizada: string | null;
    codigoSinteticoExt: string | null;
    paisOrigen: string | null;
    sinCurpValidada: boolean;
    alertaDuplicadoExt: boolean;
    fotoPath: string | null;
    doc1Path: string | null;
    doc2Path: string | null;
    doc1Tipo: string | null;
    doc2Tipo: string | null;
    esMenor: boolean;
    tutorNombre: string | null;
    tutorContacto: string | null;
    equipoOrigenId: string | null;
    origenAceptadoPorEquipo: boolean;
    origenAceptadoPorJugador: boolean;
    bloqueadoGlobal: boolean;
  },
  clubId: string
) {
  const isAuthorizedOrigin =
    jugador.equipoOrigenId === clubId &&
    jugador.origenAceptadoPorEquipo &&
    jugador.origenAceptadoPorJugador;

  // Non-origin Team B NEVER receives the 2 ID docs or full sensitive details
  return {
    id: jugador.id,
    folio: jugador.folio,
    nombreCompleto: jugador.nombreCompleto,
    fechaNacimiento: jugador.fechaNacimiento.toISOString().slice(0, 10),
    sexo: jugador.sexo,
    tipoSangre: jugador.tipoSangre,
    tipoIdentificador: jugador.tipoIdentificador,
    sinCurpValidada: jugador.sinCurpValidada,
    alertaDuplicadoExt: jugador.alertaDuplicadoExt,
    esMenor: jugador.esMenor,
    fotoPath: jugador.fotoPath,
    bloqueadoGlobal: jugador.bloqueadoGlobal,
    esEquipoOrigen: jugador.equipoOrigenId === clubId,
    puedeVerDocumentos: isAuthorizedOrigin,
    telefono: isAuthorizedOrigin ? jugador.telefono : maskPhone(jugador.telefono),
    curp: isAuthorizedOrigin
      ? jugador.curpNormalizada ?? jugador.codigoSinteticoExt
      : maskCurp(jugador.curpNormalizada ?? jugador.codigoSinteticoExt),
    doc1Path: isAuthorizedOrigin ? jugador.doc1Path : null,
    doc2Path: isAuthorizedOrigin ? jugador.doc2Path : null,
    doc1Tipo: isAuthorizedOrigin ? jugador.doc1Tipo : null,
    doc2Tipo: isAuthorizedOrigin ? jugador.doc2Tipo : null,
    tutorNombre: isAuthorizedOrigin ? jugador.tutorNombre : null,
    tutorContacto: isAuthorizedOrigin ? jugador.tutorContacto : null,
  };
}

export async function teamsRoutes(app: FastifyInstance) {
  const guard = [requireRoles('equipo', 'super_admin')];

  app.get('/api/teams/my', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'No tienes un equipo/club registrado.' });

    const [categorias, relaciones, solicitudesPendientes, cargosOrg] = await Promise.all([
      prisma.categoriaEquipo.findMany({
        where: { equipoId: club.id },
        include: {
          deporte: { select: { id: true, clave: true, nombre: true } },
          modalidad: { select: { id: true, clave: true, nombre: true } },
          torneo: {
            select: {
              id: true,
              folio: true,
              nombre: true,
              estado: true,
              organizacion: { select: { folio: true, nombre: true, etiquetaTipo: true } },
            },
          },
          categoriaTorneo: { select: { id: true, nombre: true, rama: true } },
          jugadores: {
            where: { activo: true },
            include: { jugador: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.jugadorEquipoRelacion.findMany({
        where: { equipoId: club.id },
        include: {
          jugador: {
            include: {
              bloqueos: { where: { activo: true } },
              categorias: { where: { activo: true }, select: { categoriaEquipoId: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      // Requests where THIS club is Origin Team and Team B wants to add the player as 2nd team
      prisma.jugadorEquipoRelacion.findMany({
        where: {
          estado: 'PENDIENTE_AUTORIZACION_ORIGEN',
          jugador: { equipoOrigenId: club.id },
        },
        include: {
          equipo: { select: { id: true, folio: true, nombre: true } },
          jugador: { select: { id: true, folio: true, nombreCompleto: true } },
        },
      }),
      prisma.cargoOrganizacion.findMany({
        where: { categoriaEquipo: { equipoId: club.id } },
        include: {
          organizacion: { select: { folio: true, nombre: true } },
          torneo: { select: { folio: true, nombre: true } },
          categoriaEquipo: { select: { nombre: true } },
          abonos: { orderBy: { fecha: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      equipo: club,
      categorias: categorias.map((c) => ({
        ...c,
        cobrosJugadoresHabilitados: Boolean(c.torneoId && !c.sinTorneo),
        jugadores: c.jugadores.map((jc) => ({
          ...jc,
          jugador: sanitizePlayerForClub(jc.jugador, club.id),
        })),
      })),
      bancoJugadores: relaciones.map((r) => ({
        relacionId: r.id,
        tipo: r.tipo,
        estado: r.estado,
        esOrigenAceptadoPorClub: r.esOrigenAceptadoPorClub,
        esOrigenAceptadoPorJugador: r.esOrigenAceptadoPorJugador,
        puedeSolicitarSerOrigen:
          r.estado === 'ACTIVO' && r.jugador.equipoOrigenId === null && !r.esOrigenAceptadoPorClub,
        fechaAlta: r.fechaAlta,
        fechaBaja: r.fechaBaja,
        motivoBaja: r.motivoBaja,
        categoriasIds: r.jugador.categorias.map((c) => c.categoriaEquipoId),
        bloqueosActivos: r.jugador.bloqueos,
        jugador: sanitizePlayerForClub(r.jugador, club.id),
      })),
      solicitudesSegundoEquipo: solicitudesPendientes,
      cargosOrganizaciones: cargosOrg.map((c) => ({
        ...c,
        montoTotal: Number(c.montoTotal),
        totalAbonado: Number(c.totalAbonado),
        saldoPendiente: Number(c.saldoPendiente),
        abonos: c.abonos.map((a) => ({ ...a, monto: Number(a.monto) })),
      })),
    };
  });

  app.patch('/api/teams/my', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const body = (req.body ?? {}) as {
      nombre?: string;
      nombreCorto?: string;
      ciudad?: string;
      descripcion?: string;
      logoPath?: string;
    };
    const updated = await prisma.equipo.update({
      where: { id: club.id },
      data: {
        ...(body.nombre ? { nombre: body.nombre.trim() } : {}),
        ...(body.nombreCorto !== undefined ? { nombreCorto: body.nombreCorto } : {}),
        ...(body.ciudad !== undefined ? { ciudad: body.ciudad } : {}),
        ...(body.descripcion !== undefined ? { descripcion: body.descripcion } : {}),
        ...(body.logoPath !== undefined ? { logoPath: body.logoPath } : {}),
      },
    });
    return { equipo: updated };
  });

  /**
   * Creates a club category (either standalone `sinTorneo: true` OR enrolled into a tournament category).
   */
  app.post('/api/teams/categories', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Datos de categoría inválidos.', details: parsed.error.flatten() });
    }

    const deporteId = String(body.deporteId ?? '');
    const modalidadId = String(body.modalidadId ?? '');
    const torneoId = body.torneoId ? String(body.torneoId) : null;
    const categoriaTorneoId = body.categoriaTorneoId ? String(body.categoriaTorneoId) : null;

    if (!deporteId || !modalidadId) {
      return reply.status(400).send({ error: 'deporteId y modalidadId son obligatorios.' });
    }

    let sinTorneo = true;
    if (torneoId && categoriaTorneoId) {
      const catTorneo = await prisma.categoriaTorneo.findFirst({
        where: { id: categoriaTorneoId, torneoId },
      });
      if (!catTorneo) {
        return reply.status(404).send({ error: 'Categoría de torneo no encontrada.' });
      }
      sinTorneo = false;
    }

    const created = await prisma.categoriaEquipo.create({
      data: {
        equipoId: club.id,
        nombre: parsed.data.nombre.trim(),
        deporteId,
        modalidadId,
        rama: parsed.data.rama,
        reglaEdadTipo: parsed.data.reglaEdadTipo,
        anoMin: parsed.data.anoMin ?? null,
        anoMax: parsed.data.anoMax ?? null,
        fechaNacimientoMin: parsed.data.fechaNacimientoMin ? new Date(parsed.data.fechaNacimientoMin) : null,
        fechaNacimientoMax: parsed.data.fechaNacimientoMax ? new Date(parsed.data.fechaNacimientoMax) : null,
        torneoId: sinTorneo ? null : torneoId,
        categoriaTorneoId: sinTorneo ? null : categoriaTorneoId,
        sinTorneo,
      },
    });

    return reply.status(201).send({
      categoria: created,
      cobrosJugadoresHabilitados: !created.sinTorneo,
    });
  });

  /**
   * Auto-suggests ONLY eligible players from the club's general player bank
   * matching the category's rama and age/date rules for checkbox enrollment.
   */
  app.get('/api/teams/categories/:catId/eligible-bank', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { catId } = req.params as { catId: string };

    const cat = await prisma.categoriaEquipo.findFirst({
      where: { id: catId, equipoId: club.id },
      include: { jugadores: { where: { activo: true }, select: { jugadorId: true } } },
    });
    if (!cat) return reply.status(404).send({ error: 'Categoría del club no encontrada.' });

    const enrolledIds = new Set(cat.jugadores.map((j) => j.jugadorId));
    const activeLinks = await prisma.jugadorEquipoRelacion.findMany({
      where: { equipoId: club.id, estado: 'ACTIVO' },
      include: { jugador: true },
    });

    const eligible = activeLinks
      .filter((l) => !l.jugador.bloqueadoGlobal)
      .map((l) => {
        const evalRes = evaluatePlayerEligibility(
          { fechaNacimiento: l.jugador.fechaNacimiento, sexo: l.jugador.sexo },
          {
            rama: cat.rama,
            reglaEdadTipo: cat.reglaEdadTipo,
            anoMin: cat.anoMin,
            anoMax: cat.anoMax,
            fechaNacimientoMin: cat.fechaNacimientoMin,
            fechaNacimientoMax: cat.fechaNacimientoMax,
          }
        );
        return {
          jugador: sanitizePlayerForClub(l.jugador, club.id),
          alreadyEnrolled: enrolledIds.has(l.jugadorId),
          eligible: evalRes.eligible,
          reasons: evalRes.reasons,
        };
      })
      .filter((x) => x.eligible);

    return { categoria: cat, sugeridosElegibles: eligible };
  });

  /**
   * Assigns one or more players from club bank into a club category.
   * Enforces:
   * - Rama & age/date eligibility
   * - Global block check
   * - STRICT SAME-KEY LOCK: A player CANNOT belong to two different teams in the same tournament + same tournament category (NEVER, not even with Team A authorization)
   * - Multiple categories within the SAME club are allowed with ZERO alerts or restrictions.
   */
  app.post('/api/teams/categories/:catId/players', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { catId } = req.params as { catId: string };
    const { jugadorIds } = (req.body ?? {}) as { jugadorIds?: string[] };

    if (!Array.isArray(jugadorIds) || jugadorIds.length === 0) {
      return reply.status(400).send({ error: 'Selecciona al menos un jugador.' });
    }

    const cat = await prisma.categoriaEquipo.findFirst({
      where: { id: catId, equipoId: club.id },
    });
    if (!cat) return reply.status(404).send({ error: 'Categoría del club no encontrada.' });

    const added: string[] = [];
    const rejected: Array<{ jugadorId: string; reason: string }> = [];

    for (const jugadorId of jugadorIds) {
      const link = await prisma.jugadorEquipoRelacion.findFirst({
        where: { equipoId: club.id, jugadorId, estado: 'ACTIVO' },
        include: { jugador: true },
      });
      if (!link) {
        rejected.push({ jugadorId, reason: 'El jugador no está activo en el banco general de tu club.' });
        continue;
      }

      if (link.jugador.bloqueadoGlobal) {
        rejected.push({ jugadorId, reason: 'Jugador bloqueado globalmente en la plataforma.' });
        continue;
      }

      const elig = evaluatePlayerEligibility(
        { fechaNacimiento: link.jugador.fechaNacimiento, sexo: link.jugador.sexo },
        {
          rama: cat.rama,
          reglaEdadTipo: cat.reglaEdadTipo,
          anoMin: cat.anoMin,
          anoMax: cat.anoMax,
          fechaNacimientoMin: cat.fechaNacimientoMin,
          fechaNacimientoMax: cat.fechaNacimientoMax,
        }
      );
      if (!elig.eligible) {
        rejected.push({ jugadorId, reason: elig.reasons.join(' ') });
        continue;
      }

      // STRICT SAME-KEY LOCK: same torneoId + same categoriaTorneoId in ANOTHER team is ALWAYS forbidden
      if (cat.torneoId && cat.categoriaTorneoId) {
        const conflictOtherTeam = await prisma.jugadorCategoriaEquipo.findFirst({
          where: {
            jugadorId,
            activo: true,
            categoriaEquipo: {
              torneoId: cat.torneoId,
              categoriaTorneoId: cat.categoriaTorneoId,
              equipoId: { not: club.id },
            },
          },
          include: { categoriaEquipo: { include: { equipo: true } } },
        });

        if (conflictOtherTeam) {
          rejected.push({
            jugadorId,
            reason: `Bloqueo estricto de misma llave: el jugador ya participa en este mismo torneo y categoría con ${conflictOtherTeam.categoriaEquipo.equipo.nombre} (${conflictOtherTeam.categoriaEquipo.equipo.folio}). No se permite ni con autorización.`,
          });
          continue;
        }
      }

      await prisma.jugadorCategoriaEquipo.upsert({
        where: { jugadorId_categoriaEquipoId: { jugadorId, categoriaEquipoId: cat.id } },
        update: { activo: true, fechaBaja: null },
        create: { jugadorId, categoriaEquipoId: cat.id, activo: true },
      });

      // Ensure pending document review record exists for tournament organizer
      if (cat.torneoId) {
        await prisma.revisionDocumentalTorneo.upsert({
          where: { jugadorId_torneoId: { jugadorId, torneoId: cat.torneoId } },
          update: {},
          create: { jugadorId, torneoId: cat.torneoId, estado: 'PENDIENTE' },
        });
      }

      added.push(jugadorId);
    }

    if (added.length === 0 && rejected.length > 0) {
      return reply.status(409).send({ error: rejected[0].reason, added, rejected });
    }

    return { added, rejected };
  });

  /**
   * CURP / EXT- Protected Lookup (Option B).
   * NEVER leaks phone, bloodType, full photo, or 2 ID docs to unauthorized teams.
   */
  app.post('/api/teams/players/lookup', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { curp } = (req.body ?? {}) as { curp?: string };
    if (!curp) return reply.status(400).send({ error: 'CURP requerida para consultar.' });

    const normalized = normalizeCurp(curp);
    const existing = await prisma.jugador.findUnique({
      where: { curpNormalizada: normalized },
      include: {
        relaciones: { where: { estado: 'ACTIVO' }, select: { equipoId: true, tipo: true } },
      },
    });

    if (!existing) {
      return { status: 'NO_EXISTE' };
    }

    if (existing.bloqueadoGlobal) {
      return {
        status: 'BLOQUEADO',
        jugadorId: existing.id,
        folio: existing.folio,
        nombreIniciales: toInitials(existing.nombreCompleto),
        mensaje: 'Este jugador cuenta con un bloqueo activo en la plataforma y no puede ser registrado.',
      };
    }

    const alreadyInThisClub = existing.relaciones.some((r) => r.equipoId === club.id);
    if (alreadyInThisClub) {
      return {
        status: 'YA_EN_TU_CLUB',
        jugadorId: existing.id,
        folio: existing.folio,
        nombreCompleto: existing.nombreCompleto,
      };
    }

    const activeOtherTeams = existing.relaciones.filter((r) => r.equipoId !== club.id);
    if (activeOtherTeams.length > 0) {
      // STRICT PRIVACY: ONLY folio, initials, and status ("Activo en otro equipo")
      return {
        status: 'ACTIVO_OTRO_EQUIPO',
        jugadorId: existing.id,
        folio: existing.folio,
        nombreIniciales: toInitials(existing.nombreCompleto),
        estatus: 'Activo en otro equipo',
        requiereAutorizacionOrigen: true,
      };
    }

    // Released player (no active team, no block): basic permitted info ONLY, previous 2 docs STAY PROTECTED/MASKED
    return {
      status: 'LIBERADO',
      jugadorId: existing.id,
      folio: existing.folio,
      nombreCompleto: existing.nombreCompleto,
      fechaNacimiento: existing.fechaNacimiento.toISOString().slice(0, 10),
      sexo: existing.sexo,
      documentosAnterioresProtegidos: true,
    };
  });

  /**
   * Registers a new player into the club's general bank (or initiates 2nd-team / released-player link).
   */
  app.post('/api/teams/players', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const parsed = createPlayerSchema.safeParse(body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Datos del jugador inválidos.', details: parsed.error.flatten() });
    }
    const data = parsed.data;
    const fotoPath = body.fotoPath ? String(body.fotoPath) : null;
    const doc1Path = body.doc1Path ? String(body.doc1Path) : null;
    const doc2Path = body.doc2Path ? String(body.doc2Path) : null;
    const esMenor = isMinorPlayer(data.fechaNacimiento);

    if (esMenor) {
      if (!data.tutorNombre?.trim() || !data.tutorContacto?.trim() || !data.consentimientoPrivacidadAceptado) {
        return reply.status(400).send({
          error:
            'Jugador menor de 18 años: se requiere nombre y contacto de madre/padre/tutor y consentimiento explícito del aviso de privacidad.',
        });
      }
    }

    let curpNormalizada: string | null = null;
    let codigoSinteticoExt: string | null = null;
    let tipoIdentificador: 'CURP' | 'EXTRANJERO_SIN_CURP' | 'MENOR_SIN_CURP' = 'CURP';
    let sinCurpValidada = false;
    let alertaDuplicadoExt = false;

    if (data.sinCurp) {
      if (!doc1Path && !data.doc1Tipo) {
        return reply.status(400).send({
          error: 'Para jugadores extranjeros o sin CURP es obligatorio cargar acta de nacimiento o pasaporte.',
        });
      }
      tipoIdentificador = esMenor ? 'MENOR_SIN_CURP' : 'EXTRANJERO_SIN_CURP';
      sinCurpValidada = true;
      codigoSinteticoExt = generateSyntheticExtCode({
        nombreCompleto: data.nombreCompleto,
        fechaNacimiento: data.fechaNacimiento,
        sexo: data.sexo,
        paisOrigen: data.paisOrigen || 'EXTRANJERO',
      });
    } else {
      if (!data.curp) {
        return reply.status(400).send({ error: 'La CURP es obligatoria salvo que marques "Sin CURP (extranjero / en trámite)".' });
      }
      const check = validateCurp(data.curp, {
        fechaNacimiento: data.fechaNacimiento,
        sexo: data.sexo,
      });
      if (!check.valid) {
        return reply.status(400).send({ error: check.errors.join(' '), details: check.errors });
      }
      curpNormalizada = check.normalized;
    }

    // Check if player already exists by CURP or exact synthetic EXT- code
    const existing = await prisma.jugador.findFirst({
      where: curpNormalizada
        ? { curpNormalizada }
        : { codigoSinteticoExt: codigoSinteticoExt ?? undefined },
      include: {
        equipoOrigen: { select: { id: true, ownerUserId: true, nombre: true } },
        relaciones: { where: { estado: 'ACTIVO' } },
      },
    });

    if (existing) {
      if (existing.bloqueadoGlobal) {
        return reply.status(403).send({
          error: `Registro impedido: el jugador ${existing.folio} tiene un bloqueo activo en la plataforma.`,
        });
      }

      const activeInOtherClub = existing.relaciones.some((r) => r.equipoId !== club.id);
      const alreadyInThisClub = existing.relaciones.some((r) => r.equipoId === club.id);
      if (alreadyInThisClub) {
        return reply.status(409).send({ error: `El jugador ${existing.folio} ya está activo en tu club.` });
      }

      if (activeInOtherClub) {
        // Request 2nd team authorization from Origin Team (Team A)
        const pendingLink = await prisma.jugadorEquipoRelacion.create({
          data: {
            jugadorId: existing.id,
            equipoId: club.id,
            tipo: 'SEGUNDO_EQUIPO',
            estado: 'PENDIENTE_AUTORIZACION_ORIGEN',
            esOrigenAceptadoPorClub: false,
            esOrigenAceptadoPorJugador: false,
          },
        });

        if (existing.equipoOrigen) {
          await sendNotification({
            usuarioId: existing.equipoOrigen.ownerUserId,
            tipo: 'SOLICITUD_SEGUNDO_EQUIPO',
            titulo: 'Solicitud de autorización de 2º equipo',
            mensaje: `${club.nombre} (${club.folio}) solicita autorización para registrar a ${existing.folio} (${toInitials(existing.nombreCompleto)}) como segundo equipo.`,
            data: { linkId: pendingLink.id, jugadorFolio: existing.folio },
          });
        }

        return reply.status(202).send({
          status: 'PENDIENTE_AUTORIZACION_ORIGEN',
          relacionId: pendingLink.id,
          jugador: {
            id: existing.id,
            folio: existing.folio,
            nombreIniciales: toInitials(existing.nombreCompleto),
          },
          mensaje:
            'El jugador está activo en otro equipo. Se envió solicitud de autorización al equipo origen (los documentos y datos sensibles permanecen ocultos).',
        });
      }

      // Released player: link to this club as new Origin Team;
      // documents from prior team remain masked until player explicitly accepts!
      const playerHasAccount = Boolean(existing.usuarioId);
      const link = await prisma.$transaction(async (tx) => {
        const createdLink = await tx.jugadorEquipoRelacion.create({
          data: {
            jugadorId: existing.id,
            equipoId: club.id,
            tipo: 'ORIGEN',
            estado: playerHasAccount ? 'PENDIENTE_JUGADOR' : 'ACTIVO',
            esOrigenAceptadoPorClub: true,
            esOrigenAceptadoPorJugador: !playerHasAccount,
          },
        });

        await tx.jugador.update({
          where: { id: existing.id },
          data: {
            equipoOrigenId: club.id,
            origenAceptadoPorEquipo: true,
            origenAceptadoPorJugador: !playerHasAccount,
          },
        });
        return createdLink;
      });

      if (existing.usuarioId) {
        await sendNotification({
          usuarioId: existing.usuarioId,
          tipo: 'SOLICITUD_VINCULO_EQUIPO',
          titulo: 'Solicitud de vínculo con club',
          mensaje: `${club.nombre} (${club.folio}) desea registrarte como jugador origen. Acepta en tu panel para confirmar.`,
          data: { linkId: link.id },
        });
      }

      return reply.status(201).send({
        status: link.estado,
        relacionId: link.id,
        jugador: sanitizePlayerForClub(
          {
            ...existing,
            equipoOrigenId: club.id,
            origenAceptadoPorEquipo: true,
            origenAceptadoPorJugador: !playerHasAccount,
          },
          club.id
        ),
      });
    }

    // Check duplicate similarity for no-CURP players (same birthDate + similar name >= 0.78)
    if (sinCurpValidada) {
      const sameDobPlayers = await prisma.jugador.findMany({
        where: { fechaNacimiento: new Date(data.fechaNacimiento) },
        select: { id: true, nombreCompleto: true },
      });
      if (sameDobPlayers.some((p) => nameSimilarity(p.nombreCompleto, data.nombreCompleto) >= 0.78)) {
        alertaDuplicadoExt = true;
      }
    }

    // Optional link to existing player user account by email
    let linkedUserId: string | null = null;
    if (data.emailJugador) {
      const existingPlayerUser = await prisma.usuario.findUnique({
        where: { email: data.emailJugador.trim().toLowerCase() },
      });
      if (existingPlayerUser && existingPlayerUser.rol === 'jugador') {
        const alreadyLinked = await prisma.jugador.findUnique({
          where: { usuarioId: existingPlayerUser.id },
        });
        if (!alreadyLinked) linkedUserId = existingPlayerUser.id;
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const folio = await nextFolio('JUG', tx);
      const jugador = await tx.jugador.create({
        data: {
          folio,
          usuarioId: linkedUserId,
          nombreCompleto: data.nombreCompleto.trim(),
          telefono: data.telefono.trim(),
          fechaNacimiento: new Date(data.fechaNacimiento),
          sexo: data.sexo,
          tipoSangre: data.tipoSangre,
          tipoIdentificador,
          curpNormalizada,
          codigoSinteticoExt,
          paisOrigen: data.paisOrigen?.trim() || null,
          sinCurpValidada,
          alertaDuplicadoExt,
          fotoPath,
          doc1Path,
          doc2Path,
          doc1Tipo: data.doc1Tipo ?? null,
          doc2Tipo: data.doc2Tipo ?? null,
          esMenor,
          tutorNombre: esMenor ? data.tutorNombre?.trim() ?? null : null,
          tutorContacto: esMenor ? data.tutorContacto?.trim() ?? null : null,
          consentimientoVersion: esMenor ? PRIVACY_NOTICE_VERSION : null,
          consentimientoFecha: esMenor ? new Date() : null,
          consentimientoIp: esMenor ? req.ip : null,
          equipoOrigenId: club.id,
          origenAceptadoPorEquipo: true,
          // If linked to an existing player user, require their explicit acceptance to view docs
          origenAceptadoPorJugador: !linkedUserId,
        },
      });

      const link = await tx.jugadorEquipoRelacion.create({
        data: {
          jugadorId: jugador.id,
          equipoId: club.id,
          tipo: 'ORIGEN',
          estado: 'ACTIVO',
          esOrigenAceptadoPorClub: true,
          esOrigenAceptadoPorJugador: !linkedUserId,
        },
      });

      return { jugador, link };
    });

    if (linkedUserId) {
      await sendNotification({
        usuarioId: linkedUserId,
        tipo: 'SOLICITUD_VINCULO_EQUIPO',
        titulo: 'Confirma tu equipo origen',
        mensaje: `${club.nombre} (${club.folio}) te registró en su banco general. Confirma tu vínculo para habilitar el expediente documental.`,
        data: { linkId: created.link.id },
      });
    }

    return reply.status(201).send({
      jugador: sanitizePlayerForClub(created.jugador, club.id),
      relacionId: created.link.id,
      alertaDuplicadoExt,
      codigoSinteticoExt,
    });
  });

  /**
   * Team A (Origin Team) approves or rejects a 2nd-team authorization request from Team B.
   */
  app.post('/api/teams/authorizations/:linkId/decision', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { linkId } = req.params as { linkId: string };
    const { aprobar } = (req.body ?? {}) as { aprobar?: boolean };

    const link = await prisma.jugadorEquipoRelacion.findUnique({
      where: { id: linkId },
      include: {
        equipo: true,
        jugador: {
          include: {
            categorias: {
              where: { activo: true },
              include: {
                categoriaEquipo: {
                  include: { torneo: { include: { organizacion: true } } },
                },
              },
            },
          },
        },
      },
    });

    if (!link || link.estado !== 'PENDIENTE_AUTORIZACION_ORIGEN') {
      return reply.status(404).send({ error: 'Solicitud de autorización no encontrada.' });
    }
    if (link.jugador.equipoOrigenId !== club.id) {
      return reply.status(403).send({ error: 'Solo el equipo origen puede autorizar un segundo equipo.' });
    }

    const updated = await prisma.jugadorEquipoRelacion.update({
      where: { id: link.id },
      data: aprobar
        ? { estado: 'ACTIVO', autorizadoPorEquipoOrigenId: club.id }
        : { estado: 'BAJA', fechaBaja: new Date(), motivoBaja: 'Rechazado por equipo origen' },
    });

    // Notify Team B
    await sendNotification({
      usuarioId: link.equipo.ownerUserId,
      tipo: aprobar ? 'SEGUNDO_EQUIPO_AUTORIZADO' : 'SEGUNDO_EQUIPO_RECHAZADO',
      titulo: aprobar ? 'Autorización de 2º equipo aprobada' : 'Solicitud de 2º equipo rechazada',
      mensaje: aprobar
        ? `${club.nombre} autorizó a ${link.jugador.folio} para participar en tu club como segundo equipo (sin acceso a documentos de identificación).`
        : `${club.nombre} rechazó la solicitud de segundo equipo para ${link.jugador.folio}.`,
    });

    // Alert organizations of active tournaments when a player becomes multi-team
    if (aprobar) {
      const orgOwnerIds = link.jugador.categorias
        .map((c) => c.categoriaEquipo.torneo?.organizacion.ownerUserId)
        .filter((id): id is string => Boolean(id));
      await notifyMany(orgOwnerIds, {
        tipo: 'ALERTA_JUGADOR_MULTIEQUIPO',
        titulo: 'Alerta: Jugador multi-equipo autorizado',
        mensaje: `El jugador ${link.jugador.folio} (${link.jugador.nombreCompleto}) fue autorizado para jugar simultáneamente en ${club.nombre} y ${link.equipo.nombre}.`,
        data: { jugadorId: link.jugadorId, equipoOrigenId: club.id, segundoEquipoId: link.equipoId },
      });
    }

    return { ok: true, relacion: updated };
  });

  /**
   * Unlinks a player from the club WITHOUT deleting any data (preserves history & stats).
   * CRITICAL RULE: If Team A (Origin Team) releases a player while they are active in Team B,
   * Team B does NOT automatically become Origin Team! Both Team B AND the player must accept.
   */
  app.post('/api/teams/players/:jugadorId/unlink', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { jugadorId } = req.params as { jugadorId: string };
    const { motivoBaja } = (req.body ?? {}) as { motivoBaja?: string };

    const jugador = await prisma.jugador.findUnique({
      where: { id: jugadorId },
      include: {
        relaciones: { where: { estado: 'ACTIVO' }, include: { equipo: true } },
      },
    });
    if (!jugador) return reply.status(404).send({ error: 'Jugador no encontrado.' });

    const myLink = jugador.relaciones.find((r) => r.equipoId === club.id);
    if (!myLink) {
      return reply.status(404).send({ error: 'El jugador no tiene relación activa con tu club.' });
    }

    const now = new Date();
    const wasOrigin = jugador.equipoOrigenId === club.id;

    await prisma.$transaction(async (tx) => {
      await tx.jugadorEquipoRelacion.update({
        where: { id: myLink.id },
        data: {
          estado: 'BAJA',
          fechaBaja: now,
          motivoBaja: motivoBaja?.trim() || 'Liberación voluntaria del club',
          liberadoPorUserId: req.authUser!.sub,
        },
      });

      // Deactivate memberships in THIS club's categories only
      const clubCatIds = (
        await tx.categoriaEquipo.findMany({ where: { equipoId: club.id }, select: { id: true } })
      ).map((c) => c.id);

      if (clubCatIds.length > 0) {
        await tx.jugadorCategoriaEquipo.updateMany({
          where: { jugadorId, categoriaEquipoId: { in: clubCatIds }, activo: true },
          data: { activo: false, fechaBaja: now },
        });
      }

      // Clear origin team WITHOUT auto-promoting Team B
      if (wasOrigin) {
        await tx.jugador.update({
          where: { id: jugadorId },
          data: {
            equipoOrigenId: null,
            origenAceptadoPorEquipo: false,
            origenAceptadoPorJugador: false,
          },
        });
      }
    });

    // Notify any active 2nd team + player that origin team is now vacant and requires mutual acceptance
    if (wasOrigin) {
      const otherActive = jugador.relaciones.filter((r) => r.equipoId !== club.id);
      for (const other of otherActive) {
        await sendNotification({
          usuarioId: other.equipo.ownerUserId,
          tipo: 'ORIGEN_VACANTE',
          titulo: 'Cambio de equipo origen requiere doble aceptación',
          mensaje: `${club.nombre} liberó a ${jugador.folio}. Tu club NO pasa automáticamente a ser equipo origen: acepta asumir el origen y el jugador deberá confirmar también.`,
          data: { jugadorId, linkId: other.id },
        });
      }
      if (jugador.usuarioId && otherActive.length > 0) {
        await sendNotification({
          usuarioId: jugador.usuarioId,
          tipo: 'ORIGEN_VACANTE',
          titulo: 'Tu equipo origen te liberó',
          mensaje: `${club.nombre} te liberó. Para asignar a otro club como nuevo equipo origen (con acceso a tus documentos), ambos deben aceptar explícitamente.`,
        });
      }
    }

    return { ok: true, wasOrigin, autoPromotedSecondTeam: false };
  });

  /**
   * Step 1 of Double-Acceptance Origin Team Transfer: Team B explicitly accepts becoming Origin Team.
   * Only completes promotion if the player ALSO accepted (`esOrigenAceptadoPorJugador === true`).
   */
  app.post('/api/teams/players/:jugadorId/accept-origin', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { jugadorId } = req.params as { jugadorId: string };

    const jugador = await prisma.jugador.findUnique({ where: { id: jugadorId } });
    if (!jugador) return reply.status(404).send({ error: 'Jugador no encontrado.' });
    if (jugador.equipoOrigenId && jugador.equipoOrigenId !== club.id) {
      return reply.status(409).send({ error: 'El jugador todavía tiene otro equipo origen activo.' });
    }

    const link = await prisma.jugadorEquipoRelacion.findFirst({
      where: { jugadorId, equipoId: club.id, estado: 'ACTIVO' },
    });
    if (!link) {
      return reply.status(404).send({ error: 'El jugador no tiene relación activa con tu club.' });
    }

    const bothAccepted = link.esOrigenAceptadoPorJugador;

    await prisma.$transaction(async (tx) => {
      await tx.jugadorEquipoRelacion.update({
        where: { id: link.id },
        data: {
          esOrigenAceptadoPorClub: true,
          ...(bothAccepted ? { tipo: 'ORIGEN' } : {}),
        },
      });

      if (bothAccepted) {
        await tx.jugador.update({
          where: { id: jugadorId },
          data: {
            equipoOrigenId: club.id,
            origenAceptadoPorEquipo: true,
            origenAceptadoPorJugador: true,
          },
        });
      }
    });

    if (jugador.usuarioId && !bothAccepted) {
      await sendNotification({
        usuarioId: jugador.usuarioId,
        tipo: 'SOLICITUD_NUEVO_ORIGEN',
        titulo: 'Confirmación de nuevo equipo origen',
        mensaje: `${club.nombre} (${club.folio}) aceptó ser tu nuevo equipo origen. Confirma en tu app/web si deseas otorgarles acceso a tus documentos.`,
        data: { linkId: link.id },
      });
    }

    return {
      ok: true,
      esNuevoEquipoOrigen: bothAccepted,
      pendienteAceptacionJugador: !bothAccepted,
    };
  });

  /**
   * Strict Player Block:
   * - ADEUDO: ONLY allowed if there is >= 1 registered CargoJugador with saldoPendiente > 0 in this club!
   * - MAL_COMPORTAMIENTO: Always allowed with detailed reason.
   */
  app.post('/api/teams/players/:jugadorId/block', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { jugadorId } = req.params as { jugadorId: string };
    const body = (req.body ?? {}) as {
      motivoTipo?: 'ADEUDO' | 'MAL_COMPORTAMIENTO';
      motivoDetalle?: string;
      evidenciaNota?: string;
    };

    if (!body.motivoTipo || !['ADEUDO', 'MAL_COMPORTAMIENTO'].includes(body.motivoTipo)) {
      return reply.status(400).send({ error: 'motivoTipo debe ser ADEUDO o MAL_COMPORTAMIENTO.' });
    }
    if (!body.motivoDetalle || body.motivoDetalle.trim().length < 5) {
      return reply.status(400).send({ error: 'Debes documentar el motivo detallado del bloqueo.' });
    }

    const jugador = await prisma.jugador.findUnique({ where: { id: jugadorId } });
    if (!jugador) return reply.status(404).send({ error: 'Jugador no encontrado.' });

    let linkedChargeId: string | null = null;
    let saldoVinculado: number | null = null;

    if (body.motivoTipo === 'ADEUDO') {
      const charges = await prisma.cargoJugador.findMany({
        where: { equipoId: club.id, jugadorId },
        orderBy: { saldoPendiente: 'desc' },
      });

      const debtCheck = canBlockPlayerForDebt(
        charges.map((c) => ({ estado: c.estado, saldoPendiente: Number(c.saldoPendiente) }))
      );

      if (!debtCheck.allowed) {
        return reply.status(400).send({ error: debtCheck.reason });
      }

      const firstOpen = charges.find((c) => c.estado !== 'CANCELADO' && Number(c.saldoPendiente) > 0);
      linkedChargeId = firstOpen?.id ?? null;
      saldoVinculado = debtCheck.totalPendingDebt;
    }

    const bloqueo = await prisma.$transaction(async (tx) => {
      const created = await tx.bloqueoJugador.create({
        data: {
          jugadorId,
          equipoId: club.id,
          motivoTipo: body.motivoTipo!,
          motivoDetalle: body.motivoDetalle!.trim(),
          evidenciaNota: body.evidenciaNota?.trim() || null,
          cargoJugadorId: linkedChargeId,
          saldoVinculado,
          activo: true,
          creadoPorId: req.authUser!.sub,
        },
      });
      await tx.jugador.update({
        where: { id: jugadorId },
        data: { bloqueadoGlobal: true },
      });
      return created;
    });

    if (jugador.usuarioId) {
      await sendNotification({
        usuarioId: jugador.usuarioId,
        tipo: 'BLOQUEO_JUGADOR',
        titulo: 'Bloqueo registrado en tu expediente',
        mensaje: `${club.nombre} registró un bloqueo por ${body.motivoTipo === 'ADEUDO' ? `adeudo ($${saldoVinculado?.toFixed(2)})` : 'conducta'}. Puedes revisar detalles o abrir una disputa.`,
        data: { bloqueoId: bloqueo.id },
      });
    }

    return reply.status(201).send({
      bloqueo: { ...bloqueo, saldoVinculado: bloqueo.saldoVinculado ? Number(bloqueo.saldoVinculado) : null },
    });
  });

  app.post('/api/teams/players/:jugadorId/unblock', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { jugadorId } = req.params as { jugadorId: string };
    const { motivo } = (req.body ?? {}) as { motivo?: string };

    await prisma.$transaction(async (tx) => {
      await tx.bloqueoJugador.updateMany({
        where: { jugadorId, equipoId: club.id, activo: true },
        data: {
          activo: false,
          levantadoPorId: req.authUser!.sub,
          motivoLevantamiento: motivo?.trim() || 'Levantado por el club',
          levantadoEn: new Date(),
        },
      });
      const remaining = await tx.bloqueoJugador.count({ where: { jugadorId, activo: true } });
      await tx.jugador.update({
        where: { id: jugadorId },
        data: { bloqueadoGlobal: remaining > 0 },
      });
    });

    return { ok: true };
  });

  // ===========================================================================
  // CAPA C — COBROS CLUB -> JUGADOR (STRICTLY GATED TO TOURNAMENT CATEGORIES)
  // ===========================================================================
  app.get('/api/teams/categories/:catId/charges', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { catId } = req.params as { catId: string };

    const cat = await prisma.categoriaEquipo.findFirst({
      where: { id: catId, equipoId: club.id },
    });
    if (!cat) return reply.status(404).send({ error: 'Categoría no encontrada.' });

    // STRICT RULE: Disabled & blocked in API for categories without a tournament/organization
    if (!cat.torneoId || cat.sinTorneo) {
      return reply.status(403).send({
        error:
          'Módulo bloqueado: los cobros del equipo hacia sus jugadores solo están habilitados para categorías inscritas en una organización/torneo.',
      });
    }

    const charges = await prisma.cargoJugador.findMany({
      where: { equipoId: club.id, categoriaEquipoId: cat.id },
      include: {
        jugador: { select: { id: true, folio: true, nombreCompleto: true } },
        torneo: { select: { id: true, folio: true, nombre: true, estado: true } },
        abonos: { orderBy: { fecha: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      cargos: charges.map((c) => ({
        ...c,
        montoTotal: Number(c.montoTotal),
        totalAbonado: Number(c.totalAbonado),
        saldoPendiente: Number(c.saldoPendiente),
        abonos: c.abonos.map((a) => ({ ...a, monto: Number(a.monto) })),
      })),
    };
  });

  app.post('/api/teams/categories/:catId/charges', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { catId } = req.params as { catId: string };

    const cat = await prisma.categoriaEquipo.findFirst({
      where: { id: catId, equipoId: club.id },
    });
    if (!cat) return reply.status(404).send({ error: 'Categoría no encontrada.' });

    // STRICT RULE: Blocked for standalone categories without tournament
    if (!cat.torneoId || cat.sinTorneo) {
      return reply.status(403).send({
        error:
          'Módulo bloqueado: no puedes registrar cobros a jugadores en una categoría que no está inscrita en un torneo/organización.',
      });
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const parsed = createChargeSchema.safeParse(body);
    const jugadorId = String(body.jugadorId ?? '');
    if (!parsed.success || !jugadorId) {
      return reply.status(400).send({ error: 'Datos de cobro inválidos.' });
    }

    const tipoValid = ['mensualidad', 'arbitraje', 'inscripcion', 'uniforme_otro'].includes(parsed.data.tipo)
      ? (parsed.data.tipo as 'mensualidad' | 'arbitraje' | 'inscripcion' | 'uniforme_otro')
      : 'uniforme_otro';

    const jugador = await prisma.jugador.findUnique({ where: { id: jugadorId } });
    if (!jugador) return reply.status(404).send({ error: 'Jugador no encontrado.' });

    const created = await prisma.$transaction(async (tx) => {
      const folio = await nextFolio('COB', tx);
      return tx.cargoJugador.create({
        data: {
          folio,
          equipoId: club.id,
          categoriaEquipoId: cat.id,
          torneoId: cat.torneoId!,
          jugadorId,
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

    if (jugador.usuarioId) {
      await sendNotification({
        usuarioId: jugador.usuarioId,
        tipo: 'NUEVO_CARGO_CLUB',
        titulo: `Nuevo cobro de ${club.nombre}`,
        mensaje: `${created.folio} — ${created.concepto}: $${Number(created.montoTotal).toFixed(2)} MXN.`,
        data: { cargoId: created.id, folio: created.folio },
      });
    }

    return reply.status(201).send({
      cargo: {
        ...created,
        montoTotal: Number(created.montoTotal),
        totalAbonado: Number(created.totalAbonado),
        saldoPendiente: Number(created.saldoPendiente),
      },
    });
  });

  app.post('/api/teams/charges/:chargeId/abonos', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { chargeId } = req.params as { chargeId: string };

    const parsed = createAbonoSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Datos de abono inválidos.', details: parsed.error.flatten() });
    }

    const charge = await prisma.cargoJugador.findFirst({
      where: { id: chargeId, equipoId: club.id },
      include: { abonos: true, jugador: true },
    });
    if (!charge) return reply.status(404).send({ error: 'Cargo no encontrado.' });

    const validation = validateNewAbono(
      Number(charge.montoTotal),
      charge.abonos.map((a) => ({ monto: Number(a.monto) })),
      parsed.data.monto,
      charge.estado === 'CANCELADO'
    );
    if (!validation.valid || !validation.nextSummary) {
      return reply.status(400).send({ error: validation.error });
    }

    const summary = validation.nextSummary;
    const [abono, updatedCharge] = await prisma.$transaction([
      prisma.abonoCargoJugador.create({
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
      prisma.cargoJugador.update({
        where: { id: charge.id },
        data: {
          totalAbonado: summary.totalAbonado,
          saldoPendiente: summary.saldoPendiente,
          estado: summary.estado,
        },
      }),
    ]);

    if (charge.jugador.usuarioId) {
      const isPaid = summary.estado === 'LIQUIDADO';
      await sendNotification({
        usuarioId: charge.jugador.usuarioId,
        tipo: isPaid ? 'CARGO_LIQUIDADO' : 'ABONO_REGISTRADO',
        titulo: isPaid ? `Cobro ${charge.folio} LIQUIDADO` : `Abono registrado en ${charge.folio}`,
        mensaje: isPaid
          ? `Tu cobro "${charge.concepto}" con ${club.nombre} ha quedado liquidado en su totalidad.`
          : `Se registró un abono de $${parsed.data.monto.toFixed(2)}. Saldo pendiente: $${summary.saldoPendiente.toFixed(2)}.`,
        data: { cargoId: charge.id, saldoPendiente: summary.saldoPendiente, estado: summary.estado },
      });
    }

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

  app.get('/api/teams/charges/export', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const q = req.query as { format?: string; categoriaEquipoId?: string };
    const format = (q.format ?? 'xlsx').toLowerCase();

    const charges = await prisma.cargoJugador.findMany({
      where: {
        equipoId: club.id,
        ...(q.categoriaEquipoId ? { categoriaEquipoId: q.categoriaEquipoId } : {}),
      },
      include: {
        jugador: { select: { folio: true, nombreCompleto: true } },
        categoriaEquipo: { select: { nombre: true } },
        torneo: { select: { nombre: true, folio: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const rows: FinancialReportRow[] = charges.map((c) => {
      const bal = calculateChargeBalance(
        Number(c.montoTotal),
        [{ monto: Number(c.totalAbonado) }],
        c.estado === 'CANCELADO'
      );
      return {
        folioCobro: c.folio,
        jugadorFolio: c.jugador.folio,
        jugadorNombre: c.jugador.nombreCompleto,
        categoriaNombre: c.categoriaEquipo.nombre,
        torneoNombre: `${c.torneo.folio} ${c.torneo.nombre}`,
        tipo: c.tipo,
        concepto: c.concepto,
        montoTotal: bal.montoTotal,
        totalAbonado: bal.totalAbonado,
        saldoPendiente: bal.saldoPendiente,
        estado: c.estado,
        fechaCreacion: c.createdAt.toISOString().slice(0, 10),
      };
    });

    if (format === 'csv') {
      const csv = generateClubFinancialCsv(rows);
      reply.header('Content-Type', 'text/csv; charset=utf-8');
      reply.header('Content-Disposition', `attachment; filename="cobros-${club.folio}.csv"`);
      return reply.send(csv);
    }
    if (format === 'pdf') {
      const pdf = await generateClubFinancialPdf(club.nombre, club.folio, rows);
      reply.header('Content-Type', 'application/pdf');
      reply.header('Content-Disposition', `attachment; filename="cobros-${club.folio}.pdf"`);
      return reply.send(pdf);
    }

    const xlsx = await generateClubFinancialExcel(club.nombre, rows);
    reply.header(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    reply.header('Content-Disposition', `attachment; filename="cobros-${club.folio}.xlsx"`);
    return reply.send(xlsx);
  });

  // ===========================================================================
  // CREDENCIALES DIGITALES QR + PDF CR80 (INDIVIDUAL Y EQUIPO COMPLETO)
  // ===========================================================================
  async function buildCredentialCards(clubId: string, opts?: { jugadorId?: string; categoriaEquipoId?: string }) {
    const club = await prisma.equipo.findUnique({ where: { id: clubId } });
    if (!club) return [];

    const links = await prisma.jugadorEquipoRelacion.findMany({
      where: {
        equipoId: clubId,
        estado: 'ACTIVO',
        ...(opts?.jugadorId ? { jugadorId: opts.jugadorId } : {}),
      },
      include: {
        jugador: {
          include: {
            categorias: {
              where: {
                activo: true,
                categoriaEquipo: {
                  equipoId: clubId,
                  ...(opts?.categoriaEquipoId ? { id: opts.categoriaEquipoId } : {}),
                },
              },
              include: {
                categoriaEquipo: {
                  include: { torneo: { select: { folio: true, nombre: true } } },
                },
              },
            },
          },
        },
      },
    });

    const filtered = opts?.categoriaEquipoId
      ? links.filter((l) => l.jugador.categorias.length > 0)
      : links;

    return filtered.map((l): CredentialCardData => {
      const j = l.jugador;
      const masked = buildMaskedCredentialMeta(
        j.curpNormalizada ?? j.codigoSinteticoExt,
        j.telefono
      );
      return {
        jugadorId: j.id,
        folioJugador: j.folio,
        nombreCompleto: j.nombreCompleto,
        tipoSangre: j.tipoSangre,
        fechaRegistroClub: l.fechaAlta.toISOString().slice(0, 10),
        sinCurpValidada: j.sinCurpValidada,
        curpMasked: masked.curpMasked,
        telefonoMasked: masked.telefonoMasked,
        fotoKey: j.fotoPath,
        equipoFolio: club.folio,
        equipoNombre: club.nombre,
        equipoLogoKey: club.logoPath,
        participaciones: j.categorias
          .filter((c) => c.categoriaEquipo.torneo)
          .map((c) => ({
            torneoFolio: c.categoriaEquipo.torneo!.folio,
            torneoNombre: c.categoriaEquipo.torneo!.nombre,
            categoriaNombre: c.categoriaEquipo.nombre,
          })),
        qrPayload: JSON.stringify({
          v: 1,
          brand: 'RosterSport',
          jugadorFolio: j.folio,
          equipoFolio: club.folio,
        }),
      };
    });
  }

  app.get('/api/teams/players/:jugadorId/credential', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { jugadorId } = req.params as { jugadorId: string };
    const cards = await buildCredentialCards(club.id, { jugadorId });
    if (cards.length === 0) return reply.status(404).send({ error: 'Jugador no activo en el club.' });
    return { credencial: cards[0] };
  });

  app.get('/api/teams/players/:jugadorId/credential.pdf', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { jugadorId } = req.params as { jugadorId: string };
    const cards = await buildCredentialCards(club.id, { jugadorId });
    if (cards.length === 0) return reply.status(404).send({ error: 'Jugador no activo en el club.' });

    const pdf = await generateCredentialsCr80Pdf(cards);
    reply.header('Content-Type', 'application/pdf');
    reply.header(
      'Content-Disposition',
      `attachment; filename="credencial-${cards[0].folioJugador}.pdf"`
    );
    return reply.send(pdf);
  });

  app.get('/api/teams/credentials.pdf', { preHandler: guard }, async (req, reply) => {
    const club = await getMyClub(req.authUser!.sub);
    if (!club) return reply.status(404).send({ error: 'Club no encontrado.' });
    const { categoriaEquipoId } = req.query as { categoriaEquipoId?: string };
    const cards = await buildCredentialCards(club.id, { categoriaEquipoId });
    if (cards.length === 0) {
      return reply.status(404).send({ error: 'No hay jugadores activos para generar credenciales.' });
    }

    const pdf = await generateCredentialsCr80Pdf(cards);
    reply.header('Content-Type', 'application/pdf');
    reply.header(
      'Content-Disposition',
      `attachment; filename="credenciales-${club.folio}.pdf"`
    );
    return reply.send(pdf);
  });
}
