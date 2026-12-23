import { Link } from 'react-router-dom';
import { APP_BRAND_NAME } from '@rostersport/shared';

export function Footer() {
  return (
    <footer className="bg-piano text-ivory/80 border-t border-mint/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded bg-mint text-piano font-display font-bold">
            RS
          </span>
          <span className="font-display text-base font-bold uppercase tracking-wider text-ivory-elevated">
            {APP_BRAND_NAME}
          </span>
          <span className="text-ivory/50">· Plataforma Multi-Deporte</span>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link to="/torneos" className="hover:text-mint transition">
            Torneos Públicos
          </Link>
          <a href="/#planes" className="hover:text-mint transition">
            Planes
          </a>
          <Link to="/auth" className="hover:text-mint transition">
            Acceso
          </Link>
          <span className="text-ivory/45">© {new Date().getFullYear()} {APP_BRAND_NAME}</span>
        </div>
      </div>
    </footer>
  );
}
