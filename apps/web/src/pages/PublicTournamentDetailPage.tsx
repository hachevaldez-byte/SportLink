import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Award, Calendar, MapPin, Table2, TrendingUp } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { VenueMap } from '../components/VenueMap';

interface TournamentDetailResponse {
  torneo: {
    id: string;
    folio: string;
    nombre: string;
    temporada: string;
    estado: string;
    etiquetaEspacio: string;
    etiquetaOficial: string;
    dificultadScore: number | null;
    ratingsPublicos: boolean;
    estadisticasConfig: Record<string, boolean>;
    organizacion: { id: string; folio: string; nombre: string; etiquetaTipo: string };
    deporte: { clave: string; nombre: string };
    modalidad: { clave: string; nombre: string };
    sedes: Array<{
      id: string;
      nombre: string;
      direccion: string;
      lat: number;
      lng: number;
      notasAcceso: string | null;
      espacios: Array<{ id: string; nombre: string; tipoEtiqueta: string | null }>;
    }>;
  };
  standingsByCategory: Array<{
    categoriaId: string;
    categoriaNombre: string;
    rama: string;
    nivelRating: number | null;
    competitividadIdx: number | null;
    tabla: Array<{
      categoriaEquipoId: string;
      nombre: string;
      folioEquipo: string;
      jj: number;
      jg: number;
      je: number;
      jp: number;
      af: number;
      ac: number;
      dif: number;
      puntos: number;
      eloRating: number;
      ratingEfectivo: number;
    }>;
  }>;
  partidos: Array<{
    id: string;
    folio: string;
    jornadaNumero: number;
    fechaHora: string | null;
    estado: string;
    esDobleJornada: boolean;
    marcadorLocal: number;
    marcadorVisitante: number;
    equipoLocal: { nombre: string; equipo: { folio: string; nombre: string } };
    equipoVisitante: { nombre: string; equipo: { folio: string; nombre: string } };
    sede: { nombre: string; direccion: string; lat: number; lng: number } | null;
    espacioJuego: { nombre: string } | null;
  }>;
  lideresTemporada: Array<{
    jugadorId: string;
    folio: string;
    nombreCompleto: string;
    equipoNombre: string;
    equipoFolio: string;
    partidos: number;
    stats: Record<string, number>;
  }>;
  ratingsJugadores: Array<{
    jugadorId: string;
    folio: string;
    nombreCompleto: string;
    partidosJugados: number;
    rating0a100: number;
    nivel: string;
    factorDificultad: number;
  }>;
}

export function PublicTournamentDetailPage() {
  const { folio } = useParams();
  const [data, setData] = useState<TournamentDetailResponse | null>(null);
  const [historicalLeaders, setHistoricalLeaders] = useState<
    Array<{ folio: string; nombreCompleto: string; partidos: number; temporadas: string[]; stats: Record<string, number> }>
  >([]);
  const [tab, setTab] = useState<'tablas' | 'rol' | 'sedes' | 'lideres' | 'ratings'>('tablas');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!folio) return;
    apiRequest<TournamentDetailResponse>(`/api/public/tournaments/${folio}`)
      .then((res) => {
        setData(res);
        return apiRequest<{
          lideresHistoricos: Array<{
            folio: string;
            nombreCompleto: string;
            partidos: number;
            temporadas: string[];
            stats: Record<string, number>;
          }>;
        }>(`/api/public/organizations/${res.torneo.organizacion.folio}/leaders`);
      })
      .then((h) => setHistoricalLeaders(h.lideresHistoricos ?? []))
      .catch((err) => setError((err as Error).message));
  }, [folio]);

  if (error) {
    return (
      <div className="max-w-4xl mx-auto p-10">
        <div className="rs-card p-8 text-center text-red-700 font-semibold">{error}</div>
      </div>
    );
  }
  if (!data) {
    return <div className="max-w-5xl mx-auto p-10 text-center">Cargando torneo...</div>;
  }

  const { torneo } = data;
  const enabledKeys = Object.entries(torneo.estadisticasConfig)
    .filter(([, on]) => on)
    .map(([k]) => k);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-piano text-ivory-elevated rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rs-folio">{torneo.folio}</span>
            <span className="text-xs font-bold uppercase text-mint">
              {torneo.organizacion.etiquetaTipo} · {torneo.organizacion.nombre} ({torneo.organizacion.folio})
            </span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase mt-2">
            {torneo.nombre} — {torneo.temporada}
          </h1>
          <p className="text-xs text-ivory/75 mt-1">
            {torneo.deporte.nombre} · {torneo.modalidad.nombre} · Espacio: {torneo.etiquetaEspacio} ·
            Oficial: {torneo.etiquetaOficial}
          </p>
        </div>
        {torneo.dificultadScore !== null && (
          <div className="rounded-xl bg-mint text-piano px-5 py-3 text-center shrink-0">
            <div className="text-[11px] font-bold uppercase">Dificultad Torneo</div>
            <div className="font-display text-3xl font-bold tabular-nums">
              {torneo.dificultadScore.toFixed(1)}
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-ivory-border pb-3">
        {[
          { id: 'tablas', label: 'Tablas de Posiciones', icon: Table2 },
          { id: 'rol', label: 'Rol y Resultados', icon: Calendar },
          { id: 'sedes', label: `Sedes (${torneo.etiquetaEspacio})`, icon: MapPin },
          { id: 'lideres', label: 'Líderes e Históricos', icon: Award },
          ...(torneo.ratingsPublicos ? [{ id: 'ratings', label: 'Ratings', icon: TrendingUp }] : []),
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold uppercase transition ${
                tab === item.id ? 'bg-mint text-piano' : 'bg-ivory-elevated border border-ivory-border text-piano/80'
              }`}
            >
              <Icon className="w-4 h-4" /> {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'tablas' && (
        <div className="space-y-6">
          {data.standingsByCategory.map((cat) => (
            <div key={cat.categoriaId} className="rs-card overflow-hidden">
              <div className="bg-piano text-ivory-elevated px-5 py-3 flex items-center justify-between">
                <h2 className="font-display text-xl uppercase">
                  {cat.categoriaNombre} ({cat.rama})
                </h2>
                {cat.nivelRating !== null && (
                  <span className="text-xs text-mint font-bold tabular-nums">
                    Nivel Cat: {cat.nivelRating.toFixed(0)} · Competitividad:{' '}
                    {Math.round((cat.competitividadIdx ?? 0) * 100)}%
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm tabular-nums">
                  <thead className="bg-ivory text-xs uppercase text-piano/75 border-b border-ivory-border">
                    <tr>
                      <th className="p-3 text-left">#</th>
                      <th className="p-3 text-left">Equipo</th>
                      <th className="p-3 text-center">JJ</th>
                      <th className="p-3 text-center">JG</th>
                      <th className="p-3 text-center">JE</th>
                      <th className="p-3 text-center">JP</th>
                      <th className="p-3 text-center">AF</th>
                      <th className="p-3 text-center">AC</th>
                      <th className="p-3 text-center">DIF</th>
                      <th className="p-3 text-center font-bold">PTS</th>
                      {torneo.ratingsPublicos && <th className="p-3 text-center">Rating Ef.</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ivory-border">
                    {cat.tabla.map((row, idx) => (
                      <tr key={row.categoriaEquipoId} className="hover:bg-ivory/60">
                        <td className="p-3 font-bold">{idx + 1}</td>
                        <td className="p-3 font-semibold">
                          <span className="rs-folio mr-2">{row.folioEquipo}</span>
                          {row.nombre}
                        </td>
                        <td className="p-3 text-center">{row.jj}</td>
                        <td className="p-3 text-center">{row.jg}</td>
                        <td className="p-3 text-center">{row.je}</td>
                        <td className="p-3 text-center">{row.jp}</td>
                        <td className="p-3 text-center">{row.af}</td>
                        <td className="p-3 text-center">{row.ac}</td>
                        <td className="p-3 text-center">{row.dif}</td>
                        <td className="p-3 text-center font-extrabold">{row.puntos}</td>
                        {torneo.ratingsPublicos && (
                          <td className="p-3 text-center font-bold">{row.ratingEfectivo.toFixed(0)}</td>
                        )}
                      </tr>
                    ))}
                    {cat.tabla.length === 0 && (
                      <tr>
                        <td colSpan={11} className="p-6 text-center text-xs text-piano/60">
                          Aún no hay equipos inscritos en esta categoría.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'rol' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.partidos.map((p) => (
            <div key={p.id} className="rs-card p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="rs-folio">{p.folio}</span>
                  <span className="font-bold">Jornada {p.jornadaNumero}</span>
                  {p.esDobleJornada && (
                    <span className="rounded bg-amber-100 text-amber-800 px-2 py-0.5 font-bold">
                      Doble Jornada
                    </span>
                  )}
                </div>
                <span className="rounded bg-piano text-ivory-elevated px-2 py-0.5 font-bold">
                  {p.estado}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <div className="flex-1">
                  <div className="text-[11px] font-bold text-piano/60">{p.equipoLocal.equipo.folio}</div>
                  <div className="font-bold">{p.equipoLocal.equipo.nombre}</div>
                </div>
                <div className="px-4 py-2 rounded-xl bg-piano text-mint font-display text-2xl font-bold tabular-nums">
                  {p.marcadorLocal} - {p.marcadorVisitante}
                </div>
                <div className="flex-1 text-right">
                  <div className="text-[11px] font-bold text-piano/60">{p.equipoVisitante.equipo.folio}</div>
                  <div className="font-bold">{p.equipoVisitante.equipo.nombre}</div>
                </div>
              </div>
              <div className="text-xs text-piano/70 flex flex-wrap justify-between gap-2 border-t border-ivory-border pt-2">
                <span>
                  {p.fechaHora ? new Date(p.fechaHora).toLocaleString('es-MX') : 'Horario por confirmar'}
                </span>
                <span>
                  {p.sede
                    ? `${p.sede.nombre}${p.espacioJuego ? ` · ${p.espacioJuego.nombre}` : ''}`
                    : 'Sede por confirmar'}
                </span>
              </div>
            </div>
          ))}
          {data.partidos.length === 0 && (
            <div className="rs-card p-8 text-center text-sm text-piano/65 md:col-span-2">
              Aún no hay rol de juegos publicado.
            </div>
          )}
        </div>
      )}

      {tab === 'sedes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {torneo.sedes.map((s) => (
            <div key={s.id} className="space-y-2">
              <VenueMap
                lat={s.lat}
                lng={s.lng}
                nombre={s.nombre}
                direccion={s.direccion}
                notasAcceso={s.notasAcceso}
              />
              <div className="flex flex-wrap gap-1.5">
                {s.espacios.map((e) => (
                  <span
                    key={e.id}
                    className="rounded-md bg-ivory-elevated border border-ivory-border px-2.5 py-1 text-xs font-semibold"
                  >
                    {e.tipoEtiqueta || torneo.etiquetaEspacio}: {e.nombre}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'lideres' && (
        <div className="space-y-6">
          <div className="rs-card overflow-hidden">
            <div className="bg-piano text-ivory-elevated px-5 py-3">
              <h2 className="font-display text-xl uppercase">Líderes de la Temporada</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead className="bg-ivory text-xs uppercase border-b border-ivory-border">
                  <tr>
                    <th className="p-3 text-left">Jugador</th>
                    <th className="p-3 text-left">Equipo</th>
                    <th className="p-3 text-center">PJ</th>
                    {enabledKeys.slice(0, 7).map((k) => (
                      <th key={k} className="p-3 text-center">
                        {k}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-border">
                  {data.lideresTemporada.map((l) => (
                    <tr key={l.jugadorId}>
                      <td className="p-3 font-semibold">
                        <span className="rs-folio mr-2">{l.folio}</span>
                        {l.nombreCompleto}
                      </td>
                      <td className="p-3 text-xs">{l.equipoNombre}</td>
                      <td className="p-3 text-center">{l.partidos}</td>
                      {enabledKeys.slice(0, 7).map((k) => (
                        <td key={k} className="p-3 text-center font-bold">
                          {l.stats[k] ?? 0}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {data.lideresTemporada.length === 0 && (
                    <tr>
                      <td colSpan={10} className="p-6 text-center text-xs text-piano/60">
                        Sin estadísticas registradas aún.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rs-card overflow-hidden">
            <div className="bg-piano text-ivory-elevated px-5 py-3">
              <h2 className="font-display text-xl uppercase">
                Histórico Acumulado — {torneo.organizacion.nombre} ({torneo.organizacion.folio})
              </h2>
            </div>
            <div className="p-4 space-y-2 text-sm">
              {historicalLeaders.slice(0, 15).map((h) => (
                <div
                  key={h.folio}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-ivory-border pb-2"
                >
                  <div>
                    <span className="rs-folio mr-2">{h.folio}</span>
                    <strong>{h.nombreCompleto}</strong>
                    <span className="text-xs text-piano/65 ml-2">
                      ({h.partidos} PJ · {h.temporadas.join(', ')})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                    {Object.entries(h.stats).map(([k, v]) => (
                      <span key={k} className="rounded bg-ivory px-2 py-0.5 font-bold">
                        {k}: {v}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              {historicalLeaders.length === 0 && (
                <p className="text-xs text-piano/60 text-center py-4">
                  Aún no hay histórico acumulado en esta organización.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'ratings' && torneo.ratingsPublicos && (
        <div className="rs-card overflow-hidden">
          <div className="bg-piano text-ivory-elevated px-5 py-3">
            <h2 className="font-display text-xl uppercase">Ratings de Jugadores (0–100)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-ivory text-xs uppercase border-b border-ivory-border">
                <tr>
                  <th className="p-3 text-left">Jugador</th>
                  <th className="p-3 text-center">PJ</th>
                  <th className="p-3 text-center">Rating</th>
                  <th className="p-3 text-center">Nivel</th>
                  <th className="p-3 text-center">Factor Dificultad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-border">
                {data.ratingsJugadores.map((r) => (
                  <tr key={r.jugadorId}>
                    <td className="p-3 font-semibold">
                      <span className="rs-folio mr-2">{r.folio}</span>
                      {r.nombreCompleto}
                    </td>
                    <td className="p-3 text-center">{r.partidosJugados}</td>
                    <td className="p-3 text-center font-extrabold">{r.rating0a100.toFixed(1)}</td>
                    <td className="p-3 text-center">
                      <span className="rounded bg-mint/40 px-2 py-0.5 text-xs font-bold text-piano">
                        {r.nivel}
                      </span>
                    </td>
                    <td className="p-3 text-center">{r.factorDificultad.toFixed(2)}x</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
