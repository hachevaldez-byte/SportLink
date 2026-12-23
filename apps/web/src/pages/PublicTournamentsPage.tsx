import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Filter, Search, Trophy } from 'lucide-react';
import { SPORTS_CATALOG } from '@rostersport/shared';
import { apiRequest } from '../lib/api';

interface TournamentCard {
  id: string;
  folio: string;
  nombre: string;
  temporada: string;
  estado: string;
  dificultadScore: number | null;
  etiquetaEspacio: string;
  etiquetaOficial: string;
  organizacion: { folio: string; nombre: string; etiquetaTipo: string };
  deporte: { clave: string; nombre: string };
  modalidad: { clave: string; nombre: string };
  counts: { categorias: number; categoriasEquipo: number; partidos: number };
}

export function PublicTournamentsPage() {
  const [params, setParams] = useSearchParams();
  const [deporte, setDeporte] = useState(params.get('deporte') ?? '');
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [torneos, setTorneos] = useState<TournamentCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (deporte) qs.set('deporte', deporte);
    if (search) qs.set('search', search);
    apiRequest<{ torneos: TournamentCard[] }>(`/api/public/tournaments?${qs.toString()}`)
      .then((d) => setTorneos(d.torneos ?? []))
      .catch(() => setTorneos([]))
      .finally(() => setLoading(false));
  }, [deporte, search]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <span className="rs-folio">CONSULTA PÚBLICA</span>
          <h1 className="font-display text-4xl font-bold uppercase mt-2">
            Torneos y Temporadas Activas
          </h1>
          <p className="text-sm text-piano/70 mt-1">
            Resultados, roles de juego, ubicaciones, tablas, líderes e históricos sin exponer datos personales.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-piano/50 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Folio TOR-0001 o nombre..."
              className="rs-input pl-9 w-60"
            />
          </div>
          <div className="relative flex items-center">
            <Filter className="w-4 h-4 text-piano/50 absolute left-3 pointer-events-none" />
            <select
              value={deporte}
              onChange={(e) => {
                setDeporte(e.target.value);
                setParams(e.target.value ? { deporte: e.target.value } : {});
              }}
              className="rs-input pl-9 w-52"
            >
              <option value="">Todos los deportes</option>
              {SPORTS_CATALOG.map((s) => (
                <option key={s.clave} value={s.clave}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rs-card p-10 text-center text-sm text-piano/65">Cargando torneos...</div>
      ) : torneos.length === 0 ? (
        <div className="rs-card p-10 text-center">
          <Trophy className="w-10 h-10 mx-auto text-piano/40 mb-3" />
          <p className="font-semibold">No se encontraron torneos con los filtros seleccionados.</p>
          <Link to="/auth?rol=organizador&mode=register" className="rs-btn-primary mt-4">
            Crear mi organización y primer torneo
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {torneos.map((t) => (
            <Link
              key={t.id}
              to={`/torneos/${t.folio}`}
              className="rs-card p-6 hover:border-piano transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rs-folio">{t.folio}</span>
                  <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-piano text-ivory-elevated">
                    {t.estado}
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold uppercase mt-3 text-piano">
                  {t.nombre}
                </h2>
                <p className="text-xs text-piano/70 mt-1">
                  {t.organizacion.etiquetaTipo}: <strong>{t.organizacion.nombre}</strong> ({t.organizacion.folio})
                </p>
                <p className="text-xs text-piano/75 mt-1">
                  {t.deporte.nombre} · {t.modalidad.nombre} · Temp. {t.temporada}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-ivory-border flex items-center justify-between text-xs tabular-nums">
                <span>
                  <strong>{t.counts.categorias}</strong> cat ·{' '}
                  <strong>{t.counts.categoriasEquipo}</strong> eqp ·{' '}
                  <strong>{t.counts.partidos}</strong> jgos
                </span>
                {t.dificultadScore !== null && (
                  <span className="font-bold text-piano bg-mint/35 px-2 py-0.5 rounded">
                    Dificultad {t.dificultadScore.toFixed(0)}
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
