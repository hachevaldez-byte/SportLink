import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

let app: FastifyInstance;
let dbAvailable = false;

beforeAll(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    // Ensure base sports & folio sequences exist for integration test
    const sportCount = await prisma.deporte.count();
    dbAvailable = sportCount > 0;
  } catch {
    dbAvailable = false;
  }

  if (dbAvailable) {
    app = await buildApp();
    await app.ready();
  }
});

afterAll(async () => {
  if (app) await app.close();
  await prisma.$disconnect();
});

describe('RosterSport API — Integration Tests against PostgreSQL 19 (torneos_deportivos)', () => {
  const unique = `it_${Date.now()}`;

  it('enforces CURP privacy, same-key double-team lock, non-automatic origin transfer, debt block rule, club billing gate, idempotent arbitraje, audited match correction, and public privacy', async () => {
    if (!dbAvailable) {
      console.warn(
        '[SKIP] Base de datos torneos_deportivos no configurada/migrada/seedeada todavía. Ejecuta bootstrap.sql, setup-env.ps1, db:deploy y db:seed para correr las pruebas de integración contra PostgreSQL 19.'
      );
      return;
    }

    // 1. Register Organizer, Team A, Team B, and Player User
    const orgReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: `org_${unique}@test.local`,
        password: 'Password123!',
        nombre: 'Organizador Test',
        rol: 'organizador',
        organizacionNombre: `Liga ${unique}`,
        etiquetaTipo: 'Circuito',
      },
    });
    expect(orgReg.statusCode).toBe(201);
    const orgAuth = orgReg.json();

    const teamAReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: `teama_${unique}@test.local`,
        password: 'Password123!',
        nombre: 'Coach A',
        rol: 'equipo',
        equipoNombre: `Club A ${unique}`,
      },
    });
    expect(teamAReg.statusCode).toBe(201);
    const teamAAuth = teamAReg.json();

    const teamBReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: `teamb_${unique}@test.local`,
        password: 'Password123!',
        nombre: 'Coach B',
        rol: 'equipo',
        equipoNombre: `Club B ${unique}`,
      },
    });
    expect(teamBReg.statusCode).toBe(201);
    const teamBAuth = teamBReg.json();

    const playerUserReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        email: `player_${unique}@test.local`,
        password: 'Password123!',
        nombre: 'Jugador Integracion',
        rol: 'jugador',
      },
    });
    expect(playerUserReg.statusCode).toBe(201);
    const playerAuth = playerUserReg.json();

    // 2. Fetch sport/modality & create Tournament + Category
    const cfgRes = await app.inject({ method: 'GET', url: '/api/public/config' });
    const futbol = cfgRes.json().sports.find((s: { clave: string }) => s.clave === 'futbol_soccer');
    const mod7 = futbol.modalidades[0];

    const torRes = await app.inject({
      method: 'POST',
      url: '/api/organizations/tournaments',
      headers: { authorization: `Bearer ${orgAuth.accessToken}` },
      payload: {
        deporteId: futbol.id,
        modalidadId: mod7.id,
        nombre: `Copa ${unique}`,
        temporada: '2026',
        tarifaArbitrajeDefault: 400,
      },
    });
    expect(torRes.statusCode).toBe(201);
    const torneo = torRes.json().torneo;

    const catTorRes = await app.inject({
      method: 'POST',
      url: `/api/organizations/tournaments/${torneo.id}/categories`,
      headers: { authorization: `Bearer ${orgAuth.accessToken}` },
      payload: {
        nombre: 'Libre Varonil',
        rama: 'varonil',
        reglaEdadTipo: 'libre',
      },
    });
    expect(catTorRes.statusCode).toBe(201);
    const catTorneo = catTorRes.json().categoria;

    // 3. Team A creates a standalone category (sinTorneo) AND a tournament category
    const catStandaloneRes = await app.inject({
      method: 'POST',
      url: '/api/teams/categories',
      headers: { authorization: `Bearer ${teamAAuth.accessToken}` },
      payload: {
        nombre: 'Entrenamiento Sin Liga',
        deporteId: futbol.id,
        modalidadId: mod7.id,
        rama: 'varonil',
        reglaEdadTipo: 'libre',
      },
    });
    expect(catStandaloneRes.statusCode).toBe(201);
    const catStandalone = catStandaloneRes.json().categoria;

    // Club->Player charges MUST be blocked (403) on standalone category without tournament
    const blockedChargeRes = await app.inject({
      method: 'GET',
      url: `/api/teams/categories/${catStandalone.id}/charges`,
      headers: { authorization: `Bearer ${teamAAuth.accessToken}` },
    });
    expect(blockedChargeRes.statusCode).toBe(403);

    // Create tournament categories for Team A & Team B in SAME tournament + SAME category
    const catTeamARes = await app.inject({
      method: 'POST',
      url: '/api/teams/categories',
      headers: { authorization: `Bearer ${teamAAuth.accessToken}` },
      payload: {
        nombre: 'Club A Libre',
        deporteId: futbol.id,
        modalidadId: mod7.id,
        rama: 'varonil',
        reglaEdadTipo: 'libre',
        torneoId: torneo.id,
        categoriaTorneoId: catTorneo.id,
      },
    });
    expect(catTeamARes.statusCode).toBe(201);
    const catTeamA = catTeamARes.json().categoria;

    const catTeamBRes = await app.inject({
      method: 'POST',
      url: '/api/teams/categories',
      headers: { authorization: `Bearer ${teamBAuth.accessToken}` },
      payload: {
        nombre: 'Club B Libre',
        deporteId: futbol.id,
        modalidadId: mod7.id,
        rama: 'varonil',
        reglaEdadTipo: 'libre',
        torneoId: torneo.id,
        categoriaTorneoId: catTorneo.id,
      },
    });
    expect(catTeamBRes.statusCode).toBe(201);
    const catTeamB = catTeamBRes.json().categoria;

    // 4. Team A registers player with valid CURP linked to playerAuth email
    const suffixDigit = String(Math.floor(Math.random() * 9));
    const curp = `GARC020514HNLMRRA${suffixDigit}`;
    const createPlayerRes = await app.inject({
      method: 'POST',
      url: '/api/teams/players',
      headers: { authorization: `Bearer ${teamAAuth.accessToken}` },
      payload: {
        nombreCompleto: 'Carlos García Test',
        telefono: '8112345678',
        fechaNacimiento: '2002-05-14',
        sexo: 'M',
        tipoSangre: 'O+',
        sinCurp: false,
        curp,
        emailJugador: `player_${unique}@test.local`,
      },
    });
    expect(createPlayerRes.statusCode).toBe(201);
    const jugador = createPlayerRes.json().jugador;

    // 5. CURP PRIVACY CHECK: Team B looks up CURP -> must NEVER receive phone, bloodType, full photo, or docs
    const lookupRes = await app.inject({
      method: 'POST',
      url: '/api/teams/players/lookup',
      headers: { authorization: `Bearer ${teamBAuth.accessToken}` },
      payload: { curp },
    });
    expect(lookupRes.statusCode).toBe(200);
    const lookupBody = lookupRes.json();
    expect(lookupBody.status).toBe('ACTIVO_OTRO_EQUIPO');
    expect(lookupBody.telefono).toBeUndefined();
    expect(lookupBody.tipoSangre).toBeUndefined();
    expect(lookupBody.doc1Path).toBeUndefined();

    // 6. Team A assigns player to catTeamA
    const assignARes = await app.inject({
      method: 'POST',
      url: `/api/teams/categories/${catTeamA.id}/players`,
      headers: { authorization: `Bearer ${teamAAuth.accessToken}` },
      payload: { jugadorIds: [jugador.id] },
    });
    expect(assignARes.statusCode).toBe(200);

    // 7. Team B requests 2nd-team authorization -> Team A approves -> SAME-KEY tournament category MUST STILL BE BLOCKED (409)
    const req2ndRes = await app.inject({
      method: 'POST',
      url: '/api/teams/players',
      headers: { authorization: `Bearer ${teamBAuth.accessToken}` },
      payload: {
        nombreCompleto: 'Carlos García Test',
        telefono: '8112345678',
        fechaNacimiento: '2002-05-14',
        sexo: 'M',
        tipoSangre: 'O+',
        sinCurp: false,
        curp,
      },
    });
    expect(req2ndRes.statusCode).toBe(202);
    const linkBId = req2ndRes.json().relacionId;

    const approve2nd = await app.inject({
      method: 'POST',
      url: `/api/teams/authorizations/${linkBId}/decision`,
      headers: { authorization: `Bearer ${teamAAuth.accessToken}` },
      payload: { aprobar: true },
    });
    expect(approve2nd.statusCode).toBe(200);

    const sameKeyAttempt = await app.inject({
      method: 'POST',
      url: `/api/teams/categories/${catTeamB.id}/players`,
      headers: { authorization: `Bearer ${teamBAuth.accessToken}` },
      payload: { jugadorIds: [jugador.id] },
    });
    expect(sameKeyAttempt.statusCode).toBe(409);

    // 8. STRICT DEBT BLOCK RULE: Team A tries to block by ADEUDO with NO registered charge -> 400
    const badDebtBlock = await app.inject({
      method: 'POST',
      url: `/api/teams/players/${jugador.id}/block`,
      headers: { authorization: `Bearer ${teamAAuth.accessToken}` },
      payload: { motivoTipo: 'ADEUDO', motivoDetalle: 'Debe arbitrajes no registrados' },
    });
    expect(badDebtBlock.statusCode).toBe(400);

    // Register charge on tournament category -> now ADEUDO block is allowed
    const chargeRes = await app.inject({
      method: 'POST',
      url: `/api/teams/categories/${catTeamA.id}/charges`,
      headers: { authorization: `Bearer ${teamAAuth.accessToken}` },
      payload: {
        jugadorId: jugador.id,
        tipo: 'mensualidad',
        concepto: 'Mensualidad Abril',
        montoTotal: 500,
      },
    });
    expect(chargeRes.statusCode).toBe(201);
    const chargeId = chargeRes.json().cargo.id;

    // Partial abono ($200 -> saldo $300 PARCIAL)
    const abonoRes = await app.inject({
      method: 'POST',
      url: `/api/teams/charges/${chargeId}/abonos`,
      headers: { authorization: `Bearer ${teamAAuth.accessToken}` },
      payload: { monto: 200, metodo: 'EFECTIVO' },
    });
    expect(abonoRes.statusCode).toBe(201);
    expect(abonoRes.json().cargo.saldoPendiente).toBe(300);
    expect(abonoRes.json().cargo.estado).toBe('PARCIAL');

    // 9. NO AUTOMATIC ORIGIN TRANSFER when Team A unlinks player active in Team B
    const unlinkA = await app.inject({
      method: 'POST',
      url: `/api/teams/players/${jugador.id}/unlink`,
      headers: { authorization: `Bearer ${teamAAuth.accessToken}` },
      payload: { motivoBaja: 'Fin de temporada' },
    });
    expect(unlinkA.statusCode).toBe(200);
    expect(unlinkA.json().autoPromotedSecondTeam).toBe(false);

    const dbAfterUnlink = await prisma.jugador.findUnique({ where: { id: jugador.id } });
    expect(dbAfterUnlink?.equipoOrigenId).toBeNull();

    // Team B accepts origin -> STILL not origin until Player also accepts!
    const teamBAccept = await app.inject({
      method: 'POST',
      url: `/api/teams/players/${jugador.id}/accept-origin`,
      headers: { authorization: `Bearer ${teamBAuth.accessToken}` },
    });
    expect(teamBAccept.statusCode).toBe(200);
    expect(teamBAccept.json().esNuevoEquipoOrigen).toBe(false);

    // Player explicitly accepts Team B -> NOW Team B becomes Origin Team
    const playerAccept = await app.inject({
      method: 'POST',
      url: `/api/players/origin-transfer/${linkBId}/accept`,
      headers: { authorization: `Bearer ${playerAuth.accessToken}` },
    });
    expect(playerAccept.statusCode).toBe(200);
    expect(playerAccept.json().esNuevoEquipoOrigen).toBe(true);

    // 10. IDEMPOTENT AUTO-ARBITRAJE ON FIXTURE PUBLISH + AUDITED MATCH CORRECTION
    const matchRes = await app.inject({
      method: 'POST',
      url: `/api/organizations/tournaments/${torneo.id}/matches`,
      headers: { authorization: `Bearer ${orgAuth.accessToken}` },
      payload: {
        categoriaTorneoId: catTorneo.id,
        jornadaNumero: 1,
        equipoLocalCatId: catTeamA.id,
        equipoVisitanteCatId: catTeamB.id,
        fechaHora: new Date().toISOString(),
      },
    });
    expect(matchRes.statusCode).toBe(201);
    const partido = matchRes.json().partido;

    const pub1 = await app.inject({
      method: 'POST',
      url: `/api/organizations/tournaments/${torneo.id}/fixture/publish`,
      headers: { authorization: `Bearer ${orgAuth.accessToken}` },
      payload: { matchIds: [partido.id] },
    });
    expect(pub1.statusCode).toBe(200);
    expect(pub1.json().cargosArbitrajeCreados).toHaveLength(2);

    // Publishing again MUST NOT duplicate arbitraje charges
    const pub2 = await app.inject({
      method: 'POST',
      url: `/api/organizations/tournaments/${torneo.id}/fixture/publish`,
      headers: { authorization: `Bearer ${orgAuth.accessToken}` },
      payload: { matchIds: [partido.id] },
    });
    expect(pub2.statusCode).toBe(200);
    expect(pub2.json().cargosArbitrajeCreados).toHaveLength(0);
    expect(pub2.json().cargosArbitrajeExistentesOmitidos).toHaveLength(2);

    // Audited correction of match by organizer
    const corrRes = await app.inject({
      method: 'PATCH',
      url: `/api/organizations/matches/${partido.id}/correct`,
      headers: { authorization: `Bearer ${orgAuth.accessToken}` },
      payload: {
        motivo: 'Ajuste oficial por acta firmada',
        marcadorLocal: 3,
        marcadorVisitante: 1,
      },
    });
    expect(corrRes.statusCode).toBe(200);
    expect(corrRes.json().auditoria.motivo).toBe('Ajuste oficial por acta firmada');

    // 11. PUBLIC PRIVACY CHECK: zero personal data leakage on public search
    const pubSearch = await app.inject({
      method: 'GET',
      url: `/api/public/search?q=${encodeURIComponent(jugador.folio)}`,
    });
    expect(pubSearch.statusCode).toBe(200);
    const rawText = pubSearch.body;
    expect(rawText).not.toContain(curp);
    expect(rawText).not.toContain('8112345678');
    expect(rawText).not.toContain('2002-05-14');
    expect(rawText).not.toContain('"tipoSangre"');
  });
});
