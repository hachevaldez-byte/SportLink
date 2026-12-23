import React, { useEffect, useState } from 'react';
import {
  Ban,
  CheckSquare,
  DollarSign,
  Download,
  FileSpreadsheet,
  FolderPlus,
  QrCode,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import { isMinorPlayer } from '@rostersport/shared';
import { apiRequest, downloadProtectedFile } from '../lib/api';

interface TeamDashboardData {
  equipo: { id: string; folio: string; nombre: string; ciudad: string | null };
  categorias: Array<{
    id: string;
    nombre: string;
    rama: string;
    reglaEdadTipo: string;
    sinTorneo: boolean;
    cobrosJugadoresHabilitados: boolean;
    torneo: { id: string; folio: string; nombre: string; estado: string } | null;
    deporte: { nombre: string };
    modalidad: { nombre: string };
    jugadores: Array<{ jugador: { id: string; folio: string; nombreCompleto: string } }>;
  }>;
  bancoJugadores: Array<{
    relacionId: string;
    tipo: string;
    estado: string;
    puedeSolicitarSerOrigen: boolean;
    jugador: {
      id: string;
      folio: string;
      nombreCompleto: string;
      fechaNacimiento: string;
      sexo: string;
      tipoSangre: string;
      sinCurpValidada: boolean;
      bloqueadoGlobal: boolean;
      esEquipoOrigen: boolean;
      puedeVerDocumentos: boolean;
      curp: string;
      telefono: string;
    };
  }>;
  solicitudesSegundoEquipo: Array<{
    id: string;
    equipo: { folio: string; nombre: string };
    jugador: { folio: string; nombreCompleto: string };
  }>;
  cargosOrganizaciones: Array<{
    id: string;
    folio: string;
    concepto: string;
    montoTotal: number;
    totalAbonado: number;
    saldoPendiente: number;
    estado: string;
    organizacion: { nombre: string };
    torneo: { folio: string; nombre: string };
  }>;
}

interface SportOption {
  id: string;
  nombre: string;
  modalidades: Array<{ id: string; nombre: string }>;
}

interface PublicTournamentOption {
  id: string;
  folio: string;
  nombre: string;
}

export function TeamDashboard() {
  const [data, setData] = useState<TeamDashboardData | null>(null);
  const [sports, setSports] = useState<SportOption[]>([]);
  const [publicTorneos, setPublicTorneos] = useState<PublicTournamentOption[]>([]);
  const [tab, setTab] = useState<'banco' | 'categorias' | 'cobros' | 'credenciales' | 'orgPagos'>('banco');
  const [msg, setMsg] = useState<string | null>(null);

  // CURP Lookup & New Player
  const [lookupCurp, setLookupCurp] = useState('');
  const [lookupRes, setLookupRes] = useState<Record<string, unknown> | null>(null);
  const [playerForm, setPlayerForm] = useState({
    nombreCompleto: '',
    telefono: '',
    fechaNacimiento: '2005-05-15',
    sexo: 'M' as 'M' | 'F',
    tipoSangre: 'O+',
    sinCurp: false,
    curp: '',
    paisOrigen: 'México',
    doc1Tipo: 'INE / Pasaporte',
    doc2Tipo: 'Acta de Nacimiento',
    tutorNombre: '',
    tutorContacto: '',
    consentimientoPrivacidadAceptado: false,
  });

  // New Category
  const [catForm, setCatForm] = useState({
    nombre: '',
    deporteId: '',
    modalidadId: '',
    rama: 'varonil',
    reglaEdadTipo: 'libre',
    anoMin: '',
    anoMax: '',
    torneoId: '',
    categoriaTorneoId: '',
  });
  const [torneoCats, setTorneoCats] = useState<Array<{ id: string; nombre: string; rama: string }>>([]);

  // Eligible bank modal/panel
  const [activeCatForSuggest, setActiveCatForSuggest] = useState<string | null>(null);
  const [eligiblePlayers, setEligiblePlayers] = useState<
    Array<{ jugador: { id: string; folio: string; nombreCompleto: string }; alreadyEnrolled: boolean }>
  >([]);
  const [selectedEligibleIds, setSelectedEligibleIds] = useState<string[]>([]);

  // Club -> Player charges (only categories with tournament)
  const [chargesCatId, setChargesCatId] = useState('');
  const [clubCharges, setClubCharges] = useState<
    Array<{
      id: string;
      folio: string;
      concepto: string;
      tipo: string;
      montoTotal: number;
      totalAbonado: number;
      saldoPendiente: number;
      estado: string;
      jugador: { id: string; folio: string; nombreCompleto: string };
    }>
  >([]);
  const [newCharge, setNewCharge] = useState({
    jugadorId: '',
    tipo: 'mensualidad',
    concepto: '',
    montoTotal: 300,
  });

  const load = async () => {
    const [teamRes, cfgRes, torRes] = await Promise.all([
      apiRequest<TeamDashboardData>('/api/teams/my'),
      apiRequest<{ sports: SportOption[] }>('/api/public/config'),
      apiRequest<{ torneos: PublicTournamentOption[] }>('/api/public/tournaments'),
    ]);
    setData(teamRes);
    setSports(cfgRes.sports ?? []);
    setPublicTorneos(torRes.torneos ?? []);

    if (!catForm.deporteId && cfgRes.sports[0]) {
      setCatForm((c) => ({
        ...c,
        deporteId: cfgRes.sports[0].id,
        modalidadId: cfgRes.sports[0].modalidades[0]?.id ?? '',
      }));
    }

    const firstWithTorneo = teamRes.categorias.find((c) => c.cobrosJugadoresHabilitados);
    if (!chargesCatId && firstWithTorneo) {
      setChargesCatId(firstWithTorneo.id);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!chargesCatId) {
      setClubCharges([]);
      return;
    }
    apiRequest<{ cargos: typeof clubCharges }>(`/api/teams/categories/${chargesCatId}/charges`)
      .then((d) => setClubCharges(d.cargos ?? []))
      .catch(() => setClubCharges([]));
  }, [chargesCatId]);

  if (!data) return <div className="max-w-7xl mx-auto p-8">Cargando panel del equipo...</div>;

  const isMinor = isMinorPlayer(playerForm.fechaNacimiento);
  const selectedSport = sports.find((s) => s.id === catForm.deporteId);
  const categoriesWithTournament = data.categorias.filter((c) => c.cobrosJugadoresHabilitados);

  const handleCurpLookup = async () => {
    if (!lookupCurp.trim()) return;
    try {
      const res = await apiRequest<Record<string, unknown>>('/api/teams/players/lookup', {
        method: 'POST',
        body: JSON.stringify({ curp: lookupCurp }),
      });
      setLookupRes(res);
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const handleRegisterPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await apiRequest<{ mensaje?: string; jugador?: { folio: string } }>('/api/teams/players', {
        method: 'POST',
        body: JSON.stringify(playerForm),
      });
      setMsg(res.mensaje || `Jugador registrado en el banco general (${res.jugador?.folio ?? ''}).`);
      setPlayerForm({ ...playerForm, nombreCompleto: '', curp: '', telefono: '' });
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const openEligibleBank = async (catId: string) => {
    setActiveCatForSuggest(catId);
    const res = await apiRequest<{
      sugeridosElegibles: Array<{
        jugador: { id: string; folio: string; nombreCompleto: string };
        alreadyEnrolled: boolean;
      }>;
    }>(`/api/teams/categories/${catId}/eligible-bank`);
    setEligiblePlayers(res.sugeridosElegibles ?? []);
    setSelectedEligibleIds([]);
  };

  const handleAssignEligible = async () => {
    if (!activeCatForSuggest || selectedEligibleIds.length === 0) return;
    try {
      const res = await apiRequest<{ added: string[]; rejected: Array<{ reason: string }> }>(
        `/api/teams/categories/${activeCatForSuggest}/players`,
        { method: 'POST', body: JSON.stringify({ jugadorIds: selectedEligibleIds }) }
      );
      setMsg(
        `Integrados: ${res.added.length}. ${
          res.rejected.length > 0 ? `Rechazados: ${res.rejected.map((r) => r.reason).join('; ')}` : ''
        }`
      );
      setActiveCatForSuggest(null);
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const handleBlockPlayer = async (jugadorId: string) => {
    const tipo = window.prompt('Motivo de bloqueo: escribe ADEUDO o MAL_COMPORTAMIENTO', 'MAL_COMPORTAMIENTO');
    if (!tipo) return;
    const motivoDetalle = window.prompt('Describe el motivo detallado del bloqueo:', 'Incumplimiento grave de reglamento');
    if (!motivoDetalle) return;
    try {
      await apiRequest(`/api/teams/players/${jugadorId}/block`, {
        method: 'POST',
        body: JSON.stringify({ motivoTipo: tipo.trim().toUpperCase(), motivoDetalle }),
      });
      setMsg('Jugador bloqueado globalmente.');
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-piano text-ivory-elevated rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rs-folio">{data.equipo.folio}</span>
            <span className="text-xs font-bold uppercase text-mint">Cuenta Gratuita de Equipo / Club</span>
          </div>
          <h1 className="font-display text-3xl font-bold uppercase mt-1">{data.equipo.nombre}</h1>
          <p className="text-xs text-ivory/70">
            Banco general de jugadores, categorías (con o sin liga), credenciales QR/CR80 y cobros privados.
          </p>
        </div>

        <button
          onClick={() => void downloadProtectedFile('/api/teams/credentials.pdf', `credenciales-${data.equipo.folio}.pdf`)}
          className="rs-btn-primary text-xs"
        >
          <Download className="w-4 h-4" /> Descargar PDF CR80 del Club
        </button>
      </div>

      {msg && (
        <div className="rounded-lg bg-mint/30 border border-mint px-4 py-3 text-xs font-bold text-piano">
          {msg}
        </div>
      )}

      {/* Pending 2nd-team authorizations from other clubs */}
      {data.solicitudesSegundoEquipo.length > 0 && (
        <div className="rs-card p-5 border-l-4 border-l-amber-600 space-y-2">
          <h2 className="font-display text-xl uppercase flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-700" /> Solicitudes de Autorización de 2º Equipo
          </h2>
          {data.solicitudesSegundoEquipo.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-amber-50 p-3 rounded-lg">
              <span>
                <strong>{s.equipo.nombre}</strong> ({s.equipo.folio}) solicita autorización para{' '}
                <strong>{s.jugador.nombreCompleto}</strong> ({s.jugador.folio}).
              </span>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    await apiRequest(`/api/teams/authorizations/${s.id}/decision`, {
                      method: 'POST',
                      body: JSON.stringify({ aprobar: true }),
                    });
                    setMsg('Autorización de 2º equipo aprobada.');
                    await load();
                  }}
                  className="rounded bg-mint px-3 py-1 font-bold text-piano"
                >
                  Autorizar
                </button>
                <button
                  onClick={async () => {
                    await apiRequest(`/api/teams/authorizations/${s.id}/decision`, {
                      method: 'POST',
                      body: JSON.stringify({ aprobar: false }),
                    });
                    setMsg('Solicitud rechazada.');
                    await load();
                  }}
                  className="rounded bg-red-100 text-red-800 px-3 py-1 font-bold"
                >
                  Rechazar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'banco', label: `Banco de Jugadores (${data.bancoJugadores.length})`, icon: Users },
          { id: 'categorias', label: `Categorías (${data.categorias.length})`, icon: FolderPlus },
          ...(categoriesWithTournament.length > 0
            ? [{ id: 'cobros', label: 'Cobros a Jugadores', icon: DollarSign }]
            : []),
          { id: 'credenciales', label: 'Credenciales QR / CR80', icon: QrCode },
          { id: 'orgPagos', label: 'Pagos a Organizaciones', icon: FileSpreadsheet },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold uppercase ${
                tab === t.id ? 'bg-mint text-piano' : 'bg-ivory-elevated border border-ivory-border'
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'banco' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {/* Protected CURP Lookup */}
            <div className="rs-card p-5 space-y-3">
              <h2 className="font-display text-xl uppercase">Consulta Protegida de CURP</h2>
              <div className="flex gap-2">
                <input
                  className="rs-input uppercase"
                  placeholder="CURP (18 caracteres)"
                  value={lookupCurp}
                  onChange={(e) => setLookupCurp(e.target.value)}
                />
                <button onClick={() => void handleCurpLookup()} className="rs-btn-dark text-xs shrink-0">
                  Consultar
                </button>
              </div>
              {lookupRes && (
                <div className="rounded-lg bg-ivory p-3 text-xs space-y-1">
                  <div className="font-bold">Estatus: {String(lookupRes.status)}</div>
                  {Boolean(lookupRes.folio) && <div>Folio: {String(lookupRes.folio)}</div>}
                  {Boolean(lookupRes.nombreIniciales) && (
                    <div>Jugador: {String(lookupRes.nombreIniciales)}</div>
                  )}
                  {Boolean(lookupRes.mensaje) && <div>{String(lookupRes.mensaje)}</div>}
                </div>
              )}
            </div>

            {/* Register Player Form */}
            <form onSubmit={handleRegisterPlayer} className="rs-card p-5 space-y-3">
              <h2 className="font-display text-xl uppercase flex items-center gap-2">
                <UserPlus className="w-5 h-5" /> Alta en Banco General
              </h2>
              <input
                required
                className="rs-input"
                placeholder="Nombre completo"
                value={playerForm.nombreCompleto}
                onChange={(e) => setPlayerForm({ ...playerForm, nombreCompleto: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  className="rs-input"
                  placeholder="Teléfono"
                  value={playerForm.telefono}
                  onChange={(e) => setPlayerForm({ ...playerForm, telefono: e.target.value })}
                />
                <input
                  required
                  type="date"
                  className="rs-input"
                  value={playerForm.fechaNacimiento}
                  onChange={(e) => setPlayerForm({ ...playerForm, fechaNacimiento: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  className="rs-input"
                  value={playerForm.sexo}
                  onChange={(e) => setPlayerForm({ ...playerForm, sexo: e.target.value as 'M' | 'F' })}
                >
                  <option value="M">Masculino</option>
                  <option value="F">Femenino</option>
                </select>
                <select
                  className="rs-input"
                  value={playerForm.tipoSangre}
                  onChange={(e) => setPlayerForm({ ...playerForm, tipoSangre: e.target.value })}
                >
                  {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'DESCONOCIDO'].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={playerForm.sinCurp}
                  onChange={(e) => setPlayerForm({ ...playerForm, sinCurp: e.target.checked })}
                />
                Sin CURP (extranjero / en trámite — genera código EXT-)
              </label>

              {!playerForm.sinCurp ? (
                <input
                  required
                  className="rs-input uppercase"
                  placeholder="CURP oficial (18 caracteres)"
                  value={playerForm.curp}
                  onChange={(e) => setPlayerForm({ ...playerForm, curp: e.target.value })}
                />
              ) : (
                <input
                  required
                  className="rs-input"
                  placeholder="País de origen"
                  value={playerForm.paisOrigen}
                  onChange={(e) => setPlayerForm({ ...playerForm, paisOrigen: e.target.value })}
                />
              )}

              {isMinor && (
                <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 space-y-2">
                  <div className="text-xs font-bold text-amber-900">
                    Jugador menor de 18 años — Datos del Tutor obligatorios
                  </div>
                  <input
                    required
                    className="rs-input"
                    placeholder="Nombre de madre/padre/tutor"
                    value={playerForm.tutorNombre}
                    onChange={(e) => setPlayerForm({ ...playerForm, tutorNombre: e.target.value })}
                  />
                  <input
                    required
                    className="rs-input"
                    placeholder="Teléfono / contacto del tutor"
                    value={playerForm.tutorContacto}
                    onChange={(e) => setPlayerForm({ ...playerForm, tutorContacto: e.target.value })}
                  />
                  <label className="flex items-start gap-2 text-xs">
                    <input
                      required
                      type="checkbox"
                      checked={playerForm.consentimientoPrivacidadAceptado}
                      onChange={(e) =>
                        setPlayerForm({
                          ...playerForm,
                          consentimientoPrivacidadAceptado: e.target.checked,
                        })
                      }
                    />
                    Acepto el Aviso de Privacidad y manejo seguro de documentos del menor.
                  </label>
                </div>
              )}

              <button className="rs-btn-primary w-full text-xs">Registrar Jugador en Banco</button>
            </form>
          </div>

          {/* Club Bank Table */}
          <div className="lg:col-span-3 rs-card p-5 space-y-3">
            <h2 className="font-display text-2xl uppercase">Banco General del Club</h2>
            <div className="space-y-3">
              {data.bancoJugadores.map((item) => (
                <div
                  key={item.relacionId}
                  className="rounded-xl border border-ivory-border bg-ivory/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rs-folio">{item.jugador.folio}</span>
                      <strong>{item.jugador.nombreCompleto}</strong>
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-piano text-ivory-elevated">
                        {item.tipo} · {item.estado}
                      </span>
                      {item.jugador.sinCurpValidada && (
                        <span className="text-[11px] font-bold rounded bg-amber-100 text-amber-800 px-2 py-0.5">
                          Sin CURP validada
                        </span>
                      )}
                      {item.jugador.bloqueadoGlobal && (
                        <span className="text-[11px] font-bold rounded bg-red-100 text-red-800 px-2 py-0.5">
                          BLOQUEADO
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-piano/70 mt-1 tabular-nums">
                      Nac: {item.jugador.fechaNacimiento} · Sexo: {item.jugador.sexo} · Sangre:{' '}
                      {item.jugador.tipoSangre} · ID: {item.jugador.curp} · Docs visibles:{' '}
                      {item.jugador.puedeVerDocumentos ? 'Sí (Origen)' : 'Protegidos'}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.puedeSolicitarSerOrigen && (
                      <button
                        onClick={async () => {
                          await apiRequest(`/api/teams/players/${item.jugador.id}/accept-origin`, {
                            method: 'POST',
                          });
                          setMsg('Aceptación del club registrada. Se requiere confirmación del jugador.');
                          await load();
                        }}
                        className="rounded bg-mint px-2.5 py-1 text-xs font-bold text-piano"
                      >
                        Aceptar como Origen
                      </button>
                    )}
                    {item.estado === 'ACTIVO' && (
                      <>
                        <button
                          onClick={async () => {
                            await apiRequest(`/api/teams/players/${item.jugador.id}/unlink`, {
                              method: 'POST',
                              body: JSON.stringify({ motivoBaja: 'Baja solicitada por club' }),
                            });
                            setMsg('Jugador desvinculado conservando historial.');
                            await load();
                          }}
                          className="rounded border border-piano/30 px-2.5 py-1 text-xs font-semibold"
                        >
                          Dar de baja
                        </button>
                        <button
                          onClick={() => void handleBlockPlayer(item.jugador.id)}
                          className="rounded bg-red-100 text-red-800 px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Ban className="w-3.5 h-3.5" /> Bloquear
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'categorias' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/api/teams/categories', {
                method: 'POST',
                body: JSON.stringify({
                  ...catForm,
                  anoMin: catForm.anoMin ? Number(catForm.anoMin) : null,
                  anoMax: catForm.anoMax ? Number(catForm.anoMax) : null,
                  torneoId: catForm.torneoId || null,
                  categoriaTorneoId: catForm.categoriaTorneoId || null,
                }),
              });
              setCatForm({ ...catForm, nombre: '' });
              setMsg('Categoría del equipo creada.');
              await load();
            }}
            className="rs-card p-6 space-y-3"
          >
            <h2 className="font-display text-2xl uppercase">Nueva Categoría del Club</h2>
            <p className="text-xs text-piano/70">
              Puedes crearla sin torneo/liga (módulo de cobros oculto) o inscribirla a un torneo activo.
            </p>
            <input
              required
              className="rs-input"
              placeholder="Nombre (Ej. Halcones Sub-14)"
              value={catForm.nombre}
              onChange={(e) => setCatForm({ ...catForm, nombre: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                className="rs-input"
                value={catForm.deporteId}
                onChange={(e) => {
                  const sp = sports.find((s) => s.id === e.target.value);
                  setCatForm({
                    ...catForm,
                    deporteId: e.target.value,
                    modalidadId: sp?.modalidades[0]?.id ?? '',
                  });
                }}
              >
                {sports.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
              <select
                className="rs-input"
                value={catForm.modalidadId}
                onChange={(e) => setCatForm({ ...catForm, modalidadId: e.target.value })}
              >
                {selectedSport?.modalidades.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                className="rs-input"
                value={catForm.rama}
                onChange={(e) => setCatForm({ ...catForm, rama: e.target.value })}
              >
                <option value="varonil">Varonil</option>
                <option value="femenil">Femenil</option>
                <option value="mixto">Mixto</option>
              </select>
              <select
                className="rs-input"
                value={catForm.reglaEdadTipo}
                onChange={(e) => setCatForm({ ...catForm, reglaEdadTipo: e.target.value })}
              >
                <option value="libre">Libre</option>
                <option value="rango_anos">Rango de años</option>
                <option value="rango_fechas">Rango de fechas</option>
              </select>
            </div>
            <select
              className="rs-input"
              value={catForm.torneoId}
              onChange={async (e) => {
                const tid = e.target.value;
                setCatForm({ ...catForm, torneoId: tid, categoriaTorneoId: '' });
                if (tid) {
                  const detail = await apiRequest<{
                    torneo: { categorias: Array<{ id: string; nombre: string; rama: string }> };
                  }>(`/api/public/tournaments/${tid}`);
                  setTorneoCats(detail.torneo.categorias ?? []);
                } else {
                  setTorneoCats([]);
                }
              }}
            >
              <option value="">Sin liga / sin torneo (solo gestión interna)</option>
              {publicTorneos.map((t) => (
                <option key={t.id} value={t.id}>
                  Inscribir en: {t.folio} — {t.nombre}
                </option>
              ))}
            </select>
            {torneoCats.length > 0 && (
              <select
                required
                className="rs-input"
                value={catForm.categoriaTorneoId}
                onChange={(e) => setCatForm({ ...catForm, categoriaTorneoId: e.target.value })}
              >
                <option value="">Selecciona categoría del torneo...</option>
                {torneoCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} ({c.rama})
                  </option>
                ))}
              </select>
            )}
            <button className="rs-btn-primary text-xs">Crear Categoría</button>
          </form>

          <div className="space-y-4">
            {data.categorias.map((c) => (
              <div key={c.id} className="rs-card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl uppercase">{c.nombre}</h3>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-ivory border border-ivory-border">
                    {c.torneo ? `${c.torneo.folio} · ${c.torneo.nombre}` : 'Sin liga / torneo'}
                  </span>
                </div>
                <p className="text-xs text-piano/70">
                  {c.deporte.nombre} · {c.modalidad.nombre} · Rama {c.rama} · {c.jugadores.length} jugadores
                </p>
                <button
                  onClick={() => void openEligibleBank(c.id)}
                  className="rs-btn-dark text-xs py-1.5"
                >
                  <CheckSquare className="w-4 h-4" /> Integrar jugadores elegibles del banco
                </button>
              </div>
            ))}

            {activeCatForSuggest && (
              <div className="rs-card p-5 border-2 border-mint space-y-3">
                <h4 className="font-display text-lg uppercase">
                  Jugadores Elegibles Sugeridos (por rama y edad)
                </h4>
                {eligiblePlayers.map((ep) => (
                  <label key={ep.jugador.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      disabled={ep.alreadyEnrolled}
                      checked={ep.alreadyEnrolled || selectedEligibleIds.includes(ep.jugador.id)}
                      onChange={() =>
                        setSelectedEligibleIds((prev) =>
                          prev.includes(ep.jugador.id)
                            ? prev.filter((x) => x !== ep.jugador.id)
                            : [...prev, ep.jugador.id]
                        )
                      }
                    />
                    <span className="rs-folio">{ep.jugador.folio}</span> {ep.jugador.nombreCompleto}{' '}
                    {ep.alreadyEnrolled && <span className="text-piano/50">(Ya inscrito)</span>}
                  </label>
                ))}
                <div className="flex gap-2">
                  <button onClick={() => void handleAssignEligible()} className="rs-btn-primary text-xs">
                    Integrar seleccionados
                  </button>
                  <button onClick={() => setActiveCatForSuggest(null)} className="rs-btn-outline text-xs">
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'cobros' && categoriesWithTournament.length > 0 && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              className="rs-input max-w-sm"
              value={chargesCatId}
              onChange={(e) => setChargesCatId(e.target.value)}
            >
              {categoriesWithTournament.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} ({c.torneo?.folio})
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <button
                onClick={() =>
                  void downloadProtectedFile(
                    `/api/teams/charges/export?format=xlsx&categoriaEquipoId=${chargesCatId}`,
                    `cobros-${data.equipo.folio}.xlsx`
                  )
                }
                className="rs-btn-dark text-xs"
              >
                Exportar Excel
              </button>
              <button
                onClick={() =>
                  void downloadProtectedFile(
                    `/api/teams/charges/export?format=csv&categoriaEquipoId=${chargesCatId}`,
                    `cobros-${data.equipo.folio}.csv`
                  )
                }
                className="rs-btn-outline text-xs"
              >
                Exportar CSV
              </button>
              <button
                onClick={() =>
                  void downloadProtectedFile(
                    `/api/teams/charges/export?format=pdf&categoriaEquipoId=${chargesCatId}`,
                    `cobros-${data.equipo.folio}.pdf`
                  )
                }
                className="rs-btn-primary text-xs"
              >
                Exportar PDF
              </button>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest(`/api/teams/categories/${chargesCatId}/charges`, {
                method: 'POST',
                body: JSON.stringify(newCharge),
              });
              setNewCharge({ ...newCharge, concepto: '' });
              setMsg('Cargo privado creado y notificado al jugador.');
              const d = await apiRequest<{ cargos: typeof clubCharges }>(
                `/api/teams/categories/${chargesCatId}/charges`
              );
              setClubCharges(d.cargos ?? []);
            }}
            className="rs-card p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
          >
            <select
              required
              className="rs-input"
              value={newCharge.jugadorId}
              onChange={(e) => setNewCharge({ ...newCharge, jugadorId: e.target.value })}
            >
              <option value="">Selecciona jugador...</option>
              {data.bancoJugadores
                .filter((b) => b.estado === 'ACTIVO')
                .map((b) => (
                  <option key={b.jugador.id} value={b.jugador.id}>
                    {b.jugador.folio} — {b.jugador.nombreCompleto}
                  </option>
                ))}
            </select>
            <select
              className="rs-input"
              value={newCharge.tipo}
              onChange={(e) => setNewCharge({ ...newCharge, tipo: e.target.value })}
            >
              <option value="mensualidad">Mensualidad</option>
              <option value="arbitraje">Arbitraje</option>
              <option value="inscripcion">Inscripción</option>
              <option value="uniforme_otro">Uniforme / Otro</option>
            </select>
            <input
              required
              className="rs-input"
              placeholder="Concepto"
              value={newCharge.concepto}
              onChange={(e) => setNewCharge({ ...newCharge, concepto: e.target.value })}
            />
            <input
              required
              type="number"
              className="rs-input tabular-nums"
              value={newCharge.montoTotal}
              onChange={(e) => setNewCharge({ ...newCharge, montoTotal: Number(e.target.value) })}
            />
            <button className="rs-btn-primary text-xs">Registrar Cargo</button>
          </form>

          <div className="rs-card overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-piano text-ivory-elevated text-xs uppercase">
                <tr>
                  <th className="p-3 text-left">Folio</th>
                  <th className="p-3 text-left">Jugador</th>
                  <th className="p-3 text-left">Concepto</th>
                  <th className="p-3 text-right">Total</th>
                  <th className="p-3 text-right">Abonado</th>
                  <th className="p-3 text-right">Pendiente</th>
                  <th className="p-3 text-center">Estado</th>
                  <th className="p-3 text-right">Abono</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-border">
                {clubCharges.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3">
                      <span className="rs-folio">{c.folio}</span>
                    </td>
                    <td className="p-3 font-semibold">{c.jugador.nombreCompleto}</td>
                    <td className="p-3 text-xs">{c.concepto}</td>
                    <td className="p-3 text-right">${c.montoTotal.toFixed(2)}</td>
                    <td className="p-3 text-right">${c.totalAbonado.toFixed(2)}</td>
                    <td className="p-3 text-right font-bold">${c.saldoPendiente.toFixed(2)}</td>
                    <td className="p-3 text-center text-xs font-bold">{c.estado}</td>
                    <td className="p-3 text-right">
                      {c.saldoPendiente > 0 && (
                        <button
                          onClick={async () => {
                            const m = window.prompt(`Monto abono (saldo $${c.saldoPendiente.toFixed(2)}):`, String(c.saldoPendiente));
                            if (!m) return;
                            await apiRequest(`/api/teams/charges/${c.id}/abonos`, {
                              method: 'POST',
                              body: JSON.stringify({ monto: Number(m), metodo: 'EFECTIVO' }),
                            });
                            const d = await apiRequest<{ cargos: typeof clubCharges }>(
                              `/api/teams/categories/${chargesCatId}/charges`
                            );
                            setClubCharges(d.cargos ?? []);
                          }}
                          className="rounded bg-mint px-2.5 py-1 text-xs font-bold text-piano"
                        >
                          + Abonar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'credenciales' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.bancoJugadores
            .filter((b) => b.estado === 'ACTIVO')
            .map((item) => (
              <div key={item.jugador.id} className="rs-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="rs-folio">{item.jugador.folio}</span>
                  <span className="text-xs font-bold">{item.jugador.tipoSangre}</span>
                </div>
                <div className="font-bold text-lg">{item.jugador.nombreCompleto}</div>
                {item.jugador.sinCurpValidada && (
                  <div className="rounded bg-amber-100 text-amber-900 px-2 py-1 text-[11px] font-bold">
                    Sin CURP validada — revisión requerida
                  </div>
                )}
                <button
                  onClick={() =>
                    void downloadProtectedFile(
                      `/api/teams/players/${item.jugador.id}/credential.pdf`,
                      `credencial-${item.jugador.folio}.pdf`
                    )
                  }
                  className="rs-btn-primary w-full text-xs"
                >
                  <Download className="w-4 h-4" /> Descargar PDF CR80 Individual
                </button>
              </div>
            ))}
        </div>
      )}

      {tab === 'orgPagos' && (
        <div className="rs-card overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="bg-piano text-ivory-elevated text-xs uppercase">
              <tr>
                <th className="p-3 text-left">Cobro</th>
                <th className="p-3 text-left">Organización / Torneo</th>
                <th className="p-3 text-right">Total</th>
                <th className="p-3 text-right">Abonado</th>
                <th className="p-3 text-right">Pendiente</th>
                <th className="p-3 text-center">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-border">
              {data.cargosOrganizaciones.map((c) => (
                <tr key={c.id}>
                  <td className="p-3">
                    <span className="rs-folio mr-2">{c.folio}</span> {c.concepto}
                  </td>
                  <td className="p-3 text-xs">
                    {c.organizacion.nombre} · {c.torneo.folio}
                  </td>
                  <td className="p-3 text-right">${c.montoTotal.toFixed(2)}</td>
                  <td className="p-3 text-right">${c.totalAbonado.toFixed(2)}</td>
                  <td className="p-3 text-right font-bold">${c.saldoPendiente.toFixed(2)}</td>
                  <td className="p-3 text-center text-xs font-bold">{c.estado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
