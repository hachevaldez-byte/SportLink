import React, { createContext, useContext, useEffect, useState } from 'react';
import type { UserRole } from '@rostersport/shared';
import { apiRequest, clearStoredTokens, getStoredToken, setStoredTokens } from '../lib/api';

export interface AuthUser {
  id: string;
  email: string;
  nombre: string;
  rol: UserRole;
  organizaciones?: Array<{ id: string; folio: string; nombre: string; etiquetaTipo: string; estadoSuscripcion: string }>;
  equipos?: Array<{ id: string; folio: string; nombre: string; logoPath: string | null }>;
  jugador?: { id: string; folio: string; nombreCompleto: string; bloqueadoGlobal: boolean } | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  unreadNotifications: number;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: Record<string, unknown>) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshMe = async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{ user: AuthUser; unreadNotifications: number }>('/api/auth/me');
      setUser(res.user);
      setUnreadNotifications(res.unreadNotifications ?? 0);
    } catch {
      clearStoredTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshMe();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{
      user: AuthUser;
      accessToken: string;
      refreshToken: string;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredTokens(res.accessToken, res.refreshToken);
    await refreshMe();
    return res.user;
  };

  const register = async (payload: Record<string, unknown>) => {
    const res = await apiRequest<{
      user: AuthUser;
      accessToken: string;
      refreshToken: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredTokens(res.accessToken, res.refreshToken);
    await refreshMe();
    return res.user;
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem('rs_refresh_token');
    await apiRequest('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }).catch(() => undefined);
    clearStoredTokens();
    setUser(null);
    setUnreadNotifications(0);
  };

  return (
    <AuthContext.Provider
      value={{ user, unreadNotifications, loading, login, register, logout, refreshMe }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}

export function getDashboardPathForRole(rol: UserRole): string {
  switch (rol) {
    case 'super_admin':
      return '/admin';
    case 'organizador':
      return '/organizador';
    case 'equipo':
      return '/equipo';
    case 'jugador':
      return '/jugador';
    case 'arbitro':
      return '/arbitro';
  }
}
