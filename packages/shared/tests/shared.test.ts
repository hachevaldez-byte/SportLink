import { describe, expect, it } from 'vitest';
import {
  BASE_TEAM_ELO,
  calculateCategoryLevel,
  calculateCategoryPlayerRatings,
  calculateChargeBalance,
  calculateEffectiveTeamRating,
  calculateEloUpdate,
  calculateRosterStrengthBonus,
  calculateStandings,
  canBlockPlayerForDebt,
  detectScheduleConflicts,
  evaluatePlayerEligibility,
  formatFolio,
  generateSyntheticExtCode,
  generateWeeklyFixtureSuggestions,
  getAdaptiveOfficialLabel,
  getAdaptiveSpaceLabel,
  isMinorPlayer,
  maskCurp,
  nameSimilarity,
  validateCurp,
  validateNewAbono,
} from '../src/index.js';

describe('RosterSport Shared — Adaptive Terminology & Folios', () => {
  it('resolves adaptive space and official labels across all 4 sports', () => {
    expect(getAdaptiveSpaceLabel('beisbol_softbol', 'beisbol_9_7')).toBe('Diamante / Campo');
    expect(getAdaptiveSpaceLabel('beisbol_softbol', 'baseball5')).toBe('Cancha');
    expect(getAdaptiveSpaceLabel('futbol_soccer', 'futbol_11')).toBe('Campo');
    expect(getAdaptiveSpaceLabel('futbol_soccer', 'futsal')).toBe('Cancha');
    expect(getAdaptiveSpaceLabel('voleibol', 'voleibol_sala_6v6')).toBe('Cancha');
    expect(getAdaptiveSpaceLabel('flag_football', 'flag_5v5')).toBe('Campo');

    expect(getAdaptiveOfficialLabel('beisbol_softbol')).toBe('Umpire / Anotador');
    expect(getAdaptiveOfficialLabel('futbol_soccer')).toBe('Árbitro');
    expect(getAdaptiveOfficialLabel('flag_football')).toBe('Oficial / Referee');
  });

  it('formats sequential entity folios cleanly', () => {
    expect(formatFolio('ORG', 1)).toBe('ORG-0001');
    expect(formatFolio('TOR', 12)).toBe('TOR-0012');
    expect(formatFolio('EQP', 7)).toBe('EQP-0007');
    expect(formatFolio('JUG', 42)).toBe('JUG-000042');
    expect(formatFolio('JGO', 105)).toBe('JGO-000105');
    expect(formatFolio('COB', 9)).toBe('COB-000009');
  });
});

describe('RosterSport Shared — CURP, Synthetic EXT- & Eligibility', () => {
  it('validates official CURP structure, birth date, sex, and century digit', () => {
    const valid = validateCurp('GARC020514HNLMRRA5', {
      fechaNacimiento: '2002-05-14',
      sexo: 'M',
    });
    expect(valid.valid).toBe(true);
    expect(valid.normalized).toBe('GARC020514HNLMRRA5');

    const mismatchSex = validateCurp('GARC020514HNLMRRA5', {
      fechaNacimiento: '2002-05-14',
      sexo: 'F',
    });
    expect(mismatchSex.valid).toBe(false);

    const mismatchCentury = validateCurp('GARC020514HNLMRR05', {
      fechaNacimiento: '2002-05-14',
      sexo: 'M',
    });
    expect(mismatchCentury.valid).toBe(false);
    expect(maskCurp('GARC020514HNLMRRA5')).toBe('GARC**********RRA5');
  });

  it('generates deterministic EXT- code ignoring accents/case and detects similar names', () => {
    const code1 = generateSyntheticExtCode({
      nombreCompleto: 'José María Pérez',
      fechaNacimiento: '2001-08-20',
      sexo: 'M',
      paisOrigen: 'Colombia',
    });
    const code2 = generateSyntheticExtCode({
      nombreCompleto: '  JOSE   MARIA PEREZ ',
      fechaNacimiento: '2001-08-20',
      sexo: 'M',
      paisOrigen: 'colombia',
    });
    expect(code1).toMatch(/^EXT-[0-9A-F]{14}$/);
    expect(code1).toBe(code2);
    expect(nameSimilarity('Jose Maria Perez', 'José María Peres')).toBeGreaterThan(0.85);
  });

  it('evaluates player eligibility by rama, year range, date range, and minor status', () => {
    expect(
      evaluatePlayerEligibility(
        { fechaNacimiento: '2014-06-10', sexo: 'F' },
        { rama: 'femenil', reglaEdadTipo: 'rango_anos', anoMin: 2013, anoMax: 2015 }
      ).eligible
    ).toBe(true);

    expect(
      evaluatePlayerEligibility(
        { fechaNacimiento: '2014-06-10', sexo: 'M' },
        { rama: 'femenil', reglaEdadTipo: 'rango_anos', anoMin: 2013, anoMax: 2015 }
      ).eligible
    ).toBe(false);

    expect(
      evaluatePlayerEligibility(
        { fechaNacimiento: '2012-12-31', sexo: 'M' },
        {
          rama: 'mixto',
          reglaEdadTipo: 'rango_fechas',
          fechaNacimientoMin: '2013-01-01',
          fechaNacimientoMax: '2015-12-31',
        }
      ).eligible
    ).toBe(false);

    expect(isMinorPlayer('2012-03-01', new Date('2026-12-21'))).toBe(true);
    expect(isMinorPlayer('2000-03-01', new Date('2026-12-21'))).toBe(false);
  });
});

describe('RosterSport Shared — Partial Payments & Strict Debt Block Rule', () => {
  it('computes partial payment balances, statuses, and blocks overpayments', () => {
    const p1 = calculateChargeBalance(1000, [{ monto: 350 }, { monto: 150 }]);
    expect(p1.totalAbonado).toBe(500);
    expect(p1.saldoPendiente).toBe(500);
    expect(p1.estado).toBe('PARCIAL');

    const over = validateNewAbono(1000, [{ monto: 500 }], 600);
    expect(over.valid).toBe(false);

    const finish = validateNewAbono(1000, [{ monto: 500 }], 500);
    expect(finish.valid).toBe(true);
    expect(finish.nextSummary?.estado).toBe('LIQUIDADO');
    expect(finish.nextSummary?.saldoPendiente).toBe(0);
  });

  it('forbids debt block unless registered pending debt > 0 exists', () => {
    expect(canBlockPlayerForDebt([]).allowed).toBe(false);
    expect(canBlockPlayerForDebt([{ estado: 'LIQUIDADO', saldoPendiente: 0 }]).allowed).toBe(false);
    const ok = canBlockPlayerForDebt([
      { estado: 'PARCIAL', saldoPendiente: 250 },
      { estado: 'PENDIENTE', saldoPendiente: 150 },
    ]);
    expect(ok.allowed).toBe(true);
    expect(ok.totalPendingDebt).toBe(400);
  });
});

describe('RosterSport Shared — Weekly Fixture Generator (Overdue + Doubleheader + Conflicts)', () => {
  const teams = [
    { categoriaEquipoId: 't1', equipoId: 'clubA', nombre: 'Equipo 1' },
    { categoriaEquipoId: 't2', equipoId: 'clubB', nombre: 'Equipo 2' },
    { categoriaEquipoId: 't3', equipoId: 'clubC', nombre: 'Equipo 3' },
    { categoriaEquipoId: 't4', equipoId: 'clubD', nombre: 'Equipo 4' },
  ];

  it('prioritizes overdue PENDIENTE/REPROGRAMADO matches before creating new pairings', () => {
    const out = generateWeeklyFixtureSuggestions({
      availableTeamCatIds: ['t1', 't2', 't3', 't4'],
      allTeams: teams,
      existingMatches: [
        {
          id: 'm-old',
          equipoLocalCatId: 't2',
          equipoVisitanteCatId: 't4',
          estado: 'PENDIENTE',
          jornadaNumero: 1,
        },
      ],
      dobleJornada: false,
    });

    expect(out.suggestedMatches[0]).toMatchObject({
      source: 'ATRASADO',
      existingMatchId: 'm-old',
      equipoLocalCatId: 't2',
      equipoVisitanteCatId: 't4',
    });
    expect(out.suggestedMatches).toHaveLength(2);
  });

  it('supports double matchday (dobleJornada) pairing teams with 2 DIFFERENT opponents', () => {
    const out = generateWeeklyFixtureSuggestions({
      availableTeamCatIds: ['t1', 't2', 't3', 't4'],
      allTeams: teams,
      existingMatches: [],
      dobleJornada: true,
    });
    expect(out.suggestedMatches).toHaveLength(4);
    expect(out.suggestedMatches.some((m) => m.esDobleJornada)).toBe(true);
    // Ensure no pair repeats in the same matchday
    const pairSet = new Set(
      out.suggestedMatches.map((m) => [m.equipoLocalCatId, m.equipoVisitanteCatId].sort().join('::'))
    );
    expect(pairSet.size).toBe(out.suggestedMatches.length);
  });

  it('detects space, team, and multi-category club schedule conflicts', () => {
    const conflicts = detectScheduleConflicts([
      {
        id: 'm1',
        equipoLocalCatId: 't1',
        equipoVisitanteCatId: 't2',
        clubLocalId: 'clubA',
        clubVisitanteId: 'clubB',
        espacioJuegoId: 'esp1',
        fechaHora: '2026-12-27T10:00:00Z',
      },
      {
        id: 'm2',
        equipoLocalCatId: 't3',
        equipoVisitanteCatId: 't4',
        clubLocalId: 'clubA', // same club in another category at overlapping time
        clubVisitanteId: 'clubD',
        espacioJuegoId: 'esp1', // same space at overlapping time
        fechaHora: '2026-12-27T10:30:00Z',
      },
    ]);
    expect(conflicts.some((c) => c.type === 'EMPALME_ESPACIO')).toBe(true);
    expect(conflicts.some((c) => c.type === 'EMPALME_CLUB_MULTICATEGORIA')).toBe(true);
  });
});

describe('RosterSport Shared — Elo + Roster Bonus + Difficulty-Normalized Player Ratings', () => {
  it('updates Elo with capped margin multiplier and adds capped roster strength bonus', () => {
    const closeWin = calculateEloUpdate({
      ratingLocal: BASE_TEAM_ELO,
      ratingVisitante: BASE_TEAM_ELO,
      marcadorLocal: 2,
      marcadorVisitante: 1,
    });
    const blowout = calculateEloUpdate({
      ratingLocal: BASE_TEAM_ELO,
      ratingVisitante: BASE_TEAM_ELO,
      marcadorLocal: 25,
      marcadorVisitante: 0,
    });
    expect(closeWin.deltaLocal).toBeGreaterThan(0);
    // Blowout reward is strictly capped (<= 1.4x of base delta)
    expect(blowout.deltaLocal).toBeLessThanOrEqual(closeWin.deltaLocal * 1.41);

    const bonus = calculateRosterStrengthBonus(
      [
        { rating0a100: 94, nivel: 'ELITE' },
        { rating0a100: 90, nivel: 'ELITE' },
        { rating0a100: 88, nivel: 'ELITE' },
      ],
      { bonoTope: 100 }
    );
    expect(bonus).toBeGreaterThan(50);
    expect(bonus).toBeLessThanOrEqual(100);
    expect(calculateEffectiveTeamRating(1200, bonus)).toBe(1200 + bonus);
  });

  it('computes player 0-100 ratings using ONLY enabled stats, respects calibration & difficulty', () => {
    const level = calculateCategoryLevel({
      teams: [
        { ratingEfectivo: 1320, partidosJugados: 5 },
        { ratingEfectivo: 1290, partidosJugados: 5 },
      ],
      matches: [
        { marcadorLocal: 2, marcadorVisitante: 1 },
        { marcadorLocal: 1, marcadorVisitante: 1 },
      ],
    });
    expect(level.factorDificultad).toBeGreaterThan(1.0);

    const ratings = calculateCategoryPlayerRatings({
      sportKey: 'futbol_soccer',
      enabledStats: { goles: true, asistencias: false }, // asistencias disabled -> must be ignored
      factorDificultad: level.factorDificultad,
      minPartidosCalibracion: 3,
      players: [
        { jugadorId: 'p1', partidosJugados: 4, totals: { goles: 8, asistencias: 0 } },
        { jugadorId: 'p2', partidosJugados: 4, totals: { goles: 1, asistencias: 20 } },
        { jugadorId: 'p3', partidosJugados: 2, totals: { goles: 5 } },
      ],
    });

    const r1 = ratings.find((r) => r.jugadorId === 'p1')!;
    const r2 = ratings.find((r) => r.jugadorId === 'p2')!;
    const r3 = ratings.find((r) => r.jugadorId === 'p3')!;

    expect(r1.rating0a100).toBeGreaterThan(r2.rating0a100);
    expect(r1.enabledStatsUsed).toEqual(['goles']);
    expect(r3.nivel).toBe('EN_CALIBRACION');
  });

  it('calculates standings respecting tiebreakers', () => {
    const standings = calculateStandings({
      sportKey: 'futbol_soccer',
      teams: [
        { categoriaEquipoId: 'a', nombre: 'Equipo A', folioEquipo: 'EQP-0001' },
        { categoriaEquipoId: 'b', nombre: 'Equipo B', folioEquipo: 'EQP-0002' },
      ],
      matches: [
        {
          equipoLocalCatId: 'a',
          equipoVisitanteCatId: 'b',
          marcadorLocal: 3,
          marcadorVisitante: 1,
          estado: 'JUGADO',
        },
      ],
    });
    expect(standings[0].categoriaEquipoId).toBe('a');
    expect(standings[0].puntos).toBe(3);
    expect(standings[0].dif).toBe(2);
  });
});
