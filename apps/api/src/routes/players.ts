import type { FastifyInstance } from 'fastify';
import { maskCurp, maskPhone } from '@rostersport/shared';
import { prisma } from '../lib/prisma.js';
import { requireRoles } from '../lib/auth-guard.js';
import { sendNotification } from '../services/notifications.js';

export async function playersRoutes(app: FastifyInstance) {
  const guard = [requireRoles('jugador', 'super_admin')];

  app.get('/api/players/me', { preHandler: guard }, async (req, reply) => {
    const jugador = await prisma.jugador.findUnique({
      where: { usuarioId: req.authUser!.sub },
      include: {
        equipoOrigen: { select: { id: true, folio: true, nombre: true, logoPath: true } },
        relaciones: {
          include: { equipo: { select: { id: true, folio: true, nombre: true, logoPath: true } } },
          orderBy: { createdAt: 'desc' },
        },
        categorias: {
          where: { activo: true },
          include: {
            categoriaEquipo: {
              include: {
                equipo: { select: { id: true, folio: true, nombre: true } },
                torneo: {
                  select: {
                    id: true,
                    folio: true,
                    nombre: true,
                    temporada: true,
                    deporte: { select: { clave: true, nombre: true } },
                  },
                },
                categoriaTorneo: { select: { id: true, nombre: true, rama: true } },
              },
            },
          },
        },
        estadisticasPartido: {
          include: {
            partido: {
              select: {
                id: true,
                folio: true,
                jornadaNumero: true,
                fechaHora: true,
                marcadorLocal: true,
                marcadorVisitante: true,
                torneo: { select: { folio: true, nombre: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 40,
        },
        sanciones: {
          include: { torneo: { select: { folio: true, nombre: true } } },
          orderBy: { createdAt: 'desc' },
        },
        ratings: {
          include: { torneo: { select: { folio: true, nombre: true } } },
        },
        bloqueos: {
          include: {
            equipo: { select: { folio: true, nombre: true } },
            disputas: true,
          },
          orderBy: { creadoEn: 'desc' },
        },
        cargosJugador: {
          include: {
            equipo: { select: { id: true, folio: true, nombre: true } },
            torneo: { select: { folio: true, nombre: true } },
            categoriaEquipo: { select: { nombre: true } },
            abonos: { orderBy: { fecha: 'desc' } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!jugador) {
      return reply.status(200).send({
        jugador: null,
        mensaje:
          'Tu cuenta de jugador aún no está vinculada a un expediente de club. Comparte tu correo con tu equipo para vincularte.',
      });
    }

    const catIds = jugador.categorias.map((c) => c.categoriaEquipoId);
    const partidos =
      catIds.length > 0
        ? await prisma.partido.findMany({
            where: {
              publicado: true,
              OR: [
                { equipoLocalCatId: { in: catIds } },
                { equipoVisitanteCatId: { in: catIds } },
              ],
            },
            include: {
              torneo: { select: { folio: true, nombre: true } },
              equipoLocal: { select: { nombre: true, equipo: { select: { folio: true, nombre: true } } } },
              equipoVisitante: { select: { nombre: true, equipo: { select: { folio: true, nombre: true } } } },
              sede: { select: { nombre: true, direccion: true, lat: true, lng: true, notasAcceso: true } },
              espacioJuego: { select: { nombre: true, tipoEtiqueta: true } },
            },
            orderBy: { fechaHora: 'asc' },
            take: 30,
          })
        : [];

    const activeRel = jugador.relaciones.find((r) => r.estado === 'ACTIVO');

    const credencialDigital = {
      folioJugador: jugador.folio,
      nombreCompleto: jugador.nombreCompleto,
      tipoSangre: jugador.tipoSangre,
      sinCurpValidada: jugador.sinCurpValidada,
      curpMasked: maskCurp(jugador.curpNormalizada ?? jugador.codigoSinteticoExt),
      telefonoMasked: maskPhone(jugador.telefono),
      fotoPath: jugador.fotoPath,
      equipoOrigen: jugador.equipoOrigen,
      fechaRegistroClub: activeRel?.fechaAlta.toISOString().slice(0, 10) ?? jugador.createdAt.toISOString().slice(0, 10),
      participaciones: jugador.categorias
        .filter((c) => c.categoriaEquipo.torneo)
        .map((c) => ({
          torneoFolio: c.categoriaEquipo.torneo!.folio,
          torneoNombre: c.categoriaEquipo.torneo!.nombre,
          categoriaNombre: c.categoriaEquipo.nombre,
          equipoNombre: c.categoriaEquipo.equipo.nombre,
        })),
      qrPayload: JSON.stringify({
        v: 1,
        brand: 'RosterSport',
        jugadorFolio: jugador.folio,
        equipoFolio: jugador.equipoOrigen?.folio ?? activeRel?.equipo.folio ?? 'SIN-EQUIPO',
      }),
    };

    const solicitudesOrigenPendientes = jugador.relaciones.filter(
      (r) =>
        r.estado === 'PENDIENTE_JUGADOR' ||
        (r.estado === 'ACTIVO' && jugador.equipoOrigenId === null && !r.esOrigenAceptadoPorJugador)
    );

    return {
      jugador: {
        ...jugador,
        cargosJugador: jugador.cargosJugador.map((c) => ({
          ...c,
          montoTotal: Number(c.montoTotal),
          totalAbonado: Number(c.totalAbonado),
          saldoPendiente: Number(c.saldoPendiente),
          abonos: c.abonos.map((a) => ({ ...a, monto: Number(a.monto) })),
        })),
      },
      credencialDigital,
      solicitudesOrigenPendientes,
      partidos,
    };
  });

  /**
   * Player accepts or rejects a pending club link request (enables Origin Team document visibility once accepted).
   */
  app.post('/api/players/requests/:linkId/respond', { preHandler: guard }, async (req, reply) => {
    const { linkId } = req.params as { linkId: string };
    const { aceptar } = (req.body ?? {}) as { aceptar?: boolean };

    const jugador = await prisma.jugador.findUnique({ where: { usuarioId: req.authUser!.sub } });
    if (!jugador) return reply.status(404).send({ error: 'Expediente de jugador no encontrado.' });

    const link = await prisma.jugadorEquipoRelacion.findFirst({
      where: { id: linkId, jugadorId: jugador.id },
      include: { equipo: true },
    });
    if (!link) return reply.status(404).send({ error: 'Solicitud no encontrada.' });

    if (aceptar) {
      await prisma.$transaction(async (tx) => {
        await tx.jugadorEquipoRelacion.update({
          where: { id: link.id },
          data: {
            estado: 'ACTIVO',
            esOrigenAceptadoPorJugador: true,
          },
        });
        if (link.equipoId === jugador.equipoOrigenId || (link.esOrigenAceptadoPorClub && !jugador.equipoOrigenId)) {
          await tx.jugador.update({
            where: { id: jugador.id },
            data: {
              equipoOrigenId: link.equipoId,
              origenAceptadoPorEquipo: true,
              origenAceptadoPorJugador: true,
            },
          });
        }
      });

      await sendNotification({
        usuarioId: link.equipo.ownerUserId,
        tipo: 'VINCULO_ACEPTADO_JUGADOR',
        titulo: 'Jugador confirmó su vínculo',
        mensaje: `${jugador.nombreCompleto} (${jugador.folio}) confirmó el vínculo con tu club.`,
      });
    } else {
      await prisma.jugadorEquipoRelacion.update({
        where: { id: link.id },
        data: { estado: 'BAJA', fechaBaja: new Date(), motivoBaja: 'Rechazado por el jugador' },
      });
    }

    return { ok: true, aceptado: Boolean(aceptar) };
  });

  /**
   * Step 2 of Double-Acceptance Origin Team Transfer:
   * Player explicitly accepts Team B as new Origin Team.
   * ONLY completes transfer (granting document access) if Team B ALSO accepted (`esOrigenAceptadoPorClub === true`).
   */
  app.post('/api/players/origin-transfer/:linkId/accept', { preHandler: guard }, async (req, reply) => {
    const { linkId } = req.params as { linkId: string };
    const jugador = await prisma.jugador.findUnique({ where: { usuarioId: req.authUser!.sub } });
    if (!jugador) return reply.status(404).send({ error: 'Expediente de jugador no encontrado.' });

    if (jugador.equipoOrigenId) {
      return reply.status(409).send({ error: 'Aún tienes un equipo origen activo.' });
    }

    const link = await prisma.jugadorEquipoRelacion.findFirst({
      where: { id: linkId, jugadorId: jugador.id, estado: 'ACTIVO' },
      include: { equipo: true },
    });
    if (!link) return reply.status(404).send({ error: 'Relación activa con el club no encontrada.' });

    const bothAccepted = link.esOrigenAceptadoPorClub;

    await prisma.$transaction(async (tx) => {
      await tx.jugadorEquipoRelacion.update({
        where: { id: link.id },
        data: {
          esOrigenAceptadoPorJugador: true,
          ...(bothAccepted ? { tipo: 'ORIGEN' } : {}),
        },
      });
      if (bothAccepted) {
        await tx.jugador.update({
          where: { id: jugador.id },
          data: {
            equipoOrigenId: link.equipoId,
            origenAceptadoPorEquipo: true,
            origenAceptadoPorJugador: true,
          },
        });
      }
    });

    await sendNotification({
      usuarioId: link.equipo.ownerUserId,
      tipo: 'NUEVO_EQUIPO_ORIGEN_CONFIRMADO',
      titulo: bothAccepted ? 'Nuevo equipo origen confirmado' : 'Jugador aceptó cambio de origen',
      mensaje: bothAccepted
        ? `Doble aceptación completada: tu club ahora es el equipo origen de ${jugador.folio}.`
        : `${jugador.folio} aceptó que tu club sea su nuevo equipo origen. Falta que tu club confirme.`,
    });

    return {
      ok: true,
      esNuevoEquipoOrigen: bothAccepted,
      pendienteAceptacionClub: !bothAccepted,
    };
  });

  /**
   * Player opens a dispute on an active block for audited super_admin review.
   */
  app.post('/api/players/blocks/:bloqueoId/dispute', { preHandler: guard }, async (req, reply) => {
    const { bloqueoId } = req.params as { bloqueoId: string };
    const { descripcion, evidencia } = (req.body ?? {}) as { descripcion?: string; evidencia?: string };
    if (!descripcion || descripcion.trim().length < 10) {
      return reply.status(400).send({ error: 'Describe los motivos de tu solicitud (mínimo 10 caracteres).' });
    }

    const jugador = await prisma.jugador.findUnique({ where: { usuarioId: req.authUser!.sub } });
    if (!jugador) return reply.status(404).send({ error: 'Jugador no encontrado.' });

    const block = await prisma.bloqueoJugador.findFirst({
      where: { id: bloqueoId, jugadorId: jugador.id, activo: true },
    });
    if (!block) return reply.status(404).send({ error: 'Bloqueo activo no encontrado.' });

    const disputa = await prisma.disputaBloqueo.create({
      data: {
        bloqueoId: block.id,
        solicitanteUserId: req.authUser!.sub,
        descripcion: descripcion.trim(),
        evidencia: evidencia?.trim() || null,
        estado: 'ABIERTA',
      },
    });

    return reply.status(201).send({ disputa });
  });
}
