import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { APP_BRAND_NAME, ORG_TYPE_LABELS } from '@rostersport/shared';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext';

export function AuthPage() {
  const [params] = useSearchParams();
  const initialMode = params.get('mode') === 'register' ? 'register' : 'login';
  const initialRol = (params.get('rol') as 'organizador' | 'equipo' | 'jugador') || 'equipo';

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [rol, setRol] = useState<'organizador' | 'equipo' | 'jugador'>(initialRol);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [organizacionNombre, setOrganizacionNombre] = useState('');
  const [etiquetaTipo, setEtiquetaTipo] = useState<(typeof ORG_TYPE_LABELS)[number]>('Liga');
  const [equipoNombre, setEquipoNombre] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user =
        mode === 'login'
          ? await login(email, password)
          : await register({
              email,
              password,
              nombre,
              rol,
              ...(rol === 'organizador' ? { organizacionNombre, etiquetaTipo } : {}),
              ...(rol === 'equipo' ? { equipoNombre, ciudad } : {}),
            });
      navigate(getDashboardPathForRole(user.rol));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rs-card p-8 shadow-lg">
        <div className="text-center mb-6">
          <span className="rs-folio">{APP_BRAND_NAME}</span>
          <h1 className="font-display text-3xl font-bold uppercase mt-2 text-piano">
            {mode === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}
          </h1>
          <p className="text-xs text-piano/70 mt-1">
            Equipos y jugadores gratis · Organizaciones con 30 días de prueba.
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-lg bg-ivory p-1 mb-6 border border-ivory-border">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`py-2 text-xs font-bold uppercase rounded-md transition ${
              mode === 'login' ? 'bg-piano text-ivory-elevated' : 'text-piano/70'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`py-2 text-xs font-bold uppercase rounded-md transition ${
              mode === 'register' ? 'bg-mint text-piano' : 'text-piano/70'
            }`}
          >
            Registrarse
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                  Tipo de cuenta
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'equipo', label: 'Equipo / Club (Gratis)' },
                    { id: 'jugador', label: 'Jugador (Gratis)' },
                    { id: 'organizador', label: 'Organización' },
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRol(r.id as 'organizador' | 'equipo' | 'jugador')}
                      className={`p-2.5 rounded-lg border text-xs font-bold text-center transition ${
                        rol === r.id
                          ? 'bg-mint border-piano text-piano'
                          : 'bg-ivory border-ivory-border text-piano/75'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                  Tu nombre completo
                </label>
                <input
                  required
                  className="rs-input"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Ana López"
                />
              </div>

              {rol === 'organizador' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                      Nombre de la organización
                    </label>
                    <input
                      required
                      className="rs-input"
                      value={organizacionNombre}
                      onChange={(e) => setOrganizacionNombre(e.target.value)}
                      placeholder="Ej. Circuito Norte"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                      Etiqueta pública
                    </label>
                    <select
                      className="rs-input"
                      value={etiquetaTipo}
                      onChange={(e) =>
                        setEtiquetaTipo(e.target.value as (typeof ORG_TYPE_LABELS)[number])
                      }
                    >
                      {ORG_TYPE_LABELS.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {rol === 'equipo' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                      Nombre del Equipo / Club
                    </label>
                    <input
                      required
                      className="rs-input"
                      value={equipoNombre}
                      onChange={(e) => setEquipoNombre(e.target.value)}
                      placeholder="Ej. Halcones FC"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
                      Ciudad
                    </label>
                    <input
                      className="rs-input"
                      value={ciudad}
                      onChange={(e) => setCiudad(e.target.value)}
                      placeholder="Ej. Monterrey, NL"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
              Correo electrónico
            </label>
            <input
              required
              type="email"
              className="rs-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-piano/75 mb-1">
              Contraseña
            </label>
            <input
              required
              type="password"
              minLength={mode === 'register' ? 8 : 6}
              className="rs-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-red-100 border border-red-300 p-3 text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="rs-btn-primary w-full py-3 uppercase">
            {loading ? 'Procesando...' : mode === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}
          </button>
        </form>
      </div>
    </div>
  );
}
