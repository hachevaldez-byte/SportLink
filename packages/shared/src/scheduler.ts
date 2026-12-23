export type MatchStatus =
  | 'PENDIENTE'
  | 'PROGRAMADO'
  | 'EN_VIVO'
  | 'JUGADO'
  | 'REPROGRAMADO'
  | 'DEFAULT';

export interface SchedulableTeam {
  categoriaEquipoId: string;
  equipoId: string; // Club ID (used to detect multi-category club conflicts)
  nombre: string;
  bloqueadoPorOrganizacion?: boolean;
}

export interface ExistingMatchRecord {
  id: string;
  equipoLocalCatId: string;
  equipoVisitanteCatId: string;
  estado: MatchStatus;
  jornadaNumero: number;
}

export interface WeeklySuggestionInput {
  availableTeamCatIds: string[];
  allTeams: SchedulableTeam[];
  existingMatches: ExistingMatchRecord[];
  dobleJornada?: boolean;
  /** Number of rounds per pairing (1 for single round-robin, 2 for home/away) */
  vueltas?: 1 | 2;
  /** If true, teams blocked by org debt are excluded from suggestions */
  excludeBlockedTeams?: boolean;
}

export interface SuggestedMatch {
  source: 'ATRASADO' | 'NUEVO';
  existingMatchId?: string;
  equipoLocalCatId: string;
  equipoVisitanteCatId: string;
  esDobleJornada: boolean;
  prioridad: number; // 1 = overdue/rescheduled, 2 = regular new match, 3 = doubleheader second match
}

export interface WeeklySuggestionOutput {
  suggestedMatches: SuggestedMatch[];
  unpairedTeamCatIds: string[];
  excludedBlockedTeamCatIds: string[];
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

/**
 * Intelligent weekly fixture generator:
 * 1. Filters to checked available teams (optionally excluding org-blocked teams).
 * 2. Prioritizes existing PENDIENTE / REPROGRAMADO overdue matches between available teams first.
 * 3. Proposes fresh pairings respecting round-robin history (fewest prior meetings first).
 * 4. Supports optional dobleJornada (up to 2 games vs 2 DIFFERENT opponents on the same matchday).
 */
export function generateWeeklyFixtureSuggestions(
  input: WeeklySuggestionInput
): WeeklySuggestionOutput {
  const {
    availableTeamCatIds,
    allTeams,
    existingMatches,
    dobleJornada = false,
    vueltas = 1,
    excludeBlockedTeams = true,
  } = input;

  const teamMap = new Map(allTeams.map((t) => [t.categoriaEquipoId, t]));
  const excludedBlockedTeamCatIds: string[] = [];

  const eligibleIds = Array.from(new Set(availableTeamCatIds)).filter((id) => {
    const team = teamMap.get(id);
    if (!team) return false;
    if (excludeBlockedTeams && team.bloqueadoPorOrganizacion) {
      excludedBlockedTeamCatIds.push(id);
      return false;
    }
    return true;
  });

  const eligibleSet = new Set(eligibleIds);
  const maxGamesPerTeam = dobleJornada ? 2 : 1;
  const assignedCount = new Map<string, number>(eligibleIds.map((id) => [id, 0]));
  const opponentsThisWeek = new Map<string, Set<string>>(
    eligibleIds.map((id) => [id, new Set<string>()])
  );

  // Track how many times each pair has already played or been scheduled
  const historicalPairCounts = new Map<string, number>();
  for (const m of existingMatches) {
    if (m.estado === 'JUGADO' || m.estado === 'PROGRAMADO' || m.estado === 'EN_VIVO' || m.estado === 'DEFAULT') {
      const k = pairKey(m.equipoLocalCatId, m.equipoVisitanteCatId);
      historicalPairCounts.set(k, (historicalPairCounts.get(k) ?? 0) + 1);
    }
  }

  const suggestedMatches: SuggestedMatch[] = [];

  const canPair = (a: string, b: string): boolean => {
    if (a === b) return false;
    if ((assignedCount.get(a) ?? 0) >= maxGamesPerTeam) return false;
    if ((assignedCount.get(b) ?? 0) >= maxGamesPerTeam) return false;
    if (opponentsThisWeek.get(a)?.has(b)) return false; // Never play same opponent twice in one week
    return true;
  };

  const registerPair = (match: SuggestedMatch) => {
    const { equipoLocalCatId: a, equipoVisitanteCatId: b } = match;
    assignedCount.set(a, (assignedCount.get(a) ?? 0) + 1);
    assignedCount.set(b, (assignedCount.get(b) ?? 0) + 1);
    opponentsThisWeek.get(a)?.add(b);
    opponentsThisWeek.get(b)?.add(a);
    const k = pairKey(a, b);
    historicalPairCounts.set(k, (historicalPairCounts.get(k) ?? 0) + 1);
    suggestedMatches.push(match);
  };

  // PASS 1: Prioritize overdue PENDIENTE / REPROGRAMADO matches between available teams (oldest jornada first)
  const overdueMatches = existingMatches
    .filter(
      (m) =>
        (m.estado === 'PENDIENTE' || m.estado === 'REPROGRAMADO') &&
        eligibleSet.has(m.equipoLocalCatId) &&
        eligibleSet.has(m.equipoVisitanteCatId)
    )
    .sort((a, b) => a.jornadaNumero - b.jornadaNumero);

  for (const m of overdueMatches) {
    if (canPair(m.equipoLocalCatId, m.equipoVisitanteCatId)) {
      const isDouble =
        (assignedCount.get(m.equipoLocalCatId) ?? 0) >= 1 ||
        (assignedCount.get(m.equipoVisitanteCatId) ?? 0) >= 1;
      registerPair({
        source: 'ATRASADO',
        existingMatchId: m.id,
        equipoLocalCatId: m.equipoLocalCatId,
        equipoVisitanteCatId: m.equipoVisitanteCatId,
        esDobleJornada: isDouble,
        prioridad: 1,
      });
    }
  }

  // PASS 2 (and PASS 3 if dobleJornada): Generate new matches for teams that still have capacity
  const maxPasses = dobleJornada ? 2 : 1;
  for (let pass = 1; pass <= maxPasses; pass++) {
    // Teams wanting at least `pass` games
    const candidates = eligibleIds
      .filter((id) => (assignedCount.get(id) ?? 0) < pass)
      .sort((a, b) => (assignedCount.get(a) ?? 0) - (assignedCount.get(b) ?? 0));

    // Build all valid candidate pairs sorted by fewest historical meetings
    const validPairs: Array<{ a: string; b: string; count: number }> = [];
    for (let i = 0; i < candidates.length; i++) {
      for (let j = i + 1; j < candidates.length; j++) {
        const a = candidates[i];
        const b = candidates[j];
        if (!canPair(a, b)) continue;
        const histCount = historicalPairCounts.get(pairKey(a, b)) ?? 0;
        if (histCount < vueltas) {
          validPairs.push({ a, b, count: histCount });
        }
      }
    }

    validPairs.sort((x, y) => x.count - y.count);

    for (const pair of validPairs) {
      if ((assignedCount.get(pair.a) ?? 0) >= pass) continue;
      if ((assignedCount.get(pair.b) ?? 0) >= pass) continue;
      if (!canPair(pair.a, pair.b)) continue;

      const isDouble =
        (assignedCount.get(pair.a) ?? 0) >= 1 || (assignedCount.get(pair.b) ?? 0) >= 1;
      registerPair({
        source: 'NUEVO',
        equipoLocalCatId: pair.a,
        equipoVisitanteCatId: pair.b,
        esDobleJornada: isDouble,
        prioridad: isDouble ? 3 : 2,
      });
    }
  }

  const unpairedTeamCatIds = eligibleIds.filter((id) => (assignedCount.get(id) ?? 0) === 0);

  return {
    suggestedMatches,
    unpairedTeamCatIds,
    excludedBlockedTeamCatIds,
  };
}

export interface ScheduledSlotItem {
  id: string;
  equipoLocalCatId: string;
  equipoVisitanteCatId: string;
  clubLocalId?: string;
  clubVisitanteId?: string;
  espacioJuegoId?: string | null;
  fechaHora?: string | Date | null;
  duracionMinutos?: number;
}

export interface ScheduleConflict {
  type: 'EMPALME_ESPACIO' | 'EMPALME_EQUIPO' | 'EMPALME_CLUB_MULTICATEGORIA';
  severity: 'error' | 'warning';
  matchIds: [string, string];
  message: string;
}

/**
 * Detects time overlaps for same space, same team category, or same club playing in multiple categories.
 */
export function detectScheduleConflicts(slots: ScheduledSlotItem[]): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const parsed = slots
    .filter((s) => s.fechaHora != null)
    .map((s) => {
      const start = new Date(s.fechaHora as string | Date).getTime();
      const durationMs = (s.duracionMinutos ?? 75) * 60_000;
      return { ...s, start, end: start + durationMs };
    })
    .filter((s) => Number.isFinite(s.start));

  for (let i = 0; i < parsed.length; i++) {
    for (let j = i + 1; j < parsed.length; j++) {
      const a = parsed[i];
      const b = parsed[j];
      const overlaps = a.start < b.end && b.start < a.end;
      if (!overlaps) continue;

      if (a.espacioJuegoId && b.espacioJuegoId && a.espacioJuegoId === b.espacioJuegoId) {
        conflicts.push({
          type: 'EMPALME_ESPACIO',
          severity: 'error',
          matchIds: [a.id, b.id],
          message: 'Dos partidos están programados en el mismo espacio de juego con horario empalmado.',
        });
      }

      const teamsA = [a.equipoLocalCatId, a.equipoVisitanteCatId];
      const teamsB = [b.equipoLocalCatId, b.equipoVisitanteCatId];
      if (teamsA.some((t) => teamsB.includes(t))) {
        conflicts.push({
          type: 'EMPALME_EQUIPO',
          severity: 'error',
          matchIds: [a.id, b.id],
          message: 'Un equipo tiene dos partidos programados en horarios empalmados.',
        });
      } else {
        const clubsA = [a.clubLocalId, a.clubVisitanteId].filter(Boolean) as string[];
        const clubsB = [b.clubLocalId, b.clubVisitanteId].filter(Boolean) as string[];
        if (clubsA.some((c) => clubsB.includes(c))) {
          conflicts.push({
            type: 'EMPALME_CLUB_MULTICATEGORIA',
            severity: 'warning',
            matchIds: [a.id, b.id],
            message: 'El mismo club tiene partidos simultáneos en distintas categorías.',
          });
        }
      }
    }
  }

  return conflicts;
}
