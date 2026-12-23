import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarRange,
  Check,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { APP_BRAND_NAME } from '@rostersport/shared';
import { apiRequest } from '../lib/api';

interface PublicPlan {
  id: string;
  codigo: string;
  nombre: string;
  precioMxn: number;
  periodoMeses: number;
  diasPrueba: number;
  destacado: boolean;
}

const SPORT_CARDS = [
  {
    clave: 'beisbol_softbol',
    titulo: 'Béisbol y Sóftbol',
    subtitulo: 'Diamantes / Campos · 7/9 entradas, infantil, Fastpitch, Slowpitch y Baseball5',
    image:
      'https://images.unsplash.com/photo-1508344928928-7165b67de128?auto=format&fit=crop&w=900&q=80',
  },
  {
    clave: 'futbol_soccer',
    titulo: 'Fútbol Soccer',
    subtitulo: 'Campos y Canchas · 11, 9, 8, 7, 6, Rápido, Futsal y Fútbol Playa',
    image:
      'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=900&q=80',
  },
  {
    clave: 'voleibol',
    titulo: 'Vóleibol',
    subtitulo: 'Canchas · Sala 6v6, Playa 2v2, Cuartetas, Tercias y Cachibol',
    image:
      'https://images.unsplash.com/photo-1612872087720-bb876e2e67d1?auto=format&fit=crop&w=900&q=80',
  },
  {
    clave: 'flag_football',
    titulo: 'Flag Football',
    subtitulo: 'Campos · 5v5, 7v7, 8v8 (bloqueo configurable), 4v4 y 9v9',
    image:
      'https://images.unsplash.com/photo-1566577739112-5180d4bf9390?auto=format&fit=crop&w=900&q=80',
  },
];

const PLAN_FEATURES = [
  { label: 'Torneos, temporadas y categorías ilimitadas', monthly: true, annual: true },
  { label: 'Blindaje de CURP, extranjeros (EXT-) y folios visibles', monthly: true, annual: true },
  { label: 'Rol semanal inteligente (atrasados + doble jornada)', monthly: true, annual: true },
  { label: 'App móvil Android/iOS offline para oficiales + escáner QR', monthly: true, annual: true },
  { label: 'Credenciales digitales QR y exportación PDF CR80', monthly: true, annual: true },
  { label: 'Cobros con abonos parciales, reportes Excel/PDF y ratings', monthly: true, annual: true },
  { label: 'Ahorro ~23% vs. pago mensual + 10 días de gracia', monthly: false, annual: true },
];

export function LandingPage() {
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [contact, setContact] = useState({
    nombre: '',
    organizacion: '',
    correo: '',
    telefono: '',
    deportePrincipal: 'Fútbol Soccer',
    fechaDeseada: '',
    mensaje: '',
  });
  const [contactMsg, setContactMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<{ plans: PublicPlan[] }>('/api/public/config')
      .then((d) => setPlans(d.plans ?? []))
      .catch(() => undefined);
  }, []);

  const monthlyPlan = plans.find((p) => p.codigo === 'MENSUAL');
  const annualPlan = plans.find((p) => p.codigo === 'ANUAL');

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setContactMsg(null);
    try {
      await apiRequest('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify(contact),
      });
      setContactMsg('¡Solicitud enviada! Nuestro equipo te contactará muy pronto para activar tu organización.');
      setContact({
        nombre: '',
        organizacion: '',
        correo: '',
        telefono: '',
        deportePrincipal: 'Fútbol Soccer',
        fechaDeseada: '',
        mensaje: '',
      });
    } catch (err) {
      setContactMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-ivory text-piano">
      {/* 1. HERO PHOTO WITH OVERLAPPING LIGHT CARD */}
      <section className="relative">
        <div
          className="h-[460px] sm:h-[520px] w-full bg-cover bg-center relative"
          style={{
            backgroundImage:
              'linear-gradient(to bottom, rgba(23,33,30,0.55), rgba(23,33,30,0.4)), url("https://images.unsplash.com/photo-1517649763962-0c62326fe018?auto=format&fit=crop&w=1600&q=80")',
          }}
        >
          <div className="max-w-7xl mx-auto px-4 pt-12 sm:pt-16 text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-piano/85 border border-mint/40 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-mint">
              <Sparkles className="w-3.5 h-3.5" /> Multi-Deporte · Web + App Android & iOS
            </span>
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-4 -mt-44 sm:-mt-52 relative z-10 pb-14">
          <div className="bg-ivory-elevated border border-ivory-border rounded-2xl shadow-xl p-7 sm:p-11 text-center">
            <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-piano leading-tight">
              Control total de tus torneos, jugadores y cobros en un solo lugar
            </h1>
            <p className="mt-4 text-sm sm:text-base text-piano/80 max-w-2xl mx-auto leading-relaxed">
              {APP_BRAND_NAME} elimina el cambio descontrolado de equipos con folios visibles, CURP
              protegida, autorizaciones trazables, credenciales QR/CR80, rol semanal inteligente y
              captura offline para oficiales en Béisbol/Sóftbol, Fútbol, Vóleibol y Flag Football.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link to="/torneos" className="rs-btn-primary">
                <Search className="w-4 h-4" /> Buscar torneo / resultados
              </Link>
              <Link to="/auth?rol=equipo&mode=register" className="rs-btn-dark">
                <Users className="w-4 h-4" /> Registrar equipo gratis
              </Link>
              <Link to="/auth?rol=organizador&mode=register" className="rs-btn-outline">
                <Trophy className="w-4 h-4" /> Crear organización
              </Link>
            </div>
            <p className="mt-4 text-xs font-medium text-piano/65">
              Equipos, clubes y jugadores tienen <strong className="text-piano">registro 100% gratuito</strong>.
            </p>
          </div>
        </div>
      </section>

      {/* 2. COMPARE PLANS & PRICES (Mensual #17211E vs Anual destacado #15D49D) */}
      <section id="planes" className="py-16 px-4 max-w-5xl mx-auto">
        <div className="text-center mb-10">
          <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-piano">
            Planes para Organizaciones
          </h2>
          <p className="mt-2 text-sm sm:text-base text-piano/75">
            Prueba gratuita de 30 días. <strong>Equipos y Jugadores se registran gratis.</strong>
          </p>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-ivory-border shadow-md bg-ivory-elevated">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-5 bg-ivory-elevated text-sm font-bold text-piano/70 w-1/2">
                  Funcionalidades incluidas
                </th>
                <th className="p-5 bg-piano text-ivory-elevated text-center w-1/4">
                  <div className="font-display text-lg uppercase tracking-wide">Plan Mensual</div>
                  <div className="mt-1 text-2xl font-extrabold tabular-nums">
                    ${monthlyPlan?.precioMxn ?? 699} <span className="text-xs font-normal">MXN/mes</span>
                  </div>
                </th>
                <th className="p-5 bg-mint text-piano text-center w-1/4">
                  <div className="inline-block rounded bg-piano px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-mint mb-1">
                    Recomendado · -23%
                  </div>
                  <div className="font-display text-lg uppercase tracking-wide">Plan Anual</div>
                  <div className="mt-1 text-2xl font-extrabold tabular-nums">
                    ${annualPlan?.precioMxn ?? 6490}{' '}
                    <span className="text-xs font-semibold">MXN/año</span>
                  </div>
                  <div className="text-[11px] font-semibold text-piano/80 tabular-nums">
                    ~$541 MXN / mes
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-border text-sm">
              {PLAN_FEATURES.map((f) => (
                <tr key={f.label} className="hover:bg-ivory/60">
                  <td className="p-4 font-medium text-piano">{f.label}</td>
                  <td className="p-4 text-center">
                    {f.monthly ? (
                      <Check className="w-5 h-5 mx-auto text-piano" />
                    ) : (
                      <span className="text-piano/30">—</span>
                    )}
                  </td>
                  <td className="p-4 text-center bg-mint/15">
                    <Check className="w-5 h-5 mx-auto text-piano font-bold" />
                  </td>
                </tr>
              ))}
              <tr>
                <td className="p-5 text-xs text-piano/70">
                  Activación flexible por transferencia (y Mercado Pago opcional). Sin letras chiquitas.
                </td>
                <td className="p-5 text-center">
                  <Link to="/auth?rol=organizador&mode=register" className="rs-btn-outline w-full text-xs">
                    Elegir Mensual
                  </Link>
                </td>
                <td className="p-5 text-center bg-mint/15">
                  <Link to="/auth?rol=organizador&mode=register" className="rs-btn-primary w-full text-xs">
                    Elegir Anual
                  </Link>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. DARK BAND (#17211E + PHOTO OVERLAY) WITH 3 PILLAR CARDS */}
      <section
        className="py-20 px-4 bg-cover bg-center relative"
        style={{
          backgroundImage:
            'linear-gradient(rgba(23,33,30,0.88), rgba(23,33,30,0.92)), url("https://images.unsplash.com/photo-1526232761682-d26e03ac148e?auto=format&fit=crop&w=1600&q=80")',
        }}
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Left card: Solid #15D49D with #17211E text */}
          <div className="rounded-2xl bg-mint text-piano p-8 shadow-lg flex flex-col justify-between">
            <div>
              <ShieldCheck className="w-10 h-10 text-piano mb-4" />
              <h3 className="font-display text-2xl font-bold uppercase">
                Control por CURP y Folios
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-piano/90">
                Expediente único global con folios visibles (`JUG-`, `EQP-`, `TOR-`), blindaje de
                documentación entre clubes, flujo para extranjeros `EXT-`, bloqueos validados por
                adeudo o conducta e historial permanente.
              </p>
            </div>
            <Link
              to="/auth?rol=equipo&mode=register"
              className="mt-6 inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider underline underline-offset-4 text-piano"
            >
              Registrar club gratis <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Center card: Dark glass with top #15D49D accent line */}
          <div className="rounded-2xl bg-piano/85 border border-ivory/15 border-t-4 border-t-mint text-ivory-elevated p-8 shadow-lg flex flex-col justify-between">
            <div>
              <CalendarRange className="w-10 h-10 text-mint mb-4" />
              <h3 className="font-display text-2xl font-bold uppercase">
                Rol Semanal y App para Oficiales
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-ivory/80">
                Elige qué equipos juegan cada semana, prioriza atrasados en automático, habilita
                doble jornada y captura actas desde Android/iOS incluso sin señal con escáner QR.
              </p>
            </div>
            <Link
              to="/torneos"
              className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mint hover:underline underline-offset-4"
            >
              Explorar torneos activos <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Right card: Dark glass with top #15D49D accent line */}
          <div className="rounded-2xl bg-piano/85 border border-ivory/15 border-t-4 border-t-mint text-ivory-elevated p-8 shadow-lg flex flex-col justify-between">
            <div>
              <QrCode className="w-10 h-10 text-mint mb-4" />
              <h3 className="font-display text-2xl font-bold uppercase">
                Credenciales QR, Cobros e Históricos
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-ivory/80">
                Tarjetas CR80 listas para imprimir, cargos automáticos de arbitraje, abonos
                parciales con desglose, líderes históricos de organización y ratings Elo + plantilla.
              </p>
            </div>
            <a
              href="#contacto"
              className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mint hover:underline underline-offset-4"
            >
              Solicitar demostración <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* 4. SPORT PHOTO CARDS WITH BOTTOM #15D49D BAND */}
      <section className="py-16 px-4 max-w-7xl mx-auto">
        <div className="text-center mb-10">
          <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-piano">
            Disciplinas y Modalidades Soportadas
          </h2>
          <p className="mt-2 text-sm sm:text-base text-piano/75">
            Terminología adaptada a cada deporte (Diamantes, Campos y Canchas) y estadísticas seleccionables.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {SPORT_CARDS.map((card) => (
            <Link
              key={card.clave}
              to={`/torneos?deporte=${card.clave}`}
              className="group rounded-2xl overflow-hidden border border-ivory-border shadow-md hover:shadow-xl transition flex flex-col bg-ivory-elevated"
            >
              <div className="h-52 overflow-hidden relative">
                <img
                  src={card.image}
                  alt={card.titulo}
                  className="h-full w-full object-cover group-hover:scale-105 transition duration-500"
                />
              </div>
              <div className="bg-mint text-piano p-5 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-xl font-bold uppercase">{card.titulo}</h3>
                  <p className="mt-1.5 text-xs font-medium text-piano/85 leading-relaxed">
                    {card.subtitulo}
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider">
                  Ver torneos <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. CENTERED CONTACT / DEMO FORM FLANKED BY #15D49D ACCENT WINGS */}
      <section
        id="contacto"
        className="py-20 px-4 bg-cover bg-center relative"
        style={{
          backgroundImage:
            'linear-gradient(rgba(23,33,30,0.85), rgba(23,33,30,0.9)), url("https://images.unsplash.com/photo-1517649763962-0c62326fe018?auto=format&fit=crop&w=1600&q=80")',
        }}
      >
        <div className="max-w-3xl mx-auto relative">
          {/* Lateral #15D49D accent wings (matching template) */}
          <div className="hidden sm:block absolute -left-5 top-16 bottom-16 w-5 rounded-l-xl bg-mint" />
          <div className="hidden sm:block absolute -right-5 top-16 bottom-16 w-5 rounded-r-xl bg-mint" />

          <div className="relative bg-ivory-elevated border border-ivory-border rounded-2xl shadow-2xl p-7 sm:p-10">
            <div className="text-center mb-6">
              <h2 className="font-display text-3xl font-bold uppercase text-piano">
                Solicita una Demo o Alta Rápida
              </h2>
              <p className="mt-1 text-sm text-piano/70">
                ¿Administras una Liga, Circuito, Torneo, Comité o Promotora? Te ayudamos a migrar hoy.
              </p>
            </div>

            <form onSubmit={handleContactSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                    Nombre completo
                  </label>
                  <input
                    required
                    className="rs-input"
                    value={contact.nombre}
                    onChange={(e) => setContact({ ...contact, nombre: e.target.value })}
                    placeholder="Ej. Carlos Ramírez"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                    Organización / Liga
                  </label>
                  <input
                    required
                    className="rs-input"
                    value={contact.organizacion}
                    onChange={(e) => setContact({ ...contact, organizacion: e.target.value })}
                    placeholder="Ej. Circuito Metropolitano"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                    Correo electrónico
                  </label>
                  <input
                    required
                    type="email"
                    className="rs-input"
                    value={contact.correo}
                    onChange={(e) => setContact({ ...contact, correo: e.target.value })}
                    placeholder="contacto@organizacion.mx"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    required
                    className="rs-input"
                    value={contact.telefono}
                    onChange={(e) => setContact({ ...contact, telefono: e.target.value })}
                    placeholder="Ej. 55 1234 5678"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                    Deporte principal
                  </label>
                  <select
                    className="rs-input"
                    value={contact.deportePrincipal}
                    onChange={(e) => setContact({ ...contact, deportePrincipal: e.target.value })}
                  >
                    <option>Béisbol / Sóftbol</option>
                    <option>Fútbol Soccer</option>
                    <option>Vóleibol</option>
                    <option>Flag Football</option>
                    <option>Multi-deporte</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                    Inicio estimado de temporada
                  </label>
                  <input
                    type="date"
                    className="rs-input"
                    value={contact.fechaDeseada}
                    onChange={(e) => setContact({ ...contact, fechaDeseada: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                  Cuéntanos sobre tu torneo
                </label>
                <textarea
                  required
                  rows={3}
                  className="rs-input"
                  value={contact.mensaje}
                  onChange={(e) => setContact({ ...contact, mensaje: e.target.value })}
                  placeholder="Número aproximado de equipos, categorías, campos/canchas..."
                />
              </div>

              {contactMsg && (
                <div className="rounded-lg bg-mint/25 border border-mint p-3 text-xs font-semibold text-piano">
                  {contactMsg}
                </div>
              )}

              <button type="submit" disabled={submitting} className="rs-btn-dark w-full py-3 text-sm uppercase tracking-wider">
                {submitting ? 'Enviando...' : 'Enviar solicitud'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
