import { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Gavel, Layers, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface AdminDashboardData {
  config: {
    mercadopagoEnabled: boolean;
    defaultTrialDays: number;
    defaultGraceDays: number;
  } | null;
  plans: Array<{
    id: string;
    codigo: string;
    nombre: string;
    precioMxn: number;
    periodoMeses: number;
    diasPrueba: number;
    diasGracia: number;
    activo: boolean;
  }>;
  organizations: Array<{
    id: string;
    folio: string;
    nombre: string;
    etiquetaTipo: string;
    estadoSuscripcion: string;
    fechaVencimiento: string;
    diasGracia: number;
    owner: { email: string; nombre: string };
    plan: { id: string; nombre: string } | null;
    _count: { torneos: number; sedes: number };
  }>;
  sports: Array<{
    id: string;
    clave: string;
    nombre: string;
    etiquetaEspacioDefault: string;
    etiquetaOficial: string;
    modalidades: Array<{ id: string; clave: string; nombre: string; jugadoresPorEquipo: number }>;
  }>;
  disputes: Array<{
    id: string;
    estado: string;
    descripcion: string;
    evidencia: string | null;
    resolucionNota: string | null;
    bloqueo: {
      id: string;
      motivoTipo: string;
      motivoDetalle: string;
      activo: boolean;
      jugador: { folio: string; nombreCompleto: string };
      equipo: { folio: string; nombre: string };
    };
  }>;
  demos: Array<{
    id: string;
    nombre: string;
    organizacion: string;
    correo: string;
    telefono: string;
    deportePrincipal: string;
    mensaje: string;
    createdAt: string;
  }>;
}

export function SuperAdminDashboard() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [tab, setTab] = useState<'orgs' | 'planes' | 'disputas' | 'deportes' | 'demos'>('orgs');
  const [msg, setMsg] = useState<string | null>(null);
  const [planEdits, setPlanEdits] = useState<Record<string, { precioMxn: string; diasGracia: string }>>({});
  const [disputeNotes, setDisputeNotes] = useState<Record<string, string>>({});
  const [newMod, setNewMod] = useState({ sportId: '', clave: '', nombre: '', jugadoresPorEquipo: 5 });

  const load = async () => {
    const res = await apiRequest<AdminDashboardData>('/api/super-admin/dashboard');
    setData(res);
    const edits: Record<string, { precioMxn: string; diasGracia: string }> = {};
    for (const p of res.plans) {
      edits[p.id] = { precioMxn: String(p.precioMxn), diasGracia: String(p.diasGracia) };
    }
    setPlanEdits(edits);
    if (!newMod.sportId && res.sports[0]) {
      setNewMod((m) => ({ ...m, sportId: res.sports[0].id }));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (!data) return <div className="max-w-7xl mx-auto p-8">Cargando panel super_admin...</div>;

  const toggleMp = async () => {
    const next = !data.config?.mercadopagoEnabled;
    await apiRequest('/api/super-admin/config', {
      method: 'PATCH',
      body: JSON.stringify({ mercadopagoEnabled: next }),
    });
    setMsg(`Mercado Pago ${next ? 'ACTIVADO' : 'DESACTIVADO'}.`);
    await load();
  };

  const activateManualPayment = async (orgId: string, planId: string) => {
    const referencia = window.prompt('Referencia bancaria / transferencia manual:', 'TRANSF-001');
    if (referencia === null) return;
    await apiRequest(`/api/super-admin/organizations/${orgId}/manual-payment`, {
      method: 'POST',
      body: JSON.stringify({ planId, referencia }),
    });
    setMsg('Pago manual registrado y organización activada.');
    await load();
  };

  const savePlan = async (planId: string) => {
    const ed = planEdits[planId];
    await apiRequest(`/api/super-admin/plans/${planId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        precioMxn: Number(ed.precioMxn),
        diasGracia: Number(ed.diasGracia),
      }),
    });
    setMsg('Plan actualizado.');
    await load();
  };

  const resolveDispute = async (disputeId: string, decision: 'LEVANTAR_BLOQUEO' | 'MANTENER_BLOQUEO') => {
    const motivo = disputeNotes[disputeId] ?? '';
    if (motivo.trim().length < 5) {
      setMsg('Escribe una nota de auditoría (mínimo 5 caracteres) antes de resolver la disputa.');
      return;
    }
    await apiRequest(`/api/super-admin/disputes/${disputeId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ decision, motivo }),
    });
    setMsg(`Disputa resuelta (${decision}) con registro de auditoría.`);
    await load();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-piano text-ivory-elevated rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="rs-folio">SUPER ADMIN</span>
          <h1 className="font-display text-3xl font-bold uppercase mt-2">
            Control Global de Plataforma
          </h1>
          <p className="text-xs text-ivory/70">
            Organizaciones, planes ($699/$6,490), pagos manuales, Mercado Pago flag, catálogo de deportes y disputas auditadas.
          </p>
        </div>
        <button onClick={toggleMp} className="rs-btn-primary text-xs">
          <CreditCard className="w-4 h-4" />
          Mercado Pago: {data.config?.mercadopagoEnabled ? 'ACTIVADO' : 'DESACTIVADO (Manual)'}
        </button>
      </div>

      {msg && (
        <div className="rounded-lg bg-mint/30 border border-mint px-4 py-3 text-xs font-bold text-piano">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'orgs', label: `Organizaciones (${data.organizations.length})`, icon: CheckCircle2 },
          { id: 'planes', label: 'Planes y Precios', icon: CreditCard },
          { id: 'disputas', label: `Disputas de Bloqueo (${data.disputes.length})`, icon: Gavel },
          { id: 'deportes', label: 'Deportes y Modalidades', icon: Layers },
          { id: 'demos', label: `Solicitudes Demo (${data.demos.length})`, icon: ShieldAlert },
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

      {tab === 'orgs' && (
        <div className="rs-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-piano text-ivory-elevated text-xs uppercase">
              <tr>
                <th className="p-3 text-left">Organización</th>
                <th className="p-3 text-left">Titular</th>
                <th className="p-3 text-center">Estado</th>
                <th className="p-3 text-center">Vencimiento</th>
                <th className="p-3 text-right">Activación Manual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-border">
              {data.organizations.map((o) => (
                <tr key={o.id}>
                  <td className="p-3">
                    <span className="rs-folio mr-2">{o.folio}</span>
                    <strong>{o.nombre}</strong>{' '}
                    <span className="text-xs text-piano/65">({o.etiquetaTipo})</span>
                  </td>
                  <td className="p-3 text-xs">{o.owner.email}</td>
                  <td className="p-3 text-center">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-bold ${
                        o.estadoSuscripcion === 'SOLO_LECTURA' || o.estadoSuscripcion === 'SUSPENDIDA'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-mint/35 text-piano'
                      }`}
                    >
                      {o.estadoSuscripcion}
                    </span>
                  </td>
                  <td className="p-3 text-center tabular-nums text-xs">
                    {o.fechaVencimiento.slice(0, 10)} (+{o.diasGracia}d gracia)
                  </td>
                  <td className="p-3 text-right space-x-2">
                    {data.plans.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => void activateManualPayment(o.id, p.id)}
                        className="rounded bg-piano text-ivory-elevated px-2.5 py-1 text-xs font-semibold hover:bg-piano-soft"
                      >
                        Activar {p.codigo}
                      </button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'planes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {data.plans.map((p) => (
            <div key={p.id} className="rs-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl uppercase">{p.nombre}</h2>
                <span className="rs-folio">{p.codigo}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold uppercase">Precio MXN</label>
                  <input
                    type="number"
                    className="rs-input mt-1 tabular-nums"
                    value={planEdits[p.id]?.precioMxn ?? ''}
                    onChange={(e) =>
                      setPlanEdits({
                        ...planEdits,
                        [p.id]: { ...planEdits[p.id], precioMxn: e.target.value },
                      })
                    }
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase">Días de gracia</label>
                  <input
                    type="number"
                    className="rs-input mt-1 tabular-nums"
                    value={planEdits[p.id]?.diasGracia ?? ''}
                    onChange={(e) =>
                      setPlanEdits({
                        ...planEdits,
                        [p.id]: { ...planEdits[p.id], diasGracia: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
              <button onClick={() => void savePlan(p.id)} className="rs-btn-primary text-xs">
                Guardar cambios del plan
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'disputas' && (
        <div className="space-y-4">
          {data.disputes.map((d) => (
            <div key={d.id} className="rs-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="rs-folio mr-2">{d.bloqueo.jugador.folio}</span>
                  <strong>{d.bloqueo.jugador.nombreCompleto}</strong> — Bloqueado por{' '}
                  <strong>{d.bloqueo.equipo.nombre}</strong> ({d.bloqueo.motivoTipo})
                </div>
                <span className="rounded bg-amber-100 text-amber-800 px-2.5 py-0.5 text-xs font-bold">
                  {d.estado}
                </span>
              </div>
              <p className="text-xs text-piano/80">
                <strong>Motivo original del club:</strong> {d.bloqueo.motivoDetalle}
              </p>
              <p className="text-xs text-piano/80">
                <strong>Alegato del jugador:</strong> {d.descripcion}
              </p>
              {d.estado === 'ABIERTA' || d.estado === 'EN_REVISION' ? (
                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <input
                    className="rs-input flex-1"
                    placeholder="Motivo auditado de la resolución..."
                    value={disputeNotes[d.id] ?? ''}
                    onChange={(e) => setDisputeNotes({ ...disputeNotes, [d.id]: e.target.value })}
                  />
                  <button
                    onClick={() => void resolveDispute(d.id, 'LEVANTAR_BLOQUEO')}
                    className="rs-btn-primary text-xs"
                  >
                    Levantar Bloqueo
                  </button>
                  <button
                    onClick={() => void resolveDispute(d.id, 'MANTENER_BLOQUEO')}
                    className="rs-btn-dark text-xs"
                  >
                    Mantener Bloqueo
                  </button>
                </div>
              ) : (
                <p className="text-xs font-semibold text-piano/70">
                  Resolución auditada: {d.resolucionNota}
                </p>
              )}
            </div>
          ))}
          {data.disputes.length === 0 && (
            <div className="rs-card p-8 text-center text-sm text-piano/65">
              No hay disputas de bloqueo registradas.
            </div>
          )}
        </div>
      )}

      {tab === 'deportes' && (
        <div className="space-y-6">
          <div className="rs-card p-5 space-y-3">
            <h2 className="font-display text-xl uppercase">Agregar nueva modalidad</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                className="rs-input"
                value={newMod.sportId}
                onChange={(e) => setNewMod({ ...newMod, sportId: e.target.value })}
              >
                {data.sports.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
              <input
                className="rs-input"
                placeholder="clave (ej. flag_6v6)"
                value={newMod.clave}
                onChange={(e) => setNewMod({ ...newMod, clave: e.target.value })}
              />
              <input
                className="rs-input"
                placeholder="Nombre modalidad"
                value={newMod.nombre}
                onChange={(e) => setNewMod({ ...newMod, nombre: e.target.value })}
              />
              <button
                onClick={async () => {
                  await apiRequest(`/api/super-admin/sports/${newMod.sportId}/modalities`, {
                    method: 'POST',
                    body: JSON.stringify(newMod),
                  });
                  setNewMod({ ...newMod, clave: '', nombre: '' });
                  setMsg('Modalidad agregada al catálogo.');
                  await load();
                }}
                className="rs-btn-primary text-xs"
              >
                Agregar modalidad
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.sports.map((s) => (
              <div key={s.id} className="rs-card p-5">
                <h3 className="font-display text-xl uppercase">{s.nombre}</h3>
                <p className="text-xs text-piano/70">
                  Espacio: {s.etiquetaEspacioDefault} · Oficial: {s.etiquetaOficial}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {s.modalidades.map((m) => (
                    <span key={m.id} className="rounded bg-ivory border border-ivory-border px-2 py-0.5 text-xs">
                      {m.nombre}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'demos' && (
        <div className="space-y-3">
          {data.demos.map((d) => (
            <div key={d.id} className="rs-card p-4 text-sm">
              <div className="flex justify-between">
                <strong>
                  {d.nombre} — {d.organizacion} ({d.deportePrincipal})
                </strong>
                <span className="text-xs text-piano/60">{d.createdAt.slice(0, 10)}</span>
              </div>
              <p className="text-xs text-piano/75 mt-1">
                {d.correo} · {d.telefono}
              </p>
              <p className="text-xs mt-1">{d.mensaje}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
