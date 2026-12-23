import { useEffect, useState } from 'react';
import { ClipboardCheck, QrCode } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface OfficialMatch {
  id: string;
  folio: string;
  jornadaNumero: number;
  estado: string;
  marcadorLocal: number;
  marcadorVisitante: number;
  torneo: {
    id: string;
    folio: string;
    nombre: string;
    estadisticasConfigJson: Record<string, boolean>;
  };
  equipoLocal: { id: string; equipo: { nombre: string; folio: string } };
  equipoVisitante: { id: string; equipo: { nombre: string; folio: string } };
}

export function OfficialDashboard() {
  const [matches, setMatches] = useState<OfficialMatch[]>([]);
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState<Record<string, unknown> | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await apiRequest<{ partidos: OfficialMatch[] }>('/api/officials/sync-bundle');
    setMatches(res.partidos ?? []);
  };

  useEffect(() => {
    void load();
  }, []);

  const verifyQr = async () => {
    if (!qrInput.trim()) return;
    try {
      const res = await apiRequest<Record<string, unknown>>('/api/officials/verify-qr', {
        method: 'POST',
        body: JSON.stringify({ jugadorFolio: qrInput.trim() }),
      });
      setQrResult(res);
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const submitScore = async (m: OfficialMatch) => {
    const ml = window.prompt(`Marcador ${m.equipoLocal.equipo.nombre}:`, String(m.marcadorLocal));
    const mv = window.prompt(`Marcador ${m.equipoVisitante.equipo.nombre}:`, String(m.marcadorVisitante));
    if (ml === null || mv === null) return;
    await apiRequest(`/api/officials/matches/${m.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({
        clientEventId: `web-${m.id}-${Date.now()}`,
        marcadorLocal: Number(ml),
        marcadorVisitante: Number(mv),
        estado: 'JUGADO',
      }),
    });
    setMsg(`Acta ${m.folio} publicada oficialmente. Tablas y ratings actualizados.`);
    await load();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="bg-piano text-ivory-elevated rounded-2xl p-6">
        <span className="rs-folio">OFICIAL / ÁRBITRO</span>
        <h1 className="font-display text-3xl uppercase mt-2">Mis Partidos Asignados y Verificación QR</h1>
        <p className="text-xs text-ivory/75 mt-1">
          Para captura offline en campo y escáner con cámara nativa, utiliza la App Móvil RosterSport (Android / iOS).
        </p>
      </div>

      {msg && (
        <div className="rounded-lg bg-mint/30 border border-mint px-4 py-3 text-xs font-bold text-piano">
          {msg}
        </div>
      )}

      <div className="rs-card p-5 space-y-3">
        <h2 className="font-display text-xl uppercase flex items-center gap-2">
          <QrCode className="w-5 h-5" /> Verificar Credencial por Folio / QR
        </h2>
        <div className="flex gap-2">
          <input
            className="rs-input uppercase"
            placeholder="Folio JUG-000001 o texto QR..."
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
          />
          <button onClick={() => void verifyQr()} className="rs-btn-primary text-xs">
            Verificar Elegibilidad
          </button>
        </div>
        {qrResult && (
          <div className="rounded-lg bg-ivory p-3 text-xs space-y-1">
            <div className="font-bold">
              Elegible para jugar: {qrResult.elegibleParaJugar ? 'SÍ ✓' : 'NO ✗'}
            </div>
            <pre className="whitespace-pre-wrap text-[11px]">{JSON.stringify(qrResult, null, 2)}</pre>
          </div>
        )}
      </div>

      <div className="space-y-3">
        {matches.map((m) => (
          <div key={m.id} className="rs-card p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="rs-folio mr-2">{m.folio}</span>
              <strong>{m.equipoLocal.equipo.nombre}</strong>{' '}
              <span className="font-extrabold tabular-nums">
                {m.marcadorLocal} - {m.marcadorVisitante}
              </span>{' '}
              <strong>{m.equipoVisitante.equipo.nombre}</strong>
              <div className="text-xs text-piano/65 mt-0.5">
                {m.torneo.folio} {m.torneo.nombre} · Jornada {m.jornadaNumero} · {m.estado}
              </div>
            </div>
            <button onClick={() => void submitScore(m)} className="rs-btn-dark text-xs">
              <ClipboardCheck className="w-4 h-4" /> Capturar Acta Oficial
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
