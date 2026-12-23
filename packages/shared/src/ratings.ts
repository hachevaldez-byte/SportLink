import { getSportCatalogItem, type SportKey } from './sports.js';

export type PlayerRatingTier =
  | 'EN_CALIBRACION'
  | 'INICIAL'
  | 'COMPETITIVO'
  | 'AVANZADO'
  | 'ELITE';

export const BASE_TEAM_ELO = 1200;

/**
 * Updates Elo ratings for two teams after an official match.
 * Margin multiplier is strictly capped to avoid rewarding lopsided blowouts.
 */
export function calculateEloUpdate(params: {
  ratingLocal: number;
  ratingVisitante: number;
  marcadorLocal: number;
  marcadorVisitante: number;
  kFactor?: number;
  marginCap?: number;
}): {
  newRatingLocal: number;
  newRatingVisitante: number;
  deltaLocal: number;
  deltaVisitante: number;
} {
  const {
    ratingLocal,
    ratingVisitante,
    marcadorLocal,
    marcadorVisitante,
    kFactor = 28,
    marginCap = 1.4,
  } = params;

  const expectedLocal = 1 / (1 + Math.pow(10, (ratingVisitante - ratingLocal) / 400));
  const expectedVisitante = 1 - expectedLocal;

  const actualLocal =
    marcadorLocal > marcadorVisitante ? 1 : marcadorLocal < marcadorVisitante ? 0 : 0.5;
  const actualVisitante = 1 - actualLocal;

  const margin = Math.abs(marcadorLocal - marcadorVisitante);
  // Logarithmic capped margin multiplier: 1.0 for draw/1-pt win, smoothly capped at marginCap (default 1.4x)
  const rawMultiplier = margin <= 1 ? 1.0 : 1 + Math.log1p(margin - 1) * 0.22;
  const marginMultiplier = Math.min(marginCap, rawMultiplier);

  const deltaLocal = Math.round(kFactor * marginMultiplier * (actualLocal - expectedLocal) * 10) / 10;
  const deltaVisitante =
    Math.round(kFactor * marginMultiplier * (actualVisitante - expectedVisitante) * 10) / 10;

  return {
    newRatingLocal: Math.round((ratingLocal + deltaLocal) * 10) / 10,
    newRatingVisitante: Math.round((ratingVisitante + deltaVisitante) * 10) / 10,
    deltaLocal,
    deltaVisitante,
  };
}

/**
 * Computes roster strength bonus derived from top active rated players on the team.
 * Elite players raise a team's effective rating (and difficulty of facing that team),
 * capped by `bonoTope`.
 */
export function calculateRosterStrengthBonus(
  activePlayerRatings: Array<{ rating0a100: number; nivel: PlayerRatingTier }>,
  options?: { topCount?: number; baseline?: number; bonoTope?: number }
): number {
  const topCount = options?.topCount ?? 5;
  const baseline = options?.baseline ?? 55;
  const bonoTope = options?.bonoTope ?? 120;

  const calibrated = activePlayerRatings
    .filter((p) => p.nivel !== 'EN_CALIBRACION')
    .map((p) => p.rating0a100)
    .sort((a, b) => b - a)
    .slice(0, topCount);

  if (calibrated.length === 0) return 0;

  const topAvg = calibrated.reduce((sum, v) => sum + v, 0) / calibrated.length;
  if (topAvg <= baseline) return 0;

  // Each point above baseline adds 3.2 Elo bonus points, capped cleanly at bonoTope
  const rawBonus = (topAvg - baseline) * 3.2;
  return Math.round(Math.min(bonoTope, Math.max(0, rawBonus)) * 10) / 10;
}

export function calculateEffectiveTeamRating(eloRating: number, rosterBonus: number): number {
  return Math.round((eloRating + rosterBonus) * 10) / 10;
}

/**
 * Computes category level (weighted average of team effective ratings + competitiveness index)
 * and difficulty multiplier used to normalize player ratings.
 */
export function calculateCategoryLevel(params: {
  teams: Array<{ ratingEfectivo: number; partidosJugados: number }>;
  matches: Array<{ marcadorLocal: number; marcadorVisitante: number }>;
  closeMarginThreshold?: number;
}): {
  nivelRating: number;
  competitividadIdx: number; // 0..1 (% of close matches)
  factorDificultad: number; // e.g., 0.85 .. 1.25
} {
  const { teams, matches, closeMarginThreshold = 2 } = params;

  let weightedSum = 0;
  let totalWeight = 0;
  for (const t of teams) {
    const w = Math.max(1, t.partidosJugados);
    weightedSum += t.ratingEfectivo * w;
    totalWeight += w;
  }
  const avgEffectiveRating = totalWeight > 0 ? weightedSum / totalWeight : BASE_TEAM_ELO;

  const closeMatches = matches.filter(
    (m) => Math.abs(m.marcadorLocal - m.marcadorVisitante) <= closeMarginThreshold
  ).length;
  const competitividadIdx =
    matches.length > 0 ? Math.round((closeMatches / matches.length) * 1000) / 1000 : 0.5;

  // Level blends effective rating + up to +60 pts for high competitiveness
  const nivelRating = Math.round((avgEffectiveRating + competitividadIdx * 60) * 10) / 10;

  // Difficulty factor centered at 1.0 around 1230 rating, bounded [0.85, 1.25]
  const rawFactor = 1 + (nivelRating - 1230) / 800;
  const factorDificultad = Math.round(Math.min(1.25, Math.max(0.85, rawFactor)) * 1000) / 1000;

  return { nivelRating, competitividadIdx, factorDificultad };
}

export function calculateTournamentDifficulty(params: {
  categoryLevels: number[];
  totalTeams: number;
  totalOfficialMatches: number;
  previousSeasonsCount: number;
}): {
  dificultadScore: number; // 0..100
  etiqueta: 'Desarrollo' | 'Estándar' | 'Competitivo' | 'Alta Exigencia';
} {
  const avgCat =
    params.categoryLevels.length > 0
      ? params.categoryLevels.reduce((s, v) => s + v, 0) / params.categoryLevels.length
      : BASE_TEAM_ELO;

  const ratingComponent = Math.min(60, Math.max(15, ((avgCat - 1050) / 400) * 60));
  const volumeComponent = Math.min(25, params.totalTeams * 1.2 + params.totalOfficialMatches * 0.25);
  const continuityComponent = Math.min(15, params.previousSeasonsCount * 4);

  const dificultadScore = Math.round(
    Math.min(100, Math.max(10, ratingComponent + volumeComponent + continuityComponent)) * 10
  ) / 10;

  const etiqueta =
    dificultadScore >= 78
      ? 'Alta Exigencia'
      : dificultadScore >= 60
      ? 'Competitivo'
      : dificultadScore >= 40
      ? 'Estándar'
      : 'Desarrollo';

  return { dificultadScore, etiqueta };
}

export function classifyPlayerTier(
  rating0a100: number,
  partidosJugados: number,
  minPartidosCalibracion = 3
): PlayerRatingTier {
  if (partidosJugados < minPartidosCalibracion) return 'EN_CALIBRACION';
  if (rating0a100 >= 85) return 'ELITE';
  if (rating0a100 >= 70) return 'AVANZADO';
  if (rating0a100 >= 52) return 'COMPETITIVO';
  return 'INICIAL';
}

export interface PlayerRawStatLine {
  jugadorId: string;
  partidosJugados: number;
  totals: Record<string, number>;
}

export interface PlayerRatingResult {
  jugadorId: string;
  partidosJugados: number;
  rawImpactPerGame: number;
  rating0a100: number;
  nivel: PlayerRatingTier;
  factorDificultad: number;
  enabledStatsUsed: string[];
}

/**
 * Computes transparent 0-100 player ratings for a category/tournament using ONLY the
 * statistics enabled for that tournament, normalized against the category average and
 * multiplied by the category/tournament difficulty factor.
 */
export function calculateCategoryPlayerRatings(params: {
  sportKey: SportKey | string;
  enabledStats: Record<string, boolean>;
  players: PlayerRawStatLine[];
  factorDificultad: number;
  minPartidosCalibracion?: number;
}): PlayerRatingResult[] {
  const {
    sportKey,
    enabledStats,
    players,
    factorDificultad,
    minPartidosCalibracion = 3,
  } = params;

  const sport = getSportCatalogItem(sportKey);
  const activeDefs = (sport?.estadisticasDisponibles ?? []).filter(
    (def) => !def.derived && enabledStats[def.key] === true && def.ratingWeight !== 0
  );
  const enabledStatsUsed = activeDefs.map((d) => d.key);

  const rawScores = players.map((p) => {
    const games = Math.max(1, p.partidosJugados);
    let scoreSum = 0;
    for (const def of activeDefs) {
      const val = Number(p.totals[def.key] ?? 0);
      scoreSum += val * def.ratingWeight;
    }
    const perGame = p.partidosJugados > 0 ? scoreSum / games : 0;
    return { ...p, rawImpactPerGame: Math.round(perGame * 100) / 100 };
  });

  const activePlayers = rawScores.filter((p) => p.partidosJugados > 0);
  const mean =
    activePlayers.length > 0
      ? activePlayers.reduce((s, p) => s + p.rawImpactPerGame, 0) / activePlayers.length
      : 0;
  const variance =
    activePlayers.length > 1
      ? activePlayers.reduce((s, p) => s + Math.pow(p.rawImpactPerGame - mean, 2), 0) /
        activePlayers.length
      : 1;
  const stdDev = Math.max(1, Math.sqrt(variance));

  return rawScores.map((p) => {
    const zScore = p.partidosJugados > 0 ? (p.rawImpactPerGame - mean) / stdDev : -0.5;
    // Center at 60, scale by 14 per stdDev, adjust by difficulty factor
    const normalized = (60 + zScore * 14) * factorDificultad;
    const rating0a100 = Math.round(Math.min(100, Math.max(15, normalized)) * 10) / 10;
    const nivel = classifyPlayerTier(rating0a100, p.partidosJugados, minPartidosCalibracion);

    return {
      jugadorId: p.jugadorId,
      partidosJugados: p.partidosJugados,
      rawImpactPerGame: p.rawImpactPerGame,
      rating0a100,
      nivel,
      factorDificultad,
      enabledStatsUsed,
    };
  });
}

export interface StandingMatchInput {
  equipoLocalCatId: string;
  equipoVisitanteCatId: string;
  marcadorLocal: number;
  marcadorVisitante: number;
  estado: string;
  setsLocal?: number;
  setsVisitante?: number;
}

export interface StandingRow {
  categoriaEquipoId: string;
  nombre: string;
  folioEquipo: string;
  jj: number;
  jg: number;
  je: number;
  jp: number;
  af: number; // anotaciones/goles/carreras/puntos a favor
  ac: number; // en contra
  dif: number;
  puntos: number;
  pctVictorias: number;
  setsFavor: number;
  setsContra: number;
  cocienteSets: number;
  cocientePuntos: number;
  eloRating: number;
  ratingEfectivo: number;
}

/**
 * Computes standings table with configurable sport-specific tiebreakers.
 */
export function calculateStandings(params: {
  sportKey: SportKey | string;
  teams: Array<{
    categoriaEquipoId: string;
    nombre: string;
    folioEquipo: string;
    eloRating?: number;
    ratingEfectivo?: number;
  }>;
  matches: StandingMatchInput[];
  tiebreakers?: string[];
}): StandingRow[] {
  const { sportKey, teams, matches } = params;
  const sport = getSportCatalogItem(sportKey);
  const criteria = params.tiebreakers?.length
    ? params.tiebreakers
    : sport?.desempateDefault ?? ['puntos', 'diferencia_goles', 'goles_favor'];

  const rows = new Map<string, StandingRow>(
    teams.map((t) => [
      t.categoriaEquipoId,
      {
        categoriaEquipoId: t.categoriaEquipoId,
        nombre: t.nombre,
        folioEquipo: t.folioEquipo,
        jj: 0,
        jg: 0,
        je: 0,
        jp: 0,
        af: 0,
        ac: 0,
        dif: 0,
        puntos: 0,
        pctVictorias: 0,
        setsFavor: 0,
        setsContra: 0,
        cocienteSets: 0,
        cocientePuntos: 0,
        eloRating: t.eloRating ?? BASE_TEAM_ELO,
        ratingEfectivo: t.ratingEfectivo ?? t.eloRating ?? BASE_TEAM_ELO,
      },
    ])
  );

  // Head-to-head points map: `${teamA}::${teamB}` -> net wins/points
  const headToHead = new Map<string, number>();

  for (const m of matches) {
    if (m.estado !== 'JUGADO' && m.estado !== 'DEFAULT') continue;
    const local = rows.get(m.equipoLocalCatId);
    const visit = rows.get(m.equipoVisitanteCatId);
    if (!local || !visit) continue;

    local.jj += 1;
    visit.jj += 1;
    local.af += m.marcadorLocal;
    local.ac += m.marcadorVisitante;
    visit.af += m.marcadorVisitante;
    visit.ac += m.marcadorLocal;

    local.setsFavor += m.setsLocal ?? 0;
    local.setsContra += m.setsVisitante ?? 0;
    visit.setsFavor += m.setsVisitante ?? 0;
    visit.setsContra += m.setsLocal ?? 0;

    const winPts = sportKey === 'futbol_soccer' ? 3 : 2;
    const drawPts = 1;

    if (m.marcadorLocal > m.marcadorVisitante) {
      local.jg += 1;
      visit.jp += 1;
      local.puntos += winPts;
      headToHead.set(
        `${local.categoriaEquipoId}::${visit.categoriaEquipoId}`,
        (headToHead.get(`${local.categoriaEquipoId}::${visit.categoriaEquipoId}`) ?? 0) + 1
      );
      headToHead.set(
        `${visit.categoriaEquipoId}::${local.categoriaEquipoId}`,
        (headToHead.get(`${visit.categoriaEquipoId}::${local.categoriaEquipoId}`) ?? 0) - 1
      );
    } else if (m.marcadorVisitante > m.marcadorLocal) {
      visit.jg += 1;
      local.jp += 1;
      visit.puntos += winPts;
      headToHead.set(
        `${visit.categoriaEquipoId}::${local.categoriaEquipoId}`,
        (headToHead.get(`${visit.categoriaEquipoId}::${local.categoriaEquipoId}`) ?? 0) + 1
      );
      headToHead.set(
        `${local.categoriaEquipoId}::${visit.categoriaEquipoId}`,
        (headToHead.get(`${local.categoriaEquipoId}::${visit.categoriaEquipoId}`) ?? 0) - 1
      );
    } else {
      local.je += 1;
      visit.je += 1;
      local.puntos += drawPts;
      visit.puntos += drawPts;
    }
  }

  const list = Array.from(rows.values()).map((r) => {
    r.dif = r.af - r.ac;
    r.pctVictorias = r.jj > 0 ? Math.round(((r.jg + r.je * 0.5) / r.jj) * 1000) / 1000 : 0;
    r.cocienteSets =
      r.setsContra > 0 ? Math.round((r.setsFavor / r.setsContra) * 1000) / 1000 : r.setsFavor;
    r.cocientePuntos = r.ac > 0 ? Math.round((r.af / r.ac) * 1000) / 1000 : r.af;
    return r;
  });

  list.sort((a, b) => {
    for (const c of criteria) {
      let diff = 0;
      switch (c) {
        case 'puntos':
          diff = b.puntos - a.puntos;
          break;
        case 'pct_victorias':
          diff = b.pctVictorias - a.pctVictorias;
          break;
        case 'diferencia_goles':
        case 'diferencia_carreras':
        case 'diferencia_puntos':
          diff = b.dif - a.dif;
          break;
        case 'goles_favor':
        case 'carreras_favor':
        case 'puntos_favor':
          diff = b.af - a.af;
          break;
        case 'cociente_sets':
          diff = b.cocienteSets - a.cocienteSets;
          break;
        case 'cociente_puntos':
          diff = b.cocientePuntos - a.cocientePuntos;
          break;
        case 'dominio_directo':
          diff = (headToHead.get(`${b.categoriaEquipoId}::${a.categoriaEquipoId}`) ?? 0);
          break;
      }
      if (diff !== 0) return diff;
    }
    return a.nombre.localeCompare(b.nombre);
  });

  return list;
}
