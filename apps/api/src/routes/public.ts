import type { FastifyInstance } from 'fastify';
import {
  APP_BRAND_NAME,
  calculateStandings,
  contactDemoSchema,
  getAdaptiveOfficialLabel,
  getAdaptiveSpaceLabel,
  isFolioQuery,
  normalizeFolio,
} from '@rostersport/shared';
import { prisma } from '../lib/prisma.js';
import { isMercadoPagoEnabled } from '../services/mercadopago.js';

export async function publicRoutes(app: FastifyInstance) {
  app.get('/api/health', async () => ({
    status: 'ok',
    brand: APP_BRAND_NAME,
    timestamp: new Date().toISOString(),
  }));

  app.get('/api/public/config', async () => {
    const [plans, sports, mpEnabled] = await Promise.all([
      prisma.planSuscripcion.findMany({ where: { activo: true }, orderBy: { periodoMeses: 'asc' } }),
      prisma.deporte.findMany({
        where: { activo: true },
        include: { modalidades: { where: { activo: true }, orderBy: { nombre: 'asc' } } },
        orderBy: { nombre: 'asc' },
      }),
      isMercadoPagoEnabled(),
    ]);

    return {
      brandName: APP_BRAND_NAME,
      mercadopagoEnabled: mpEnabled,
      plans: plans.map((p) => ({
        id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        descripcion: p.descripcion,
        precioMxn: Number(p.precioMxn),
        periodoMeses: p.periodoMeses,
        diasPrueba: p.diasPrueba,
        diasGracia: p.diasGracia,
        destacado: p.destacado,
      })),
      sports,
    };
  });

  /**
   * Global public search by folio or name.
   * STRICT PRIVACY: NEVER exposes CURP, phone, exact birthDate, bloodType, tutor, or ID documents.
   */
  app.get('/api/public/search', async (req) => {
    const q = String((req.query as { q?: string }).q ?? '').trim();
    if (!q) {
      return { organizaciones: [], torneos: [], equipos: [], jugadores: [], partidos: [] };
    }

    const folioExact = isFolioQuery(q) ? normalizeFolio(q) : null;

    const [organizaciones, torneos, equipos, jugadores, partidos] = await Promise.all([
      prisma.organizacion.findMany({
        where: folioExact
          ? { folio: folioExact }
          : { OR: [{ folio: { contains: q, mode: 'insensitive' } }, { nombre: { contains: q, mode: 'insensitive' } }] },
        select: { id: true, folio: true, nombre: true, etiquetaTipo: true, descripcion: true },
        take: 15,
      }),
      prisma.torneo.findMany({
        where: folioExact
          ? { folio: folioExact }
          : {
              OR: [
                { folio: { contains: q, mode: 'insensitive' } },
                { nombre: { contains: q, mode: 'insensitive' } },
                { temporada: { contains: q, mode: 'insensitive' } },
              ],
            },
        select: {
          id: true,
          folio: true,
          nombre: true,
          temporada: true,
          estado: true,
          organizacion: { select: { folio: true, nombre: true, etiquetaTipo: true } },
          deporte: { select: { clave: true, nombre: true } },
          modalidad: { select: { clave: true, nombre: true } },
        },
        take: 20,
      }),
      prisma.equipo.findMany({
        where: folioExact
          ? { folio: folioExact }
          : { OR: [{ folio: { contains: q, mode: 'insensitive' } }, { nombre: { contains: q, mode: 'insensitive' } }] },
        select: { id: true, folio: true, nombre: true, ciudad: true },
        take: 15,
      }),
      prisma.jugador.findMany({
        where: folioExact
          ? { folio: folioExact }
          : {
              OR: [
                { folio: { contains: q, mode: 'insensitive' } },
                { nombreCompleto: { contains: q, mode: 'insensitive' } },
              ],
            },
        select: {
          id: true,
          folio: true,
          nombreCompleto: true,
          categorias: {
            where: { activo: true },
            select: {
              categoriaEquipo: {
                select: {
                  nombre: true,
                  equipo: { select: { folio: true, nombre: true } },
                  torneo: { select: { folio: true, nombre: true } },
                },
              },
            },
          },
          ratings: {
            where: { torneo: { organizacion: { ratingsPublicos: true } } },
            select: {
              rating0a100: true,
              nivel: true,
              partidosJugados: true,
              torneo: { select: { folio: true, nombre: true } },
            },
          },
        },
        take: 20,
      }),
      prisma.partido.findMany({
        where: {
          publicado: true,
          ...(folioExact
            ? { folio: folioExact }
            : { folio: { contains: q, mode: 'insensitive' } }),
        },
        select: {
          id: true,
          folio: true,
          jornadaNumero: true,
          fechaHora: true,
          estado: true,
          marcadorLocal: true,
          marcadorVisitante: true,
          torneo: { select: { folio: true, nombre: true } },
          equipoLocal: { select: { nombre: true, equipo: { select: { folio: true, nombre: true } } } },
          equipoVisitante: { select: { nombre: true, equipo: { select: { folio: true, nombre: true } } } },
        },
        take: 15,
      }),
    ]);

    return {
      organizaciones,
      torneos,
      equipos,
      // Explicitly mapped to guarantee zero personal data leakage
      jugadores: jugadores.map((j) => ({
        id: j.id,
        folio: j.folio,
        nombreCompleto: j.nombreCompleto,
        equipos: j.categorias.map((c) => ({
          equipoFolio: c.categoriaEquipo.equipo.folio,
          equipoNombre: c.categoriaEquipo.equipo.nombre,
          categoriaNombre: c.categoriaEquipo.nombre,
          torneoFolio: c.categoriaEquipo.torneo?.folio ?? null,
          torneoNombre: c.categoriaEquipo.torneo?.nombre ?? null,
        })),
        ratingsPublicos: j.ratings,
      })),
      partidos,
    };
  });

  app.get('/api/public/tournaments', async (req) => {
    const q = req.query as { deporte?: string; modalidad?: string; estado?: string; search?: string };
    const torneos = await prisma.torneo.findMany({
      where: {
        ...(q.deporte ? { deporte: { clave: q.deporte } } : {}),
        ...(q.modalidad ? { modalidad: { clave: q.modalidad } } : {}),
        ...(q.estado ? { estado: q.estado as 'BORRADOR' | 'ACTIVO' | 'FINALIZADO' } : { estado: { in: ['ACTIVO', 'FINALIZADO'] } }),
        ...(q.search
          ? {
              OR: [
                { nombre: { contains: q.search, mode: 'insensitive' } },
                { folio: { contains: q.search, mode: 'insensitive' } },
                { organizacion: { nombre: { contains: q.search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        organizacion: { select: { id: true, folio: true, nombre: true, etiquetaTipo: true, ratingsPublicos: true } },
        deporte: { select: { clave: true, nombre: true, etiquetaEspacioDefault: true, etiquetaOficial: true } },
        modalidad: { select: { clave: true, nombre: true, etiquetaEspacioOverride: true } },
        _count: { select: { categorias: true, categoriasEquipo: true, partidos: true } },
      },
      orderBy: [{ estado: 'asc' }, { createdAt: 'desc' }],
    });

    return {
      torneos: torneos.map((t) => ({
        id: t.id,
        folio: t.folio,
        nombre: t.nombre,
        temporada: t.temporada,
        descripcion: t.descripcion,
        estado: t.estado,
        dificultadScore: t.organizacion.ratingsPublicos ? t.dificultadScore : null,
        organizacion: t.organizacion,
        deporte: t.deporte,
        modalidad: t.modalidad,
        etiquetaEspacio: getAdaptiveSpaceLabel(t.deporte.clave, t.modalidad.clave),
        etiquetaOficial: getAdaptiveOfficialLabel(t.deporte.clave),
        counts: t._count,
      })),
    };
  });

  app.get('/api/public/tournaments/:folioOrId', async (req, reply) => {
    const { folioOrId } = req.params as { folioOrId: string };
    const torneo = await prisma.torneo.findFirst({
      where: { OR: [{ id: folioOrId }, { folio: normalizeFolio(folioOrId) }] },
      include: {
        organizacion: {
          select: {
            id: true,
            folio: true,
            nombre: true,
            etiquetaTipo: true,
            ratingsPublicos: true,
            sedes: { include: { espacios: { where: { activo: true } } } },
          },
        },
        deporte: true,
        modalidad: true,
        categorias: { orderBy: { nombre: 'asc' } },
        categoriasEquipo: {
          include: { equipo: { select: { folio: true, nombre: true } } },
        },
        partidos: {
          where: { publicado: true },
          include: {
            equipoLocal: { select: { id: true, nombre: true, equipo: { select: { folio: true, nombre: true } } } },
            equipoVisitante: { select: { id: true, nombre: true, equipo: { select: { folio: true, nombre: true } } } },
            sede: { select: { id: true, nombre: true, direccion: true, lat: true, lng: true, notasAcceso: true } },
            espacioJuego: { select: { id: true, nombre: true, tipoEtiqueta: true } },
            estadisticas: {
              include: {
                jugador: { select: { id: true, folio: true, nombreCompleto: true } },
                categoriaEquipo: { select: { nombre: true, equipo: { select: { folio: true, nombre: true } } } },
              },
            },
          },
          orderBy: [{ jornadaNumero: 'asc' }, { fechaHora: 'asc' }],
        },
        ratingsJugadores: {
          include: { jugador: { select: { id: true, folio: true, nombreCompleto: true } } },
          orderBy: { rating0a100: 'desc' },
        },
      },
    });

    if (!torneo) {
      return reply.status(404).send({ error: 'Torneo no encontrado.' });
    }

    const enabledStats = (torneo.estadisticasConfigJson ?? {}) as Record<string, boolean>;
    const tiebreakers = Array.isArray(torneo.desempateConfigJson)
      ? (torneo.desempateConfigJson as string[])
      : undefined;

    // Standings per category
    const standingsByCategory = torneo.categorias.map((cat) => {
      const catTeams = torneo.categoriasEquipo
        .filter((ce) => ce.categoriaTorneoId === cat.id)
        .map((ce) => ({
          categoriaEquipoId: ce.id,
          nombre: `${ce.equipo.nombre} — ${ce.nombre}`,
          folioEquipo: ce.equipo.folio,
          eloRating: torneo.organizacion.ratingsPublicos ? ce.eloRating : 0,
          ratingEfectivo: torneo.organizacion.ratingsPublicos ? ce.ratingEfectivo : 0,
        }));
      const catMatches = torneo.partidos
        .filter((p) => p.categoriaTorneoId === cat.id)
        .map((p) => ({
          equipoLocalCatId: p.equipoLocalCatId,
          equipoVisitanteCatId: p.equipoVisitanteCatId,
          marcadorLocal: p.marcadorLocal,
          marcadorVisitante: p.marcadorVisitante,
          estado: p.estado,
          setsLocal: p.setsLocal,
          setsVisitante: p.setsVisitante,
        }));

      return {
        categoriaId: cat.id,
        categoriaNombre: cat.nombre,
        rama: cat.rama,
        nivelRating: torneo.organizacion.ratingsPublicos ? cat.nivelRating : null,
        competitividadIdx: torneo.organizacion.ratingsPublicos ? cat.competitividadIdx : null,
        tabla: calculateStandings({
          sportKey: torneo.deporte.clave,
          teams: catTeams,
          matches: catMatches,
          tiebreakers,
        }),
      };
    });

    // Season leaders (ONLY enabled stats, zero personal data)
    const leaderMap = new Map<
      string,
      {
        jugadorId: string;
        folio: string;
        nombreCompleto: string;
        equipoNombre: string;
        equipoFolio: string;
        partidos: number;
        stats: Record<string, number>;
      }
    >();

    for (const p of torneo.partidos) {
      if (p.estado !== 'JUGADO' && p.estado !== 'DEFAULT') continue;
      for (const st of p.estadisticas) {
        if (!st.asistio) continue;
        const entry = leaderMap.get(st.jugadorId) ?? {
          jugadorId: st.jugador.id,
          folio: st.jugador.folio,
          nombreCompleto: st.jugador.nombreCompleto,
          equipoNombre: st.categoriaEquipo.equipo.nombre,
          equipoFolio: st.categoriaEquipo.equipo.folio,
          partidos: 0,
          stats: {},
        };
        entry.partidos += 1;
        const json = (st.statsJson ?? {}) as Record<string, number>;
        for (const [k, v] of Object.entries(json)) {
          if (enabledStats[k] && typeof v === 'number') {
            entry.stats[k] = (entry.stats[k] ?? 0) + v;
          }
        }
        if (st.esMvp && enabledStats.mvp) {
          entry.stats.mvp = (entry.stats.mvp ?? 0) + 1;
        }
        leaderMap.set(st.jugadorId, entry);
      }
    }

    return {
      torneo: {
        id: torneo.id,
        folio: torneo.folio,
        nombre: torneo.nombre,
        temporada: torneo.temporada,
        descripcion: torneo.descripcion,
        estado: torneo.estado,
        estadisticasConfig: enabledStats,
        dificultadScore: torneo.organizacion.ratingsPublicos ? torneo.dificultadScore : null,
        ratingsPublicos: torneo.organizacion.ratingsPublicos,
        etiquetaEspacio: getAdaptiveSpaceLabel(torneo.deporte.clave, torneo.modalidad.clave),
        etiquetaOficial: getAdaptiveOfficialLabel(torneo.deporte.clave),
        organizacion: {
          id: torneo.organizacion.id,
          folio: torneo.organizacion.folio,
          nombre: torneo.organizacion.nombre,
          etiquetaTipo: torneo.organizacion.etiquetaTipo,
        },
        deporte: torneo.deporte,
        modalidad: torneo.modalidad,
        categorias: torneo.categorias,
        sedes: torneo.organizacion.sedes,
      },
      standingsByCategory,
      partidos: torneo.partidos.map((p) => ({
        id: p.id,
        folio: p.folio,
        categoriaTorneoId: p.categoriaTorneoId,
        jornadaNumero: p.jornadaNumero,
        fechaHora: p.fechaHora,
        estado: p.estado,
        esDobleJornada: p.esDobleJornada,
        marcadorLocal: p.marcadorLocal,
        marcadorVisitante: p.marcadorVisitante,
        setsLocal: p.setsLocal,
        setsVisitante: p.setsVisitante,
        detalleMarcadorJson: p.detalleMarcadorJson,
        equipoLocal: p.equipoLocal,
        equipoVisitante: p.equipoVisitante,
        sede: p.sede,
        espacioJuego: p.espacioJuego,
      })),
      lideresTemporada: Array.from(leaderMap.values()),
      ratingsJugadores: torneo.organizacion.ratingsPublicos
        ? torneo.ratingsJugadores.map((r) => ({
            jugadorId: r.jugador.id,
            folio: r.jugador.folio,
            nombreCompleto: r.jugador.nombreCompleto,
            categoriaTorneoId: r.categoriaTorneoId,
            partidosJugados: r.partidosJugados,
            rating0a100: r.rating0a100,
            nivel: r.nivel,
            factorDificultad: r.factorDificultad,
          }))
        : [],
    };
  });

  /**
   * Organization historical accumulated leaders across ALL tournaments of that organization.
   */
  app.get('/api/public/organizations/:folioOrId/leaders', async (req, reply) => {
    const { folioOrId } = req.params as { folioOrId: string };
    const q = req.query as { deporte?: string; modalidad?: string; rama?: string };

    const org = await prisma.organizacion.findFirst({
      where: { OR: [{ id: folioOrId }, { folio: normalizeFolio(folioOrId) }] },
      select: { id: true, folio: true, nombre: true, etiquetaTipo: true },
    });
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });

    const statsRows = await prisma.estadisticaPartidoJugador.findMany({
      where: {
        asistio: true,
        partido: {
          estado: { in: ['JUGADO', 'DEFAULT'] },
          torneo: {
            organizacionId: org.id,
            ...(q.deporte ? { deporte: { clave: q.deporte } } : {}),
            ...(q.modalidad ? { modalidad: { clave: q.modalidad } } : {}),
          },
          ...(q.rama ? { categoriaTorneo: { rama: q.rama as 'varonil' | 'femenil' | 'mixto' } } : {}),
        },
      },
      include: {
        jugador: { select: { id: true, folio: true, nombreCompleto: true } },
        partido: { select: { torneo: { select: { folio: true, nombre: true, temporada: true } } } },
      },
    });

    const map = new Map<
      string,
      {
        jugadorId: string;
        folio: string;
        nombreCompleto: string;
        partidos: number;
        temporadas: Set<string>;
        stats: Record<string, number>;
      }
    >();

    for (const row of statsRows) {
      const entry = map.get(row.jugadorId) ?? {
        jugadorId: row.jugador.id,
        folio: row.jugador.folio,
        nombreCompleto: row.jugador.nombreCompleto,
        partidos: 0,
        temporadas: new Set<string>(),
        stats: {},
      };
      entry.partidos += 1;
      entry.temporadas.add(`${row.partido.torneo.folio} (${row.partido.torneo.temporada})`);
      const json = (row.statsJson ?? {}) as Record<string, number>;
      for (const [k, v] of Object.entries(json)) {
        if (typeof v === 'number') {
          entry.stats[k] = (entry.stats[k] ?? 0) + v;
        }
      }
      if (row.esMvp) entry.stats.mvp = (entry.stats.mvp ?? 0) + 1;
      map.set(row.jugadorId, entry);
    }

    return {
      organizacion: org,
      lideresHistoricos: Array.from(map.values()).map((e) => ({
        jugadorId: e.jugadorId,
        folio: e.folio,
        nombreCompleto: e.nombreCompleto,
        partidos: e.partidos,
        temporadas: Array.from(e.temporadas),
        stats: e.stats,
      })),
    };
  });

  app.post('/api/public/contact', async (req, reply) => {
    const parsed = contactDemoSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Revisa los campos del formulario.', details: parsed.error.flatten() });
    }
    const created = await prisma.solicitudDemo.create({
      data: {
        nombre: parsed.data.nombre,
        organizacion: parsed.data.organizacion,
        correo: parsed.data.correo,
        telefono: parsed.data.telefono,
        deportePrincipal: parsed.data.deportePrincipal,
        mensaje: parsed.data.mensaje,
        fechaDeseada: parsed.data.fechaDeseada ?? null,
      },
    });
    return reply.status(201).send({ ok: true, id: created.id });
  });
}
