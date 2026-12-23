import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, Search, ShieldCheck, X } from 'lucide-react';
import { APP_BRAND_NAME } from '@rostersport/shared';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, unreadNotifications, logout } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    navigate(`/buscar?q=${encodeURIComponent(searchTerm.trim())}`);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-piano text-ivory-elevated border-b border-mint/25 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-mint text-piano font-display font-bold text-lg">
            RS
          </span>
          <span className="font-display text-2xl font-bold tracking-wider uppercase text-ivory-elevated">
            {APP_BRAND_NAME}
          </span>
        </Link>

        <form onSubmit={onSearch} className="hidden md:flex flex-1 max-w-md relative">
          <Search className="w-4 h-4 text-ivory/60 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por folio (TOR-0001, JUG-000001) o nombre..."
            className="w-full rounded-lg bg-piano-soft border border-ivory/20 pl-9 pr-3 py-1.5 text-sm text-ivory-elevated placeholder:text-ivory/50 focus:outline-none focus:border-mint"
          />
        </form>

        <nav className="hidden md:flex items-center gap-5 text-sm font-semibold">
          <Link to="/torneos" className="text-ivory/85 hover:text-mint transition">
            Torneos Públicos
          </Link>
          <a href="/#planes" className="text-ivory/85 hover:text-mint transition">
            Planes
          </a>
          {user ? (
            <div className="flex items-center gap-3">
              <Link
                to={getDashboardPathForRole(user.rol)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-mint px-3.5 py-2 text-xs font-bold text-piano hover:bg-mint-hover"
              >
                <ShieldCheck className="w-4 h-4" />
                Mi Panel ({user.rol})
              </Link>
              {unreadNotifications > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-ivory/15 px-2.5 py-1 text-xs text-mint tabular-nums">
                  <Bell className="w-3.5 h-3.5" /> {unreadNotifications}
                </span>
              )}
              <button
                onClick={() => void logout().then(() => navigate('/'))}
                className="p-2 rounded-lg text-ivory/75 hover:bg-piano-soft hover:text-ivory"
                title="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="rounded-lg bg-mint px-4 py-2 text-xs font-bold uppercase tracking-wide text-piano hover:bg-mint-hover"
            >
              Iniciar Sesión
            </Link>
          )}
        </nav>

        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden p-2 rounded-lg text-ivory hover:bg-piano-soft"
          aria-label="Abrir menú"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-ivory/15 bg-piano-soft px-4 py-4 space-y-3">
          <form onSubmit={onSearch} className="relative">
            <Search className="w-4 h-4 text-ivory/60 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar folio o nombre..."
              className="w-full rounded-lg bg-piano border border-ivory/20 pl-9 pr-3 py-2 text-sm text-ivory-elevated"
            />
          </form>
          <div className="flex flex-col gap-2 text-sm font-semibold">
            <Link to="/torneos" onClick={() => setMobileOpen(false)} className="py-1.5 text-ivory">
              Torneos Públicos
            </Link>
            <a href="/#planes" onClick={() => setMobileOpen(false)} className="py-1.5 text-ivory">
              Planes
            </a>
            {user ? (
              <>
                <Link
                  to={getDashboardPathForRole(user.rol)}
                  onClick={() => setMobileOpen(false)}
                  className="rs-btn-primary text-center"
                >
                  Ir a mi panel ({user.rol})
                </Link>
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    void logout().then(() => navigate('/'));
                  }}
                  className="py-2 text-left text-ivory/75"
                >
                  Cerrar sesión
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="rs-btn-primary text-center"
              >
                Iniciar Sesión / Registrarse
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
