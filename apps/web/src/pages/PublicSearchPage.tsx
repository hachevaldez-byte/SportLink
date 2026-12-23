import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface SearchResults {
  organizaciones: Array<{ id: string; folio: string; nombre: string; etiquetaTipo: string }>;
  torneos: Array<{
    id: string;
    folio: string;
    nombre: string;
    temporada: string;
    organizacion: { folio: string; nombre: string };
    deporte: { nombre: string };
  }>;
  equipos: Array<{ id: string; folio: string; nombre: string; ciudad: string | null }>;
  jugadores: Array<{
    id: string;
    folio: string;
    nombreCompleto: string;
    equipos: Array<{
      equipoFolio: string;
      equipoNombre: string;
      categoriaNombre: string;
      torneoFolio: string | null;
      torneoNombre: string | null;
    }>;
  }>;
  partidos: Array<{
    id: string;
    folio: string;
    estado: string;
    marcadorLocal: number;
    marcadorVisitante: number;
    torneo: { folio: string; nombre: string };
    equipoLocal: { equipo: { nombre: string } };
    equipoVisitante: { equipo: { nombre: string } };
  }>;
}

export function PublicSearchPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [res, setRes] = useState<SearchResults | null>(null);

  useEffect(() => {
    const query = params.get('q') ?? '';
    setQ(query);
    if (!query.trim()) {
      setRes(null);
      return;
    }
    apiRequest<SearchResults>(`/api/public/search?q=${encodeURIComponent(query)}`)
      .then(setRes)
      .catch(() => setRes(null));
  }, [params]);

  return (
    <div className="max-w-5xl mx-auto px-4 py-10 space-y-6">
      <div>
        <span className="rs-folio">BUSCADOR GLOBAL</span>
        <h1 className="font-display text-3xl font-bold uppercase mt-2">
          Buscar por Folio o Nombre
        </h1>
        <p className="text-xs text-piano/70">
          Privacidad garantizada: solo se muestran datos deportivos públicos (sin CURP, teléfono, sangre ni documentos).
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setParams(q.trim() ? { q: q.trim() } : {});
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-piano/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="rs-input pl-10"
            placeholder="Ej. TOR-0001, JUG-000001, EQP-0001 o nombre..."
          />
        </div>
        <button type="submit" className="rs-btn-primary">
          Buscar
        </button>
      </form>

      {res && (
        <div className="space-y-6">
          {res.torneos.length > 0 && (
            <section className="rs-card p-5 space-y-2">
              <h2 className="font-display text-xl uppercase">Torneos</h2>
              {res.torneos.map((t) => (
                <Link
                  key={t.id}
                  to={`/torneos/${t.folio}`}
                  className="block p-3 rounded-lg hover:bg-ivory flex items-center justify-between"
                >
                  <div>
                    <span className="rs-folio mr-2">{t.folio}</span>
                    <strong>{t.nombre}</strong> ({t.temporada}) · {t.deporte.nombre}
                  </div>
                  <span className="text-xs text-piano/65">{t.organizacion.nombre}</span>
                </Link>
              ))}
            </section>
          )}

          {res.jugadores.length > 0 && (
            <section className="rs-card p-5 space-y-2">
              <h2 className="font-display text-xl uppercase">Jugadores</h2>
              {res.jugadores.map((j) => (
                <div key={j.id} className="p-3 rounded-lg bg-ivory/70">
                  <span className="rs-folio mr-2">{j.folio}</span>
                  <strong>{j.nombreCompleto}</strong>
                  <div className="text-xs text-piano/70 mt-1">
                    {j.equipos.length > 0
                      ? j.equipos
                          .map(
                            (e) =>
                              `${e.equipoFolio} ${e.equipoNombre} (${e.categoriaNombre}${e.torneoFolio ? ` · ${e.torneoFolio}` : ''})`
                          )
                          .join(' | ')
                      : 'Sin categoría activa pública'}
                  </div>
                </div>
              ))}
            </section>
          )}

          {res.equipos.length > 0 && (
            <section className="rs-card p-5 space-y-2">
              <h2 className="font-display text-xl uppercase">Equipos / Clubes</h2>
              {res.equipos.map((e) => (
                <div key={e.id} className="p-2 flex items-center justify-between">
                  <div>
                    <span className="rs-folio mr-2">{e.folio}</span>
                    <strong>{e.nombre}</strong>
                  </div>
                  <span className="text-xs text-piano/65">{e.ciudad ?? ''}</span>
                </div>
              ))}
            </section>
          )}

          {res.partidos.length > 0 && (
            <section className="rs-card p-5 space-y-2">
              <h2 className="font-display text-xl uppercase">Partidos</h2>
              {res.partidos.map((p) => (
                <Link
                  key={p.id}
                  to={`/torneos/${p.torneo.folio}`}
                  className="p-2 rounded hover:bg-ivory flex items-center justify-between text-sm tabular-nums"
                >
                  <div>
                    <span className="rs-folio mr-2">{p.folio}</span>
                    {p.equipoLocal.equipo.nombre} <strong>{p.marcadorLocal} - {p.marcadorVisitante}</strong>{' '}
                    {p.equipoVisitante.equipo.nombre}
                  </div>
                  <span className="text-xs font-bold">{p.estado}</span>
                </Link>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
