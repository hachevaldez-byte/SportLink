export const APP_BRAND_NAME = 'RosterSport';

export const BRAND_PALETTE = {
  // ~60% fondo principal crema cálido
  bgPrimary: '#F0EDDA',
  surfaceElevated: '#FAF8EE',
  borderSoft: '#D6D1B8',
  // ~30% oscuro editorial y tipografía
  darkPrimary: '#17211E',
  darkSurface: '#1F2D29',
  // ~10% acento menta (SIEMPRE texto #17211E encima)
  accent: '#15D49D',
  accentHover: '#11BC8A',
  accentText: '#17211E',
  // Semánticos discretos SOLO para alertas operativas
  danger: '#B91C1C',
  warning: '#B45309',
  info: '#1D4ED8',
  success: '#15803D',
} as const;

export const ORG_TYPE_LABELS = [
  'Liga',
  'Circuito',
  'Torneo',
  'Comité',
  'Promotora',
] as const;

export type OrgTypeLabel = (typeof ORG_TYPE_LABELS)[number];

export const DEFAULT_SUBSCRIPTION_PLANS = [
  {
    codigo: 'MENSUAL',
    nombre: 'Plan Mensual Organización',
    precioMxn: 699,
    periodoMeses: 1,
    diasPrueba: 30,
    diasGracia: 7,
    destacado: false,
  },
  {
    codigo: 'ANUAL',
    nombre: 'Plan Anual Organización',
    precioMxn: 6490,
    periodoMeses: 12,
    diasPrueba: 30,
    diasGracia: 10,
    destacado: true,
  },
] as const;

export const USER_ROLES = [
  'super_admin',
  'organizador',
  'arbitro',
  'equipo',
  'jugador',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const PRIVACY_NOTICE_VERSION = 'v1.0-2026';
