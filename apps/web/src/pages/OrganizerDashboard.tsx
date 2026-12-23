import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  DollarSign,
  FileCheck2,
  MapPin,
  Settings,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { ORG_TYPE_LABELS, getSportCatalogItem } from '@rostersport/shared';
import { apiRequest } from '../lib/api';
import { VenueMap } from '../components/VenueMap';

interface OrgDashboardData {
  organizacion: {
    id: string;
    folio: string;
    nombre: string;
    etiquetaTipo: string;
    estadoSuscripcion: string;
    fechaVencimiento: string;
    ratingsPublicos: boolean;
    bloquearEquiposConAdeudo: boolean;
  };
  canWrite: boolean;
  mercadopagoEnabled: boolean;
  sedes: Array<{
    id: string;
    nombre: string;
    direccion: string;
    lat: number;
    lng: number;
    notasAcceso: string | null;
    espacios: Array<{ id: string; nombre: string; tipoEtiqueta: string | null }>;
  }>;
  torneos: Array<{
    id: string;
    folio: string;
    nombre: string;
    temporada: string;
    estado: string;
    tarifaArbitrajeDefault: number;
    estadisticasConfigJson: Record<string, boolean>;
    deporte: { id: string; clave: string; nombre: string };
    modalidad: { id: string; clave: string; nombre: string };
    categorias: Array<{ id: string; nombre: string; rama: string; reglaEdadTipo: string }>;
    categoriasEquipo: Array<{
      id: string;
      nombre: string;
      categoriaTorneoId: string | null;
      bloqueadoPorOrganizacion: boolean;
      equipo: { id: string; folio: string; nombre: string };
    }>;
    partidos: Array<{
      id: string;
      folio: string;
      categoriaTorneoId: string;
      jornadaNumero: number;
      fechaHora: string | null;
      estado: string;
      publicado: boolean;
      esDobleJornada: boolean;
      marcadorLocal: number;
      marcadorVisitante: number;
      equipoLocal: { id: string; nombre: string; equipo: { folio: string; nombre: string } };
      equipoVisitante: { id: string; nombre: string; equipo: { folio: string; nombre: string } };
      sede: { nombre: string } | null;
      espacioJuego: { nombre: string } | null;
    }>;
    revisionesDocumentales: Array<{
      id: string;
      jugadorId: string;
      estado: string;
      motivoRechazo: string | null;
      jugador: {
        id: string;
        folio: string;
        nombreCompleto: string;
        sinCurpValidada: boolean;
        alertaDuplicadoExt: boolean;
        relaciones: Array<{ equipo: { folio: string; nombre: string }; fechaAlta: string; fechaBaja: string | null }>;
      };
    }>;
  }>;
  arbitros: Array<{
    id: string;
    usuario: { id: string; email: string; nombre: string };
    torneo: { id: string; folio: string; nombre: string };
  }>;
  cargos: Array<{
    id: string;
    folio: string;
    tipo: string;
    concepto: string;
    montoTotal: number;
    totalAbonado: number;
    saldoPendiente: number;
    estado: string;
    torneo: { folio: string; nombre: string };
    categoriaEquipo: { id: string; nombre: string; bloqueadoPorOrganizacion: boolean; equipo: { folio: string; nombre: string } };
    abonos: Array<{ id: string; monto: number; metodo: string; fecha: string; referencia: string | null }>;
  }>;
  alertas: Array<{ tipo: string; jugadorFolio: string; jugadorNombre: string; torneoFolio: string; detalle: string }>;
}

interface SportOption {
  id: string;
  clave: string;
  nombre: string;
  modalidades: Array<{ id: string; clave: string; nombre: string }>;
}

export function OrganizerDashboard() {
  const [data, setData] = useState<OrgDashboardData | null>(null);
  const [sports, setSports] = useState<SportOption[]>([]);
  const [tab, setTab] = useState<'torneos' | 'rol' | 'sedes' | 'revision' | 'cobros' | 'config'>('torneos');
  const [msg, setMsg] = useState<string | null>(null);

  // Forms
  const [newTorneo, setNewTorneo] = useState({
    deporteId: '',
    modalidadId: '',
    nombre: '',
    temporada: '2026',
    tarifaArbitrajeDefault: 350,
  });
  const [newCat, setNewCat] = useState({
    torneoId: '',
    nombre: '',
    rama: 'varonil',
    reglaEdadTipo: 'libre',
    anoMin: '',
    anoMax: '',
  });
  const [newVenue, setNewVenue] = useState({
    nombre: '',
    direccion: '',
    lat: 25.686614,
    lng: -100.316113,
    notasAcceso: '',
    espaciosTexto: 'Campo 1, Campo 2',
  });
  const [newOfficial, setNewOfficial] = useState({ torneoId: '', nombre: '', email: '', password: '' });

  // Weekly fixture generator state
  const [fixtureTorneoId, setFixtureTorneoId] = useState('');
  const [fixtureCatId, setFixtureCatId] = useState('');
  const [availableTeamIds, setAvailableTeamIds] = useState<string[]>([]);
  const [dobleJornada, setDobleJornada] = useState(false);
  const [jornadaNum, setJornadaNum] = useState(1);
  const [suggestions, setSuggestions] = useState<
    Array<{ source: string; equipoLocalCatId: string; equipoVisitanteCatId: string; esDobleJornada: boolean }>
  >([]);

  const load = async () => {
    const [orgRes, cfgRes] = await Promise.all([
      apiRequest<OrgDashboardData>('/api/organizations/my'),
      apiRequest<{ sports: SportOption[] }>('/api/public/config'),
    ]);
    setData(orgRes);
    setSports(cfgRes.sports ?? []);
    if (!newTorneo.deporteId && cfgRes.sports[0]) {
      setNewTorneo((t) => ({
        ...t,
        deporteId: cfgRes.sports[0].id,
        modalidadId: cfgRes.sports[0].modalidades[0]?.id ?? '',
      }));
    }
    if (!fixtureTorneoId && orgRes.torneos[0]) {
      setFixtureTorneoId(orgRes.torneos[0].id);
      setNewCat((c) => ({ ...c, torneoId: orgRes.torneos[0].id }));
      setNewOfficial((o) => ({ ...o, torneoId: orgRes.torneos[0].id }));
      if (orgRes.torneos[0].categorias[0]) {
        setFixtureCatId(orgRes.torneos[0].categorias[0].id);
      }
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (!data) return <div className="max-w-7xl mx-auto p-8">Cargando panel de organización...</div>;

  const selectedSport = sports.find((s) => s.id === newTorneo.deporteId);
  const activeFixtureTorneo = data.torneos.find((t) => t.id === fixtureTorneoId);
  const teamsInFixtureCat =
    activeFixtureTorneo?.categoriasEquipo.filter((ce) => ce.categoriaTorneoId === fixtureCatId) ?? [];

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/organizations/tournaments', {
        method: 'POST',
        body: JSON.stringify(newTorneo),
      });
      setNewTorneo({ ...newTorneo, nombre: '' });
      setMsg('Torneo creado correctamente.');
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/api/organizations/tournaments/${newCat.torneoId}/categories`, {
        method: 'POST',
        body: JSON.stringify({
          nombre: newCat.nombre,
          rama: newCat.rama,
          reglaEdadTipo: newCat.reglaEdadTipo,
          anoMin: newCat.anoMin ? Number(newCat.anoMin) : null,
          anoMax: newCat.anoMax ? Number(newCat.anoMax) : null,
        }),
      });
      setNewCat({ ...newCat, nombre: '' });
      setMsg('Categoría creada.');
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const handleToggleStat = async (torneoId: string, current: Record<string, boolean>, statKey: string) => {
    const next = { ...current, [statKey]: !current[statKey] };
    await apiRequest(`/api/organizations/tournaments/${torneoId}`, {
      method: 'PATCH',
      body: JSON.stringify({ estadisticasConfig: next }),
    });
    await load();
  };

  const handleSuggestFixture = async () => {
    if (!fixtureTorneoId || !fixtureCatId) return;
    const ids = availableTeamIds.length > 0 ? availableTeamIds : teamsInFixtureCat.map((t) => t.id);
    const res = await apiRequest<{
      suggestedMatches: Array<{
        source: string;
        equipoLocalCatId: string;
        equipoVisitanteCatId: string;
        esDobleJornada: boolean;
      }>;
    }>(`/api/organizations/tournaments/${fixtureTorneoId}/fixture/suggest`, {
      method: 'POST',
      body: JSON.stringify({
        categoriaTorneoId: fixtureCatId,
        availableTeamCatIds: ids,
        dobleJornada,
      }),
    });
    setSuggestions(res.suggestedMatches ?? []);
    setMsg(`Se sugirieron ${res.suggestedMatches?.length ?? 0} partidos (priorizando atrasados).`);
  };

  const handleSaveAndPublishSuggestions = async () => {
    if (!fixtureTorneoId || !fixtureCatId || suggestions.length === 0) return;
    const createdIds: string[] = [];
    for (const s of suggestions) {
      const created = await apiRequest<{ partido: { id: string } }>(
        `/api/organizations/tournaments/${fixtureTorneoId}/matches`,
        {
          method: 'POST',
          body: JSON.stringify({
            categoriaTorneoId: fixtureCatId,
            jornadaNumero: jornadaNum,
            equipoLocalCatId: s.equipoLocalCatId,
            equipoVisitanteCatId: s.equipoVisitanteCatId,
            sedeId: data.sedes[0]?.id ?? null,
            espacioJuegoId: data.sedes[0]?.espacios[0]?.id ?? null,
            fechaHora: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
            esDobleJornada: s.esDobleJornada,
          }),
        }
      );
      createdIds.push(created.partido.id);
    }
    const pub = await apiRequest<{ cargosArbitrajeCreados: string[] }>(
      `/api/organizations/tournaments/${fixtureTorneoId}/fixture/publish`,
      {
        method: 'POST',
        body: JSON.stringify({ matchIds: createdIds }),
      }
    );
    setSuggestions([]);
    setMsg(
      `Rol publicado (${createdIds.length} partidos). Cargos de arbitraje generados automáticamente: ${pub.cargosArbitrajeCreados.length}.`
    );
    await load();
  };

  const handleCorrectMatch = async (partidoId: string) => {
    const ml = window.prompt('Nuevo marcador LOCAL:', '2');
    const mv = window.prompt('Nuevo marcador VISITANTE:', '1');
    const motivo = window.prompt('Motivo obligatorio de corrección auditada:', 'Corrección de cédula oficial');
    if (ml === null || mv === null || !motivo) return;
    await apiRequest(`/api/organizations/matches/${partidoId}/correct`, {
      method: 'PATCH',
      body: JSON.stringify({
        marcadorLocal: Number(ml),
        marcadorVisitante: Number(mv),
        motivo,
      }),
    });
    setMsg('Acta corregida con auditoría completa y ratings recalculados.');
    await load();
  };

  const handleRegisterOrgAbono = async (chargeId: string, saldoPendiente: number) => {
    const raw = window.prompt(`Monto del abono (saldo pendiente $${saldoPendiente.toFixed(2)}):`, String(saldoPendiente));
    if (!raw) return;
    await apiRequest(`/api/organizations/charges/${chargeId}/abonos`, {
      method: 'POST',
      body: JSON.stringify({ monto: Number(raw), metodo: 'EFECTIVO' }),
    });
    setMsg('Abono registrado.');
    await load();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="bg-piano text-ivory-elevated rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rs-folio">{data.organizacion.folio}</span>
            <span className="text-xs font-bold uppercase text-mint">
              {data.organizacion.etiquetaTipo} · Suscripción: {data.organizacion.estadoSuscripcion}
            </span>
          </div>
          <h1 className="font-display text-3xl font-bold uppercase mt-1">{data.organizacion.nombre}</h1>
          <p className="text-xs text-ivory/70">
            Vencimiento: {data.organizacion.fechaVencimiento.slice(0, 10)} · Ratings públicos:{' '}
            {data.organizacion.ratingsPublicos ? 'Sí' : 'Solo interno'}
          </p>
        </div>

        {!data.canWrite && (
          <div className="rounded-lg bg-red-600/25 border border-red-400 px-4 py-2 text-xs text-red-100 font-bold">
            MODO SOLO LECTURA — Renueva tu suscripción para crear torneos o publicar roles.
          </div>
        )}
      </div>

      {msg && (
        <div className="rounded-lg bg-mint/30 border border-mint px-4 py-3 text-xs font-bold text-piano">
          {msg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'torneos', label: 'Torneos y Estadísticas', icon: Trophy },
          { id: 'rol', label: 'Rol Semanal y Actas', icon: CalendarRange },
          { id: 'sedes', label: 'Sedes y Mapas', icon: MapPin },
          { id: 'revision', label: `Revisión y Alertas (${data.alertas.length})`, icon: FileCheck2 },
          { id: 'cobros', label: 'Cobros a Equipos', icon: DollarSign },
          { id: 'config', label: 'Oficiales y Ajustes', icon: Settings },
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

      {tab === 'torneos' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleCreateTournament} className="rs-card p-6 space-y-3">
              <h2 className="font-display text-2xl uppercase">Nuevo Torneo / Temporada</h2>
              <div className="grid grid-cols-2 gap-3">
                <select
                  className="rs-input"
                  value={newTorneo.deporteId}
                  onChange={(e) => {
                    const sp = sports.find((s) => s.id === e.target.value);
                    setNewTorneo({
                      ...newTorneo,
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
                  value={newTorneo.modalidadId}
                  onChange={(e) => setNewTorneo({ ...newTorneo, modalidadId: e.target.value })}
                >
                  {selectedSport?.modalidades.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <input
                required
                className="rs-input"
                placeholder="Nombre del torneo (Ej. Copa Primavera)"
                value={newTorneo.nombre}
                onChange={(e) => setNewTorneo({ ...newTorneo, nombre: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  className="rs-input"
                  placeholder="Temporada (Ej. Apertura 2026)"
                  value={newTorneo.temporada}
                  onChange={(e) => setNewTorneo({ ...newTorneo, temporada: e.target.value })}
                />
                <input
                  type="number"
                  className="rs-input tabular-nums"
                  placeholder="Tarifa arbitraje ($ MXN)"
                  value={newTorneo.tarifaArbitrajeDefault}
                  onChange={(e) =>
                    setNewTorneo({ ...newTorneo, tarifaArbitrajeDefault: Number(e.target.value) })
                  }
                />
              </div>
              <button disabled={!data.canWrite} className="rs-btn-primary text-xs">
                Crear Torneo
              </button>
            </form>

            <form onSubmit={handleCreateCategory} className="rs-card p-6 space-y-3">
              <h2 className="font-display text-2xl uppercase">Agregar Categoría a Torneo</h2>
              <select
                className="rs-input"
                value={newCat.torneoId}
                onChange={(e) => setNewCat({ ...newCat, torneoId: e.target.value })}
              >
                {data.torneos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.folio} — {t.nombre}
                  </option>
                ))}
              </select>
              <input
                required
                className="rs-input"
                placeholder="Nombre categoría (Ej. Sub-15, Libre Varonil)"
                value={newCat.nombre}
                onChange={(e) => setNewCat({ ...newCat, nombre: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  className="rs-input"
                  value={newCat.rama}
                  onChange={(e) => setNewCat({ ...newCat, rama: e.target.value })}
                >
                  <option value="varonil">Varonil</option>
                  <option value="femenil">Femenil</option>
                  <option value="mixto">Mixto</option>
                </select>
                <select
                  className="rs-input"
                  value={newCat.reglaEdadTipo}
                  onChange={(e) => setNewCat({ ...newCat, reglaEdadTipo: e.target.value })}
                >
                  <option value="libre">Edad Libre</option>
                  <option value="rango_anos">Rango de Años</option>
                  <option value="rango_fechas">Rango de Fechas</option>
                </select>
              </div>
              {newCat.reglaEdadTipo === 'rango_anos' && (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    className="rs-input"
                    placeholder="Año mín (ej. 2012)"
                    value={newCat.anoMin}
                    onChange={(e) => setNewCat({ ...newCat, anoMin: e.target.value })}
                  />
                  <input
                    type="number"
                    className="rs-input"
                    placeholder="Año máx (ej. 2014)"
                    value={newCat.anoMax}
                    onChange={(e) => setNewCat({ ...newCat, anoMax: e.target.value })}
                  />
                </div>
              )}
              <button disabled={!data.canWrite || data.torneos.length === 0} className="rs-btn-dark text-xs">
                Crear Categoría
              </button>
            </form>
          </div>

          {data.torneos.map((t) => {
            const sportCatalog = getSportCatalogItem(t.deporte.clave);
            return (
              <div key={t.id} className="rs-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="rs-folio mr-2">{t.folio}</span>
                    <strong className="text-lg">{t.nombre}</strong> ({t.temporada}) ·{' '}
                    <span className="text-xs text-piano/70">
                      {t.deporte.nombre} — {t.modalidad.nombre}
                    </span>
                  </div>
                  <span className="text-xs font-bold tabular-nums">
                    Arbitraje base: ${t.tarifaArbitrajeDefault} MXN
                  </span>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase text-piano/70 mb-2">
                    Switches de Estadísticas Activas (adaptan captura móvil y líderes públicos):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(sportCatalog?.estadisticasDisponibles ?? []).map((st) => {
                      const on = Boolean(t.estadisticasConfigJson?.[st.key]);
                      return (
                        <button
                          key={st.key}
                          onClick={() => void handleToggleStat(t.id, t.estadisticasConfigJson ?? {}, st.key)}
                          className={`rounded-full px-3 py-1 text-xs font-bold border transition ${
                            on
                              ? 'bg-mint border-piano text-piano'
                              : 'bg-ivory border-ivory-border text-piano/55'
                          }`}
                        >
                          {on ? '✓ ' : '+ '}
                          {st.shortLabel} ({st.group})
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'rol' && (
        <div className="space-y-6">
          <div className="rs-card p-6 space-y-4">
            <h2 className="font-display text-2xl uppercase">
              Generador Inteligente de Rol Semanal
            </h2>
            <p className="text-xs text-piano/75">
              Marca con checkboxes los equipos disponibles esta semana. El algoritmo prioriza partidos
              atrasados (PENDIENTE/REPROGRAMADO) antes de proponer cruces nuevos y soporta doble jornada.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                className="rs-input"
                value={fixtureTorneoId}
                onChange={(e) => {
                  setFixtureTorneoId(e.target.value);
                  const found = data.torneos.find((x) => x.id === e.target.value);
                  setFixtureCatId(found?.categorias[0]?.id ?? '');
                }}
              >
                {data.torneos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.folio} — {t.nombre}
                  </option>
                ))}
              </select>
              <select
                className="rs-input"
                value={fixtureCatId}
                onChange={(e) => setFixtureCatId(e.target.value)}
              >
                {activeFixtureTorneo?.categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} ({c.rama})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                className="rs-input tabular-nums"
                value={jornadaNum}
                onChange={(e) => setJornadaNum(Number(e.target.value))}
                placeholder="Número de jornada"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase text-piano/75">Equipos disponibles esta semana:</div>
              <div className="flex flex-wrap gap-2">
                {teamsInFixtureCat.map((te) => {
                  const checked = availableTeamIds.length === 0 || availableTeamIds.includes(te.id);
                  return (
                    <label
                      key={te.id}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        checked ? 'bg-mint/30 border-piano' : 'bg-ivory border-ivory-border'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const base =
                            availableTeamIds.length === 0
                              ? teamsInFixtureCat.map((x) => x.id)
                              : availableTeamIds;
                          setAvailableTeamIds(
                            base.includes(te.id) ? base.filter((id) => id !== te.id) : [...base, te.id]
                          );
                        }}
                      />
                      {te.equipo.folio} {te.equipo.nombre}
                      {te.bloqueadoPorOrganizacion && (
                        <span className="text-red-700 font-bold">(BLOQUEADO)</span>
                      )}
                    </label>
                  );
                })}
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold pt-2">
                <input
                  type="checkbox"
                  checked={dobleJornada}
                  onChange={(e) => setDobleJornada(e.target.checked)}
                />
                Habilitar Doble Jornada (un equipo puede enfrentar a 2 rivales distintos esta jornada)
              </label>
            </div>

            <div className="flex flex-wrap gap-3">
              <button onClick={() => void handleSuggestFixture()} className="rs-btn-dark text-xs">
                Sugerir Rol Semanal
              </button>
              {suggestions.length > 0 && (
                <button
                  onClick={() => void handleSaveAndPublishSuggestions()}
                  className="rs-btn-primary text-xs"
                >
                  Guardar, Publicar Rol y Generar Arbitrajes ({suggestions.length})
                </button>
              )}
            </div>

            {suggestions.length > 0 && (
              <div className="rounded-xl bg-ivory p-4 space-y-2 text-xs">
                {suggestions.map((s, idx) => {
                  const loc = teamsInFixtureCat.find((t) => t.id === s.equipoLocalCatId);
                  const vis = teamsInFixtureCat.find((t) => t.id === s.equipoVisitanteCatId);
                  return (
                    <div key={idx} className="flex items-center justify-between border-b border-ivory-border pb-1.5">
                      <span>
                        <strong>{loc?.equipo.nombre}</strong> vs <strong>{vis?.equipo.nombre}</strong>
                      </span>
                      <span className="rounded bg-mint px-2 py-0.5 font-bold text-piano">
                        {s.source} {s.esDobleJornada ? '· Doble Jornada' : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Match list with audited correction button */}
          <div className="rs-card p-6 space-y-3">
            <h2 className="font-display text-2xl uppercase">Partidos y Corrección Auditada de Actas</h2>
            {(activeFixtureTorneo?.partidos ?? []).map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-ivory-border pb-3 text-sm"
              >
                <div>
                  <span className="rs-folio mr-2">{p.folio}</span>
                  <strong>{p.equipoLocal.equipo.nombre}</strong>{' '}
                  <span className="font-extrabold tabular-nums">
                    {p.marcadorLocal} - {p.marcadorVisitante}
                  </span>{' '}
                  <strong>{p.equipoVisitante.equipo.nombre}</strong>
                  <span className="text-xs text-piano/65 ml-2">
                    J{p.jornadaNumero} · {p.estado} {p.publicado ? '· Publicado' : '· Borrador'}
                  </span>
                </div>
                <button
                  onClick={() => void handleCorrectMatch(p.id)}
                  className="rs-btn-outline text-xs py-1.5"
                >
                  Corregir Acta (Auditado)
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'sedes' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const espacios = newVenue.espaciosTexto
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
                .map((nombre) => ({ nombre }));
              await apiRequest('/api/organizations/venues', {
                method: 'POST',
                body: JSON.stringify({
                  nombre: newVenue.nombre,
                  direccion: newVenue.direccion,
                  lat: newVenue.lat,
                  lng: newVenue.lng,
                  notasAcceso: newVenue.notasAcceso,
                  espacios,
                }),
              });
              setNewVenue({ ...newVenue, nombre: '', direccion: '', notasAcceso: '' });
              setMsg('Sede y espacios creados correctamente.');
              await load();
            }}
            className="rs-card p-6 space-y-3"
          >
            <h2 className="font-display text-2xl uppercase">Nueva Sede (OpenStreetMap Gratis)</h2>
            <p className="text-xs text-piano/70">
              Haz clic en el mapa para fijar las coordenadas exactas de acceso.
            </p>
            <input
              required
              className="rs-input"
              placeholder="Nombre sede (Ej. Unidad Deportiva Norte)"
              value={newVenue.nombre}
              onChange={(e) => setNewVenue({ ...newVenue, nombre: e.target.value })}
            />
            <input
              required
              className="rs-input"
              placeholder="Dirección completa"
              value={newVenue.direccion}
              onChange={(e) => setNewVenue({ ...newVenue, direccion: e.target.value })}
            />
            <input
              required
              className="rs-input"
              placeholder="Espacios separados por coma (Ej. Diamante Norte, Campo 1, Cancha Central)"
              value={newVenue.espaciosTexto}
              onChange={(e) => setNewVenue({ ...newVenue, espaciosTexto: e.target.value })}
            />
            <input
              className="rs-input"
              placeholder="Notas de estacionamiento / acceso"
              value={newVenue.notasAcceso}
              onChange={(e) => setNewVenue({ ...newVenue, notasAcceso: e.target.value })}
            />
            <VenueMap
              lat={newVenue.lat}
              lng={newVenue.lng}
              nombre={newVenue.nombre || 'Ubicación seleccionada'}
              height="200px"
              onSelectCoords={(lat, lng) => setNewVenue((v) => ({ ...v, lat, lng }))}
            />
            <button disabled={!data.canWrite} className="rs-btn-primary text-xs">
              Guardar Sede
            </button>
          </form>

          <div className="space-y-4">
            {data.sedes.map((s) => (
              <VenueMap
                key={s.id}
                lat={s.lat}
                lng={s.lng}
                nombre={s.nombre}
                direccion={s.direccion}
                notasAcceso={s.notasAcceso}
              />
            ))}
          </div>
        </div>
      )}

      {tab === 'revision' && (
        <div className="space-y-6">
          {data.alertas.length > 0 && (
            <div className="rs-card p-5 space-y-2 border-l-4 border-l-amber-600">
              <h2 className="font-display text-xl uppercase flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-700" /> Alertas Multi-Equipo y Sin CURP
              </h2>
              {data.alertas.map((a, idx) => (
                <div key={idx} className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <span className="rs-folio mr-2">{a.jugadorFolio}</span>
                  <strong>{a.jugadorNombre}</strong> ({a.torneoFolio}) — {a.detalle}
                </div>
              ))}
            </div>
          )}

          {data.torneos.map((t) => (
            <div key={t.id} className="rs-card p-5 space-y-3">
              <h3 className="font-display text-xl uppercase">
                Revisión Documental — {t.folio} {t.nombre}
              </h3>
              {t.revisionesDocumentales.map((rev) => (
                <div
                  key={rev.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-ivory-border pb-2 text-xs"
                >
                  <div>
                    <span className="rs-folio mr-2">{rev.jugador.folio}</span>
                    <strong>{rev.jugador.nombreCompleto}</strong>
                    {rev.jugador.sinCurpValidada && (
                      <span className="ml-2 rounded bg-amber-100 text-amber-800 px-2 py-0.5 font-bold">
                        Sin CURP validada
                      </span>
                    )}
                    <div className="text-piano/65 mt-0.5">
                      Historial clubes:{' '}
                      {rev.jugador.relaciones
                        .map((r) => `${r.equipo.nombre}${r.fechaBaja ? ' (Baja)' : ' (Activo)'}`)
                        .join(' → ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{rev.estado}</span>
                    <button
                      onClick={async () => {
                        await apiRequest(
                          `/api/organizations/tournaments/${t.id}/documents/${rev.jugadorId}/review`,
                          { method: 'POST', body: JSON.stringify({ estado: 'APROBADO' }) }
                        );
                        setMsg('Documentación aprobada.');
                        await load();
                      }}
                      className="rounded bg-mint px-2.5 py-1 font-bold text-piano"
                    >
                      Aprobar
                    </button>
                    <button
                      onClick={async () => {
                        const motivoRechazo = window.prompt('Motivo del rechazo documental:', 'Documento ilegible');
                        if (!motivoRechazo) return;
                        await apiRequest(
                          `/api/organizations/tournaments/${t.id}/documents/${rev.jugadorId}/review`,
                          { method: 'POST', body: JSON.stringify({ estado: 'RECHAZADO', motivoRechazo }) }
                        );
                        setMsg('Documentación rechazada.');
                        await load();
                      }}
                      className="rounded bg-red-100 text-red-800 px-2.5 py-1 font-bold"
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {tab === 'cobros' && (
        <div className="rs-card overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="bg-piano text-ivory-elevated text-xs uppercase">
              <tr>
                <th className="p-3 text-left">Cobro</th>
                <th className="p-3 text-left">Equipo</th>
                <th className="p-3 text-right">Total</th>
                <th className="p-3 text-right">Abonado</th>
                <th className="p-3 text-right">Pendiente</th>
                <th className="p-3 text-center">Estado</th>
                <th className="p-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-border">
              {data.cargos.map((c) => (
                <tr key={c.id}>
                  <td className="p-3">
                    <span className="rs-folio mr-2">{c.folio}</span>
                    <span className="text-xs font-semibold">{c.concepto}</span>
                  </td>
                  <td className="p-3 text-xs">
                    {c.categoriaEquipo.equipo.folio} {c.categoriaEquipo.equipo.nombre}
                  </td>
                  <td className="p-3 text-right">${c.montoTotal.toFixed(2)}</td>
                  <td className="p-3 text-right">${c.totalAbonado.toFixed(2)}</td>
                  <td className="p-3 text-right font-bold">${c.saldoPendiente.toFixed(2)}</td>
                  <td className="p-3 text-center text-xs font-bold">{c.estado}</td>
                  <td className="p-3 text-right space-x-2">
                    {c.saldoPendiente > 0 && (
                      <button
                        onClick={() => void handleRegisterOrgAbono(c.id, c.saldoPendiente)}
                        className="rounded bg-mint px-2.5 py-1 text-xs font-bold text-piano"
                      >
                        + Abono
                      </button>
                    )}
                    <button
                      onClick={async () => {
                        await apiRequest(
                          `/api/organizations/team-categories/${c.categoriaEquipo.id}/debt-block`,
                          {
                            method: 'PATCH',
                            body: JSON.stringify({
                              bloqueado: !c.categoriaEquipo.bloqueadoPorOrganizacion,
                            }),
                          }
                        );
                        setMsg('Estado de bloqueo por adeudo actualizado.');
                        await load();
                      }}
                      className="rounded bg-piano text-ivory-elevated px-2.5 py-1 text-xs"
                    >
                      {c.categoriaEquipo.bloqueadoPorOrganizacion ? 'Desbloquear Eq.' : 'Bloquear Eq.'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rs-card p-6 space-y-4">
            <h2 className="font-display text-2xl uppercase">Ajustes de Organización</h2>
            <div>
              <label className="text-xs font-bold uppercase">Etiqueta pública</label>
              <select
                className="rs-input mt-1"
                value={data.organizacion.etiquetaTipo}
                onChange={async (e) => {
                  await apiRequest('/api/organizations/my', {
                    method: 'PATCH',
                    body: JSON.stringify({ etiquetaTipo: e.target.value }),
                  });
                  await load();
                }}
              >
                {ORG_TYPE_LABELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={data.organizacion.ratingsPublicos}
                onChange={async (e) => {
                  await apiRequest('/api/organizations/my', {
                    method: 'PATCH',
                    body: JSON.stringify({ ratingsPublicos: e.target.checked }),
                  });
                  await load();
                }}
              />
              Mostrar Ratings de equipos/jugadores públicamente
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={data.organizacion.bloquearEquiposConAdeudo}
                onChange={async (e) => {
                  await apiRequest('/api/organizations/my', {
                    method: 'PATCH',
                    body: JSON.stringify({ bloquearEquiposConAdeudo: e.target.checked }),
                  });
                  await load();
                }}
              />
              Excluir automáticamente del rol a equipos bloqueados por adeudo
            </label>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest(`/api/organizations/tournaments/${newOfficial.torneoId}/officials`, {
                method: 'POST',
                body: JSON.stringify(newOfficial),
              });
              setNewOfficial({ ...newOfficial, nombre: '', email: '', password: '' });
              setMsg('Oficial / Árbitro vinculado al torneo.');
              await load();
            }}
            className="rs-card p-6 space-y-3"
          >
            <h2 className="font-display text-2xl uppercase flex items-center gap-2">
              <UserCheck className="w-5 h-5" /> Alta de Oficial / Árbitro
            </h2>
            <select
              className="rs-input"
              value={newOfficial.torneoId}
              onChange={(e) => setNewOfficial({ ...newOfficial, torneoId: e.target.value })}
            >
              {data.torneos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.folio} — {t.nombre}
                </option>
              ))}
            </select>
            <input
              required
              className="rs-input"
              placeholder="Nombre completo del oficial"
              value={newOfficial.nombre}
              onChange={(e) => setNewOfficial({ ...newOfficial, nombre: e.target.value })}
            />
            <input
              required
              type="email"
              className="rs-input"
              placeholder="Correo de acceso (app móvil)"
              value={newOfficial.email}
              onChange={(e) => setNewOfficial({ ...newOfficial, email: e.target.value })}
            />
            <input
              required
              type="password"
              minLength={8}
              className="rs-input"
              placeholder="Contraseña inicial (mín. 8 caracteres)"
              value={newOfficial.password}
              onChange={(e) => setNewOfficial({ ...newOfficial, password: e.target.value })}
            />
            <button disabled={!data.canWrite} className="rs-btn-primary text-xs">
              Vincular Oficial al Torneo
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
