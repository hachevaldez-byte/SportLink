import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, Calendar, DollarSign, QrCode, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface PlayerMeData {
  mensaje?: string;
  jugador: {
    id: string;
    folio: string;
    nombreCompleto: string;
    tipoSangre: string;
    sinCurpValidada: boolean;
    bloqueadoGlobal: boolean;
    bloqueos: Array<{
      id: string;
      motivoTipo: string;
      motivoDetalle: string;
      activo: boolean;
      equipo: { nombre: string };
    }>;
    cargosJugador: Array<{
      id: string;
      folio: string;
      concepto: string;
      tipo: string;
      montoTotal: number;
      totalAbonado: number;
      saldoPendiente: number;
      estado: string;
      equipo: { nombre: string };
      abonos: Array<{ id: string; monto: number; fecha: string; metodo: string }>;
    }>;
    sanciones: Array<{ id: string; tipo: string; motivo: string; partidosSuspension: number; torneo: { nombre: string } }>;
    ratings: Array<{ rating0a100: number; nivel: string; partidosJugados: number; torneo: { nombre: string } }>;
  } | null;
  credencialDigital?: {
    folioJugador: string;
    nombreCompleto: string;
    tipoSangre: string;
    sinCurpValidada: boolean;
    curpMasked: string;
    equipoOrigen: { folio: string; nombre: string } | null;
    fechaRegistroClub: string;
    participaciones: Array<{ torneoFolio: string; torneoNombre: string; categoriaNombre: string }>;
    qrPayload: string;
  };
  solicitudesOrigenPendientes?: Array<{
    id: string;
    estado: string;
    equipo: { folio: string; nombre: string };
  }>;
  partidos?: Array<{
    id: string;
    folio: string;
    fechaHora: string | null;
    estado: string;
    marcadorLocal: number;
    marcadorVisitante: number;
    equipoLocal: { equipo: { nombre: string } };
    equipoVisitante: { equipo: { nombre: string } };
    sede: { nombre: string; direccion: string } | null;
  }>;
}

export function PlayerDashboard() {
  const [data, setData] = useState<PlayerMeData | null>(null);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await apiRequest<PlayerMeData>('/api/players/me');
    setData(res);
    if (res.credencialDigital?.qrPayload) {
      const url = await QRCode.toDataURL(res.credencialDigital.qrPayload, {
        width: 220,
        margin: 1,
        color: { dark: '#17211E', light: '#FAF8EE' },
      });
      setQrUrl(url);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (!data) return <div className="max-w-5xl mx-auto p-8">Cargando perfil del jugador...</div>;

  if (!data.jugador) {
    return (
      <div className="max-w-3xl mx-auto p-8">
        <div className="rs-card p-8 text-center space-y-3">
          <h1 className="font-display text-3xl uppercase">Cuenta de Jugador Lista</h1>
          <p className="text-sm text-piano/75">{data.mensaje}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {msg && (
        <div className="rounded-lg bg-mint/30 border border-mint px-4 py-3 text-xs font-bold text-piano">
          {msg}
        </div>
      )}

      {/* Digital QR Credential */}
      {data.credencialDigital && (
        <div className="bg-piano text-ivory-elevated rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rs-folio">{data.credencialDigital.folioJugador}</span>
              <span className="text-xs font-bold uppercase text-mint">Credencial Digital Verificable</span>
              {data.credencialDigital.sinCurpValidada && (
                <span className="rounded bg-amber-200 text-amber-900 px-2 py-0.5 text-[11px] font-bold">
                  Sin CURP validada
                </span>
              )}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase">
              {data.credencialDigital.nombreCompleto}
            </h1>
            <p className="text-xs text-ivory/80">
              Tipo de sangre: <strong>{data.credencialDigital.tipoSangre}</strong> · ID:{' '}
              {data.credencialDigital.curpMasked} · Club origen:{' '}
              <strong>
                {data.credencialDigital.equipoOrigen
                  ? `${data.credencialDigital.equipoOrigen.folio} ${data.credencialDigital.equipoOrigen.nombre}`
                  : 'Pendiente de confirmar'}
              </strong>
            </p>
            <div className="flex flex-wrap gap-1.5 pt-2">
              {data.credencialDigital.participaciones.map((p, idx) => (
                <span key={idx} className="rounded bg-piano-soft border border-mint/30 px-2.5 py-1 text-xs">
                  {p.torneoFolio} {p.torneoNombre} ({p.categoriaNombre})
                </span>
              ))}
            </div>
          </div>

          {qrUrl && (
            <div className="bg-ivory-elevated p-3 rounded-xl text-center shrink-0">
              <img src={qrUrl} alt="QR Credencial" className="w-36 h-36 mx-auto" />
              <div className="mt-1 text-[10px] font-bold text-piano flex items-center justify-center gap-1">
                <QrCode className="w-3 h-3" /> MOSTRAR AL OFICIAL
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pending Origin Transfer / Link requests */}
      {(data.solicitudesOrigenPendientes?.length ?? 0) > 0 && (
        <div className="rs-card p-5 border-l-4 border-l-mint space-y-2">
          <h2 className="font-display text-xl uppercase flex items-center gap-2">
            <ShieldCheck className="w-5 h-5" /> Solicitudes de Vínculo / Nuevo Equipo Origen
          </h2>
          {data.solicitudesOrigenPendientes!.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-ivory p-3 rounded-lg">
              <span>
                <strong>{s.equipo.nombre}</strong> ({s.equipo.folio}) solicita confirmar vínculo como equipo origen.
              </span>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    const url =
                      s.estado === 'PENDIENTE_JUGADOR'
                        ? `/api/players/requests/${s.id}/respond`
                        : `/api/players/origin-transfer/${s.id}/accept`;
                    await apiRequest(url, { method: 'POST', body: JSON.stringify({ aceptar: true }) });
                    setMsg('Confirmación registrada correctamente.');
                    await load();
                  }}
                  className="rs-btn-primary text-xs py-1.5"
                >
                  Aceptar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Active Blocks & Dispute Trigger */}
      {data.jugador.bloqueos.some((b) => b.activo) && (
        <div className="rs-card p-5 border-l-4 border-l-red-600 space-y-2">
          <h2 className="font-display text-xl uppercase text-red-800 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" /> Bloqueo Activo en Expediente
          </h2>
          {data.jugador.bloqueos
            .filter((b) => b.activo)
            .map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-red-50 p-3 rounded-lg">
                <div>
                  <strong>{b.equipo.nombre}</strong> ({b.motivoTipo}): {b.motivoDetalle}
                </div>
                <button
                  onClick={async () => {
                    const descripcion = window.prompt(
                      'Explica al super_admin por qué solicitas revisión/levantamiento del bloqueo:',
                      'Ya liquidé mi saldo o solicito revisión.'
                    );
                    if (!descripcion) return;
                    await apiRequest(`/api/players/blocks/${b.id}/dispute`, {
                      method: 'POST',
                      body: JSON.stringify({ descripcion }),
                    });
                    setMsg('Disputa enviada a super_admin para revisión auditada.');
                    await load();
                  }}
                  className="rs-btn-dark text-xs py-1.5"
                >
                  Solicitar revisión de super_admin
                </button>
              </div>
            ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Matches */}
        <div className="rs-card p-5 space-y-3">
          <h2 className="font-display text-xl uppercase flex items-center gap-2">
            <Calendar className="w-5 h-5" /> Mis Próximos Juegos y Resultados
          </h2>
          {(data.partidos ?? []).map((p) => (
            <div key={p.id} className="rounded-lg bg-ivory p-3 text-xs space-y-1">
              <div className="flex justify-between font-bold">
                <span>
                  <span className="rs-folio mr-2">{p.folio}</span>
                  {p.equipoLocal.equipo.nombre} vs {p.equipoVisitante.equipo.nombre}
                </span>
                <span className="tabular-nums">
                  {p.marcadorLocal} - {p.marcadorVisitante}
                </span>
              </div>
              <div className="text-piano/70">
                {p.fechaHora ? new Date(p.fechaHora).toLocaleString('es-MX') : 'Por confirmar'} ·{' '}
                {p.sede?.nombre ?? 'Sede por confirmar'}
              </div>
            </div>
          ))}
        </div>

        {/* Private Club Charges & Abonos */}
        <div className="rs-card p-5 space-y-3">
          <h2 className="font-display text-xl uppercase flex items-center gap-2">
            <DollarSign className="w-5 h-5" /> Mis Cobros y Abonos Privados
          </h2>
          {data.jugador.cargosJugador.map((c) => (
            <div key={c.id} className="rounded-lg bg-ivory p-3 text-xs space-y-1 tabular-nums">
              <div className="flex justify-between font-bold">
                <span>
                  <span className="rs-folio mr-2">{c.folio}</span> {c.concepto} ({c.equipo.nombre})
                </span>
                <span>{c.estado}</span>
              </div>
              <div>
                Total: ${c.montoTotal.toFixed(2)} · Abonado: ${c.totalAbonado.toFixed(2)} ·{' '}
                <strong>Pendiente: ${c.saldoPendiente.toFixed(2)}</strong>
              </div>
              {c.abonos.length > 0 && (
                <div className="text-[11px] text-piano/65 pt-1 border-t border-ivory-border">
                  Abonos: {c.abonos.map((a) => `$${a.monto.toFixed(2)} (${a.fecha.slice(0, 10)})`).join(' · ')}
                </div>
              )}
            </div>
          ))}
          {data.jugador.cargosJugador.length === 0 && (
            <p className="text-xs text-piano/60">No tienes cobros registrados.</p>
          )}
        </div>
      </div>
    </div>
  );
}
