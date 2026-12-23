import {
  BASE_TEAM_ELO,
  calculateCategoryLevel,
  calculateCategoryPlayerRatings,
  calculateEffectiveTeamRating,
  calculateEloUpdate,
  calculateRosterStrengthBonus,
  calculateTournamentDifficulty,
} from '@rostersport/shared';
import { prisma } from '../lib/prisma.js';

/**
 * Replays all official matches (JUGADO / DEFAULT) of a tournament category cleanly from base Elo 1200,
 * recomputes player 0-100 ratings using ONLY enabled tournament stats, applies roster strength bonus,
 * updates category level/competitiveness, and updates overall tournament difficulty.
 * Safe to call after official match capture OR after an organizer's audited match correction.
 */
export async function recalculateCategoryAndTournamentRatings(torneoId: string, categoriaTorneoId: string) {
  const torneo = await prisma.torneo.findUnique({
    where: { id: torneoId },
    include: { deporte: true, categorias: true },
  });
  if (!torneo) return;

  const teams = await prisma.categoriaEquipo.findMany({
    where: { torneoId, categoriaTorneoId },
    include: {
      jugadores: { where: { activo: true }, select: { jugadorId: true } },
    },
  });

  const officialMatches = await prisma.partido.findMany({
    where: {
      torneoId,
      categoriaTorneoId,
      estado: { in: ['JUGADO', 'DEFAULT'] },
    },
    orderBy: [{ jornadaNumero: 'asc' }, { actaFinalizadaEn: 'asc' }, { createdAt: 'asc' }],
    include: { estadisticas: true },
  });

  // 1. Replay Elo from BASE_TEAM_ELO (1200)
  const eloMap = new Map<string, number>(teams.map((t) => [t.id, BASE_TEAM_ELO]));
  const gamesPlayedTeam = new Map<string, number>(teams.map((t) => [t.id, 0]));

  for (const m of officialMatches) {
    const rLocal = eloMap.get(m.equipoLocalCatId) ?? BASE_TEAM_ELO;
    const rVisit = eloMap.get(m.equipoVisitanteCatId) ?? BASE_TEAM_ELO;
    const upd = calculateEloUpdate({
      ratingLocal: rLocal,
      ratingVisitante: rVisit,
      marcadorLocal: m.marcadorLocal,
      marcadorVisitante: m.marcadorVisitante,
    });
    eloMap.set(m.equipoLocalCatId, upd.newRatingLocal);
    eloMap.set(m.equipoVisitanteCatId, upd.newRatingVisitante);
    gamesPlayedTeam.set(m.equipoLocalCatId, (gamesPlayedTeam.get(m.equipoLocalCatId) ?? 0) + 1);
    gamesPlayedTeam.set(
      m.equipoVisitanteCatId,
      (gamesPlayedTeam.get(m.equipoVisitanteCatId) ?? 0) + 1
    );
  }

  // 2. Preliminary category difficulty from Elo ratings
  const prelimLevel = calculateCategoryLevel({
    teams: teams.map((t) => ({
      ratingEfectivo: eloMap.get(t.id) ?? BASE_TEAM_ELO,
      partidosJugados: gamesPlayedTeam.get(t.id) ?? 0,
    })),
    matches: officialMatches.map((m) => ({
      marcadorLocal: m.marcadorLocal,
      marcadorVisitante: m.marcadorVisitante,
    })),
  });

  // 3. Aggregate player stats across official matches of this category
  const playerTotals = new Map<string, { partidosJugados: number; totals: Record<string, number> }>();
  for (const m of officialMatches) {
    for (const st of m.estadisticas) {
      if (!st.asistio) continue;
      const entry = playerTotals.get(st.jugadorId) ?? { partidosJugados: 0, totals: {} };
      entry.partidosJugados += 1;
      const rawStats = (st.statsJson ?? {}) as Record<string, number>;
      for (const [k, v] of Object.entries(rawStats)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          entry.totals[k] = (entry.totals[k] ?? 0) + v;
        }
      }
      if (st.esMvp) {
        entry.totals.mvp = (entry.totals.mvp ?? 0) + 1;
      }
      playerTotals.set(st.jugadorId, entry);
    }
  }

  const enabledStats = (torneo.estadisticasConfigJson ?? {}) as Record<string, boolean>;
  const playerRatings = calculateCategoryPlayerRatings({
    sportKey: torneo.deporte.clave,
    enabledStats,
    players: Array.from(playerTotals.entries()).map(([jugadorId, data]) => ({
      jugadorId,
      partidosJugados: data.partidosJugados,
      totals: data.totals,
    })),
    factorDificultad: prelimLevel.factorDificultad,
    minPartidosCalibracion: torneo.minPartidosCalibracion,
  });

  const playerRatingMap = new Map(playerRatings.map((p) => [p.jugadorId, p]));

  // 4. Compute Roster Strength Bonus + Effective Team Rating for each team
  const effectiveTeams: Array<{ id: string; elo: number; efectivo: number; pj: number }> = [];
  for (const t of teams) {
    const elo = eloMap.get(t.id) ?? BASE_TEAM_ELO;
    const activeRatings = t.jugadores
      .map((j) => playerRatingMap.get(j.jugadorId))
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .map((r) => ({ rating0a100: r.rating0a100, nivel: r.nivel }));

    const rosterBonus = calculateRosterStrengthBonus(activeRatings, {
      bonoTope: torneo.bonoPlantillaTope,
    });
    const efectivo = calculateEffectiveTeamRating(elo, rosterBonus);
    effectiveTeams.push({ id: t.id, elo, efectivo, pj: gamesPlayedTeam.get(t.id) ?? 0 });

    await prisma.categoriaEquipo.update({
      where: { id: t.id },
      data: { eloRating: elo, ratingEfectivo: efectivo },
    });
  }

  // 5. Final category level using Effective Team Ratings
  const finalLevel = calculateCategoryLevel({
    teams: effectiveTeams.map((t) => ({ ratingEfectivo: t.efectivo, partidosJugados: t.pj })),
    matches: officialMatches.map((m) => ({
      marcadorLocal: m.marcadorLocal,
      marcadorVisitante: m.marcadorVisitante,
    })),
  });

  await prisma.categoriaTorneo.update({
    where: { id: categoriaTorneoId },
    data: {
      nivelRating: finalLevel.nivelRating,
      competitividadIdx: finalLevel.competitividadIdx,
      factorDificultad: finalLevel.factorDificultad,
    },
  });

  // 6. Recompute final player ratings with final category difficulty factor & persist snapshots
  const finalPlayerRatings = calculateCategoryPlayerRatings({
    sportKey: torneo.deporte.clave,
    enabledStats,
    players: Array.from(playerTotals.entries()).map(([jugadorId, data]) => ({
      jugadorId,
      partidosJugados: data.partidosJugados,
      totals: data.totals,
    })),
    factorDificultad: finalLevel.factorDificultad,
    minPartidosCalibracion: torneo.minPartidosCalibracion,
  });

  for (const pr of finalPlayerRatings) {
    await prisma.ratingJugadorTorneo.upsert({
      where: {
        jugadorId_torneoId_categoriaTorneoId: {
          jugadorId: pr.jugadorId,
          torneoId,
          categoriaTorneoId,
        },
      },
      update: {
        partidosJugados: pr.partidosJugados,
        rating0a100: pr.rating0a100,
        nivel: pr.nivel,
        factorDificultad: pr.factorDificultad,
        desgloseJson: {
          rawImpactPerGame: pr.rawImpactPerGame,
          enabledStatsUsed: pr.enabledStatsUsed,
        },
      },
      create: {
        jugadorId: pr.jugadorId,
        torneoId,
        categoriaTorneoId,
        partidosJugados: pr.partidosJugados,
        rating0a100: pr.rating0a100,
        nivel: pr.nivel,
        factorDificultad: pr.factorDificultad,
        desgloseJson: {
          rawImpactPerGame: pr.rawImpactPerGame,
          enabledStatsUsed: pr.enabledStatsUsed,
        },
      },
    });
  }

  // 7. Update overall tournament difficulty
  const [allCats, totalTeams, totalMatches, prevSeasons] = await Promise.all([
    prisma.categoriaTorneo.findMany({ where: { torneoId }, select: { nivelRating: true } }),
    prisma.categoriaEquipo.count({ where: { torneoId } }),
    prisma.partido.count({ where: { torneoId, estado: { in: ['JUGADO', 'DEFAULT'] } } }),
    prisma.torneo.count({
      where: { organizacionId: torneo.organizacionId, estado: 'FINALIZADO', id: { not: torneoId } },
    }),
  ]);

  const diff = calculateTournamentDifficulty({
    categoryLevels: allCats.map((c) => c.nivelRating),
    totalTeams,
    totalOfficialMatches: totalMatches,
    previousSeasonsCount: prevSeasons,
  });

  await prisma.torneo.update({
    where: { id: torneoId },
    data: { dificultadScore: diff.dificultadScore },
  });
}
