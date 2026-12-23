import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { UserRole } from '@rostersport/shared';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { PublicTournamentsPage } from './pages/PublicTournamentsPage';
import { PublicTournamentDetailPage } from './pages/PublicTournamentDetailPage';
import { PublicSearchPage } from './pages/PublicSearchPage';
import { SuperAdminDashboard } from './pages/SuperAdminDashboard';
import { OrganizerDashboard } from './pages/OrganizerDashboard';
import { TeamDashboard } from './pages/TeamDashboard';
import { PlayerDashboard } from './pages/PlayerDashboard';
import { OfficialDashboard } from './pages/OfficialDashboard';

function ProtectedRoute({
  roles,
  children,
}: {
  roles: UserRole[];
  children: React.ReactElement;
}) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-10 text-center text-sm">Verificando sesión...</div>;
  if (!user) return <Navigate to="/auth" replace />;
  if (!roles.includes(user.rol)) return <Navigate to="/" replace />;
  return children;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen flex flex-col bg-ivory text-piano">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/torneos" element={<PublicTournamentsPage />} />
              <Route path="/torneos/:folio" element={<PublicTournamentDetailPage />} />
              <Route path="/buscar" element={<PublicSearchPage />} />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute roles={['super_admin']}>
                    <SuperAdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organizador"
                element={
                  <ProtectedRoute roles={['organizador', 'super_admin']}>
                    <OrganizerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/equipo"
                element={
                  <ProtectedRoute roles={['equipo', 'super_admin']}>
                    <TeamDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/jugador"
                element={
                  <ProtectedRoute roles={['jugador', 'super_admin']}>
                    <PlayerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/arbitro"
                element={
                  <ProtectedRoute roles={['arbitro', 'organizador', 'super_admin']}>
                    <OfficialDashboard />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
