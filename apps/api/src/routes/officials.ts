import type { FastifyInstance } from 'fastify';
import { normalizeFolio } from '@rostersport/shared';
import { prisma } from '../lib/prisma.js';
import { requireRoles } from '../lib/auth-guard.js';
import { recalculateCategoryAndTournamentRatings } from '../services/ratings-service.js';
import { broadcastToTournament } from '../lib/ws.js';

export async function officialsRoutes(app: FastifyInstance) {
  const guard = [requireRoles('arbitro', 'organizador', 'super_admin')];

  /**
   * Returns assigned tournaments and matches (including enabled stat switches and rosters)
   * ready to cache locally in SQLite for full offline capture on Android/iOS.
   */
  app.get('/api/officials/sync-bundle', { preHandler: guard }, async (req) => {
    const user = req.authUser!;

    const assignedLinks = await prisma.arbitroTorneo.findMany({
      where: { usuarioId: user.sub, activo: true },
      select: { torneoId: true },
    });
    const torneoIds = assignedLinks.map((a) => a.torneoId);

    const matches = await prisma.partido.findMany({
      where:
        user.rol === 'arbitro'
          ? {
              OR: [{ arbitroUserId: user.sub }, { torneoId: { in: torneoIds } }],
              publicado: true,
            }
          : { publicado: true },
      include: {
        torneo: {
          include: {
            deporte: true,
            modalidad: true,
            organizacion: { select: { folio: true, nombre: true, etiquetaTipo: true } },
          },
        },
        categoriaTorneo: true,
        sede: true,
        espacioJuego: true,
        equipoLocal: {
          include: {
            equipo: { select: { id: true, folio: true, nombre: true } },
            jugadores: {
              where: { activo: true },
              include: {
                jugador: {
                  select: {
                    id: true,
                    folio: true,
                    nombreCompleto: true,
                    fotoPath: true,
                    sinCurpValidada: true,
                    bloqueadoGlobal: true,
                    sanciones: { where: { activa: true } },
                    revisionesDocumentales: true,
                  },
                },
              },
            },
          },
        },
        equipoVisitante: {
          include: {
            equipo: { select: { id: true, folio: true, nombre: true } },
            jugadores: {
              where: { activo: true },
              include: {
                jugador: {
                  select: {
                    id: true,
                    folio: true,
                    nombreCompleto: true,
                    fotoPath: true,
                    sinCurpValidada: true,
                    bloqueadoGlobal: true,
                    sanciones: { where: { activa: true } },
                    revisionesDocumentales: true,
                  },
                },
              },
            },
          },
        },
        estadisticas: true,
      },
      orderBy: [{ fechaHora: 'asc' }, { jornadaNumero: 'asc' }],
      take: 60,
    });

    return {
      syncedAt: new Date().toISOString(),
      partidos: matches,
    };
  });

  /**
   * QR Credential verification endpoint for authenticated officials linked to the tournament.
   * Returns photo + eligibility / suspension / block status for that team & tournament.
   * STRICT PRIVACY: NEVER exposes the 2 ID documents or private club->player debts!
   */
  app.post('/api/officials/verify-qr', { preHandler: guard }, async (req, reply) => {
    const body = (req.body ?? {}) as {
      qrPayload?: string;
      jugadorFolio?: string;
      torneoId?: string;
      categoriaEquipoId?: string;
    };

    let folio = body.jugadorFolio ? normalizeFolio(body.jugadorFolio) : '';
    let equipoFolio = '';
    if (body.qrPayload) {
      try {
        const parsed = JSON.parse(body.qrPayload) as { jugadorFolio?: string; equipoFolio?: string };
        if (parsed.jugadorFolio) folio = normalizeFolio(parsed.jugadorFolio);
        if (parsed.equipoFolio) equipoFolio = normalizeFolio(parsed.equipoFolio);
      } catch {
        folio = normalizeFolio(body.qrPayload);
      }
    }

    if (!folio) {
      return reply.status(400).send({ error: 'QR o folio de jugador inválido.' });
    }

    // Verify official belongs to the tournament if specified
    if (req.authUser!.rol === 'arbitro' && body.torneoId) {
      const authorized = await prisma.arbitroTorneo.findUnique({
        where: { usuarioId_torneoId: { usuarioId: req.authUser!.sub, torneoId: body.torneoId } },
      });
      if (!authorized || !authorized.activo) {
        return reply.status(403).send({ error: 'No estás autorizado como oficial en este torneo.' });
      }
    }

    const jugador = await prisma.jugador.findUnique({
      where: { folio },
      select: {
        id: true,
        folio: true,
        nombreCompleto: true,
        fotoPath: true,
        tipoSangre: true,
        sinCurpValidada: true,
        bloqueadoGlobal: true,
        categorias: {
          where: { activo: true },
          include: {
            categoriaEquipo: {
              select: {
                id: true,
                nombre: true,
                torneoId: true,
                bloqueadoPorOrganizacion: true,
                equipo: { select: { folio: true, nombre: true } },
              },
            },
          },
        },
        sanciones: {
          where: {
            activa: true,
            ...(body.torneoId ? { torneoId: body.torneoId } : {}),
          },
        },
        revisionesDocumentales: body.torneoId
          ? { where: { torneoId: body.torneoId } }
          : true,
      },
    });

    if (!jugador) {
      return reply.status(404).send({ error: 'Credencial no encontrada en RosterSport.' });
    }

    const activeSuspensions = jugador.sanciones.filter(
      (s) => s.partidosSuspension > s.partidosCumplidos
    );
    const rejectedDoc = jugador.revisionesDocumentales.find((r) => r.estado === 'RECHAZADO');
    const matchingCat = body.categoriaEquipoId
      ? jugador.categorias.find((c) => c.categoriaEquipoId === body.categoriaEquipoId)
      : jugador.categorias[0];

    const blockers: string[] = [];
    if (jugador.bloqueadoGlobal) blockers.push('BLOQUEO GLOBAL ACTIVO');
    if (activeSuspensions.length > 0) {
      blockers.push(`SUSPENDIDO (${activeSuspensions[0].motivo})`);
    }
    if (rejectedDoc) blockers.push(`DOCUMENTACIÓN RECHAZADA (${rejectedDoc.motivoRechazo ?? 'Revisar'})`);
    if (matchingCat?.categoriaEquipo.bloqueadoPorOrganizacion) {
      blockers.push('EQUIPO BLOQUEADO POR LA ORGANIZACIÓN');
    }

    return {
      verificado: true,
      elegibleParaJugar: blockers.length === 0,
      alertasBloqueo: blockers,
      jugador: {
        id: jugador.id,
        folio: jugador.folio,
        nombreCompleto: jugador.nombreCompleto,
        fotoPath: jugador.fotoPath,
        tipoSangre: jugador.tipoSangre,
        sinCurpValidada: jugador.sinCurpValidada,
        equipoFolioQr: equipoFolio || matchingCat?.categoriaEquipo.equipo.folio || null,
        equiposActivos: jugador.categorias.map((c) => ({
          categoriaEquipoId: c.categoriaEquipo.id,
          equipoFolio: c.categoriaEquipo.equipo.folio,
          equipoNombre: c.categoriaEquipo.equipo.nombre,
          categoriaNombre: c.categoriaEquipo.nombre,
        })),
      },
    };
  });

  /**
   * Submits / syncs an official match report (supports offline queue idempotency via `clientEventId`).
   * Publishes results IMMEDIATELY as official and recalculates standings & ratings!
   */
  app.post('/api/officials/matches/:partidoId/submit', { preHandler: guard }, async (req, reply) => {
    const { partidoId } = req.params as { partidoId: string };
    const body = (req.body ?? {}) as {
      clientEventId?: string;
      marcadorLocal: number;
      marcadorVisitante: number;
      setsLocal?: number;
      setsVisitante?: number;
      estado?: 'JUGADO' | 'DEFAULT' | 'EN_VIVO';
      equipoDefaultCatId?: string | null;
      detalleMarcadorJson?: Record<string, unknown>;
      observacionesActa?: string;
      estadisticasJugadores?: Array<{
        jugadorId: string;
        categoriaEquipoId: string;
        statsJson: Record<string, number>;
        asistio?: boolean;
        esMvp?: boolean;
      }>;
      sanciones?: Array<{
        jugadorId: string;
        categoriaEquipoId: string;
        tipo: 'AMARILLA' | 'ROJA' | 'SUSPENSION' | 'CONDUCTA';
        partidosSuspension?: number;
        motivo: string;
      }>;
    };

    const match = await prisma.partido.findUnique({
      where: { id: partidoId },
      include: { torneo: true },
    });
    if (!match) return reply.status(404).send({ error: 'Partido no encontrado.' });

    // Idempotency check for offline retries
    if (body.clientEventId && match.actaClientSyncId === body.clientEventId) {
      return { idempotent: true, partido: match };
    }

    // Verify official authorization for this tournament
    if (req.authUser!.rol === 'arbitro') {
      const link = await prisma.arbitroTorneo.findUnique({
        where: { usuarioId_torneoId: { usuarioId: req.authUser!.sub, torneoId: match.torneoId } },
      });
      if (!link && match.arbitroUserId !== req.authUser!.sub) {
        return reply.status(403).send({ error: 'No estás autorizado para capturar actas en este torneo.' });
      }
    }

    // Warn if any aligned player has an active suspension
    const enabledStats = (match.torneo.estadisticasConfigJson ?? {}) as Record<string, boolean>;
    const alignmentWarnings: string[] = [];

    if (Array.isArray(body.estadisticasJugadores) && body.estadisticasJugadores.length > 0) {
      const playerIds = body.estadisticasJugadores.filter((e) => e.asistio !== false).map((e) => e.jugadorId);
      const suspended = await prisma.sancionJugador.findMany({
        where: { torneoId: match.torneoId, jugadorId: { in: playerIds }, activa: true },
        include: { jugador: { select: { folio: true, nombreCompleto: true } } },
      });
      for (const s of suspended) {
        if (s.partidosSuspension > s.partidosCumplidos) {
          alignmentWarnings.push(
            `ALERTA DE SUSPENSIÓN: ${s.jugador.folio} (${s.jugador.nombreCompleto}) tiene suspensión activa (${s.motivo}).`
          );
        }
      }
    }

    const nextEstado = body.estado ?? 'JUGADO';

    const saved = await prisma.$transaction(async (tx) => {
      const updated = await tx.partido.update({
        where: { id: partidoId },
        data: {
          marcadorLocal: Number(body.marcadorLocal ?? 0),
          marcadorVisitante: Number(body.marcadorVisitante ?? 0),
          setsLocal: Number(body.setsLocal ?? 0),
          setsVisitante: Number(body.setsVisitante ?? 0),
          estado: nextEstado,
          equipoDefaultCatId: body.equipoDefaultCatId ?? null,
          detalleMarcadorJson: (body.detalleMarcadorJson ?? {}) as object,
          observacionesActa: body.observacionesActa ?? null,
          actaFinalizadaEn: nextEstado === 'JUGADO' || nextEstado === 'DEFAULT' ? new Date() : null,
          actaClientSyncId: body.clientEventId ?? undefined,
          publicado: true,
        },
      });

      // Persist ONLY stats enabled by tournament switches
      if (Array.isArray(body.estadisticasJugadores)) {
        for (const st of body.estadisticasJugadores) {
          const filteredStats: Record<string, number> = {};
          for (const [k, v] of Object.entries(st.statsJson ?? {})) {
            if (enabledStats[k] && typeof v === 'number' && Number.isFinite(v)) {
              filteredStats[k] = v;
            }
          }
          await tx.estadisticaPartidoJugador.upsert({
            where: { partidoId_jugadorId: { partidoId, jugadorId: st.jugadorId } },
            update: {
              statsJson: filteredStats as object,
              asistio: st.asistio ?? true,
              esMvp: Boolean(st.esMvp && enabledStats.mvp),
            },
            create: {
              partidoId,
              jugadorId: st.jugadorId,
              categoriaEquipoId: st.categoriaEquipoId,
              statsJson: filteredStats as object,
              asistio: st.asistio ?? true,
              esMvp: Boolean(st.esMvp && enabledStats.mvp),
            },
          });
        }
      }

      if (Array.isArray(body.sanciones)) {
        for (const s of body.sanciones) {
          await tx.sancionJugador.create({
            data: {
              torneoId: match.torneoId,
              partidoId,
              jugadorId: s.jugadorId,
              categoriaEquipoId: s.categoriaEquipoId,
              tipo: s.tipo,
              partidosSuspension: Number(s.partidosSuspension ?? (s.tipo === 'ROJA' ? 1 : 0)),
              motivo: s.motivo.trim(),
              activa: true,
              creadoPorId: req.authUser!.sub,
            },
          });
        }
      }

      return updated;
    });

    if (nextEstado === 'JUGADO' || nextEstado === 'DEFAULT') {
      await recalculateCategoryAndTournamentRatings(match.torneoId, match.categoriaTorneoId);
    }

    broadcastToTournament(match.torneoId, 'match_official_update', {
      partidoId: saved.id,
      folio: saved.folio,
      estado: saved.estado,
      marcadorLocal: saved.marcadorLocal,
      marcadorVisitante: saved.marcadorVisitante,
    });

    return { ok: true, partido: saved, alignmentWarnings };
  });
}
