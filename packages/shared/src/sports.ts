export type SportKey =
  | 'beisbol_softbol'
  | 'futbol_soccer'
  | 'voleibol'
  | 'flag_football';

export type SpaceLabel = 'Diamante / Campo' | 'Campo' | 'Cancha';

export type OfficialLabel =
  | 'Umpire / Anotador'
  | 'Árbitro'
  | 'Oficial / Referee';

export interface SportStatDefinition {
  key: string;
  label: string;
  shortLabel: string;
  group: string;
  defaultEnabled: boolean;
  /** Weight used in player rating calculation (negative penalizes errors) */
  ratingWeight: number;
  /** Whether stat is computed/derived rather than directly captured */
  derived?: boolean;
}

export interface ModalitySeed {
  clave: string;
  nombre: string;
  jugadoresPorEquipo: number;
  etiquetaEspacioOverride?: SpaceLabel;
  reglasDefault?: Record<string, unknown>;
}

export interface SportCatalogItem {
  clave: SportKey;
  nombre: string;
  descripcion: string;
  etiquetaEspacioDefault: SpaceLabel;
  etiquetaOficial: OfficialLabel;
  modalidades: ModalitySeed[];
  estadisticasDisponibles: SportStatDefinition[];
  desempateDefault: string[];
}

export const SPORTS_CATALOG: SportCatalogItem[] = [
  {
    clave: 'beisbol_softbol',
    nombre: 'Béisbol y Sóftbol',
    descripcion: 'Béisbol tradicional, infantil, Sóftbol Fastpitch/Slowpitch/Modificado y Baseball5.',
    etiquetaEspacioDefault: 'Diamante / Campo',
    etiquetaOficial: 'Umpire / Anotador',
    modalidades: [
      { clave: 'beisbol_9_7', nombre: 'Béisbol tradicional (9 jugadores, 7 entradas)', jugadoresPorEquipo: 9, reglasDefault: { entradas: 7 } },
      { clave: 'beisbol_9_9', nombre: 'Béisbol tradicional (9 jugadores, 9 entradas)', jugadoresPorEquipo: 9, reglasDefault: { entradas: 9 } },
      { clave: 'beisbol_tball', nombre: 'Béisbol infantil — T-Ball', jugadoresPorEquipo: 9, reglasDefault: { infantil: true } },
      { clave: 'beisbol_coach_pitch', nombre: 'Béisbol infantil — Coach Pitch', jugadoresPorEquipo: 9, reglasDefault: { infantil: true } },
      { clave: 'beisbol_machine_pitch', nombre: 'Béisbol infantil — Machine Pitch', jugadoresPorEquipo: 9, reglasDefault: { infantil: true } },
      { clave: 'beisbol_pequenas_ligas', nombre: 'Béisbol infantil — Pequeñas Ligas', jugadoresPorEquipo: 9, reglasDefault: { entradas: 6, infantil: true } },
      { clave: 'softbol_fastpitch', nombre: 'Sóftbol Fastpitch', jugadoresPorEquipo: 9, reglasDefault: { entradas: 7 } },
      { clave: 'softbol_slowpitch', nombre: 'Sóftbol Slowpitch', jugadoresPorEquipo: 10, reglasDefault: { entradas: 7 } },
      { clave: 'softbol_modificado', nombre: 'Sóftbol Modificado', jugadoresPorEquipo: 9, reglasDefault: { entradas: 7 } },
      { clave: 'baseball5', nombre: 'Baseball5', jugadoresPorEquipo: 5, etiquetaEspacioOverride: 'Cancha', reglasDefault: { entradas: 5 } },
    ],
    estadisticasDisponibles: [
      { key: 'ab', label: 'Turnos al bat (AB)', shortLabel: 'AB', group: 'Bateo', defaultEnabled: true, ratingWeight: 0.1 },
      { key: 'h', label: 'Hits (H)', shortLabel: 'H', group: 'Bateo', defaultEnabled: true, ratingWeight: 2.0 },
      { key: 'dobles', label: 'Dobles (2B)', shortLabel: '2B', group: 'Bateo', defaultEnabled: true, ratingWeight: 1.5 },
      { key: 'triples', label: 'Triples (3B)', shortLabel: '3B', group: 'Bateo', defaultEnabled: true, ratingWeight: 2.2 },
      { key: 'hr', label: 'Jonrones (HR)', shortLabel: 'HR', group: 'Bateo', defaultEnabled: true, ratingWeight: 4.0 },
      { key: 'r', label: 'Carreras anotadas (R)', shortLabel: 'R', group: 'Bateo', defaultEnabled: true, ratingWeight: 1.8 },
      { key: 'rbi', label: 'Carreras producidas (RBI)', shortLabel: 'RBI', group: 'Bateo', defaultEnabled: true, ratingWeight: 2.0 },
      { key: 'bb', label: 'Bases por bolas (BB)', shortLabel: 'BB', group: 'Bateo', defaultEnabled: false, ratingWeight: 1.0 },
      { key: 'so', label: 'Ponches recibidos (SO)', shortLabel: 'SO', group: 'Bateo', defaultEnabled: false, ratingWeight: -0.7 },
      { key: 'avg', label: 'Promedio de bateo (AVG)', shortLabel: 'AVG', group: 'Bateo', defaultEnabled: true, ratingWeight: 0, derived: true },
      { key: 'ip', label: 'Entradas lanzadas (IP)', shortLabel: 'IP', group: 'Pitcheo', defaultEnabled: false, ratingWeight: 1.2 },
      { key: 'h_permitidos', label: 'Hits permitidos', shortLabel: 'HP', group: 'Pitcheo', defaultEnabled: false, ratingWeight: -0.4 },
      { key: 'er', label: 'Carreras limpias (ER)', shortLabel: 'ER', group: 'Pitcheo', defaultEnabled: false, ratingWeight: -1.3 },
      { key: 'k', label: 'Ponches recetados (K)', shortLabel: 'K', group: 'Pitcheo', defaultEnabled: false, ratingWeight: 1.6 },
      { key: 'w', label: 'Juegos ganados (W)', shortLabel: 'W', group: 'Pitcheo', defaultEnabled: false, ratingWeight: 3.0 },
      { key: 'l', label: 'Juegos perdidos (L)', shortLabel: 'L', group: 'Pitcheo', defaultEnabled: false, ratingWeight: -1.0 },
      { key: 'era', label: 'Efectividad (ERA)', shortLabel: 'ERA', group: 'Pitcheo', defaultEnabled: false, ratingWeight: 0, derived: true },
    ],
    desempateDefault: ['pct_victorias', 'dominio_directo', 'diferencia_carreras', 'carreras_favor'],
  },
  {
    clave: 'futbol_soccer',
    nombre: 'Fútbol Soccer',
    descripcion: 'Fútbol 11, 9, 8, 7, 6, Fútbol Rápido con barda, Futsal y Fútbol Playa.',
    etiquetaEspacioDefault: 'Campo',
    etiquetaOficial: 'Árbitro',
    modalidades: [
      { clave: 'futbol_11', nombre: 'Fútbol 11', jugadoresPorEquipo: 11 },
      { clave: 'futbol_9', nombre: 'Fútbol 9', jugadoresPorEquipo: 9 },
      { clave: 'futbol_8', nombre: 'Fútbol 8', jugadoresPorEquipo: 8 },
      { clave: 'futbol_7', nombre: 'Fútbol 7', jugadoresPorEquipo: 7 },
      { clave: 'futbol_6', nombre: 'Fútbol 6', jugadoresPorEquipo: 6 },
      { clave: 'futbol_rapido', nombre: 'Fútbol Rápido (barda)', jugadoresPorEquipo: 6, etiquetaEspacioOverride: 'Cancha' },
      { clave: 'futsal', nombre: 'Fútbol Sala (Futsal)', jugadoresPorEquipo: 5, etiquetaEspacioOverride: 'Cancha' },
      { clave: 'futbol_playa', nombre: 'Fútbol Playa', jugadoresPorEquipo: 5, etiquetaEspacioOverride: 'Cancha' },
    ],
    estadisticasDisponibles: [
      { key: 'goles', label: 'Goles', shortLabel: 'GOL', group: 'Ofensiva', defaultEnabled: true, ratingWeight: 4.0 },
      { key: 'penales', label: 'Goles de penal', shortLabel: 'PEN', group: 'Ofensiva', defaultEnabled: false, ratingWeight: 1.5 },
      { key: 'asistencias', label: 'Asistencias', shortLabel: 'ASI', group: 'Ofensiva', defaultEnabled: true, ratingWeight: 2.8 },
      { key: 'autogoles', label: 'Autogoles', shortLabel: 'AG', group: 'Disciplina', defaultEnabled: false, ratingWeight: -2.0 },
      { key: 'amarillas', label: 'Tarjetas amarillas', shortLabel: 'TA', group: 'Disciplina', defaultEnabled: true, ratingWeight: -0.8 },
      { key: 'rojas', label: 'Tarjetas rojas', shortLabel: 'TR', group: 'Disciplina', defaultEnabled: true, ratingWeight: -3.0 },
      { key: 'faltas', label: 'Faltas cometidas', shortLabel: 'FAL', group: 'Disciplina', defaultEnabled: false, ratingWeight: -0.2 },
      { key: 'atajadas', label: 'Atajadas (Portero)', shortLabel: 'ATJ', group: 'Portería', defaultEnabled: false, ratingWeight: 1.5 },
      { key: 'porteria_cero', label: 'Portería en cero', shortLabel: 'CS', group: 'Portería', defaultEnabled: false, ratingWeight: 3.5 },
      { key: 'mvp', label: 'MVP del partido', shortLabel: 'MVP', group: 'Reconocimiento', defaultEnabled: true, ratingWeight: 3.0 },
    ],
    desempateDefault: ['puntos', 'diferencia_goles', 'goles_favor', 'dominio_directo'],
  },
  {
    clave: 'voleibol',
    nombre: 'Vóleibol',
    descripcion: 'Vóleibol de Sala 6v6, Playa 2v2, Cuartetas 4v4, Tercias 3v3 y Minivóley / Cachibol.',
    etiquetaEspacioDefault: 'Cancha',
    etiquetaOficial: 'Árbitro',
    modalidades: [
      { clave: 'voleibol_sala_6v6', nombre: 'Vóleibol de Sala (6v6)', jugadoresPorEquipo: 6, etiquetaEspacioOverride: 'Cancha' },
      { clave: 'voleibol_playa_2v2', nombre: 'Vóleibol de Playa (2v2)', jugadoresPorEquipo: 2, etiquetaEspacioOverride: 'Cancha' },
      { clave: 'voleibol_cuartetas_4v4', nombre: 'Cuartetas (4v4)', jugadoresPorEquipo: 4, etiquetaEspacioOverride: 'Cancha' },
      { clave: 'voleibol_tercias_3v3', nombre: 'Tercias (3v3)', jugadoresPorEquipo: 3, etiquetaEspacioOverride: 'Cancha' },
      { clave: 'minivoley_cachibol', nombre: 'Minivóley / Cachibol', jugadoresPorEquipo: 6, etiquetaEspacioOverride: 'Cancha' },
    ],
    estadisticasDisponibles: [
      { key: 'puntos_totales', label: 'Puntos totales', shortLabel: 'PTS', group: 'Anotación', defaultEnabled: true, ratingWeight: 1.6 },
      { key: 'kills', label: 'Remates efectivos (Kills)', shortLabel: 'KIL', group: 'Ataque', defaultEnabled: true, ratingWeight: 2.4 },
      { key: 'aces', label: 'Saques directos (Aces)', shortLabel: 'ACE', group: 'Saque', defaultEnabled: true, ratingWeight: 2.6 },
      { key: 'bloqueos', label: 'Bloqueos', shortLabel: 'BLQ', group: 'Defensa', defaultEnabled: true, ratingWeight: 2.5 },
      { key: 'errores_saque_recepcion', label: 'Errores saque/recepción', shortLabel: 'ERR', group: 'Errores', defaultEnabled: false, ratingWeight: -1.2 },
      { key: 'asistencias', label: 'Asistencias / Colocaciones', shortLabel: 'COL', group: 'Armado', defaultEnabled: true, ratingWeight: 1.8 },
      { key: 'digs', label: 'Defensas (Digs)', shortLabel: 'DIG', group: 'Defensa', defaultEnabled: false, ratingWeight: 1.5 },
    ],
    desempateDefault: ['puntos', 'cociente_sets', 'cociente_puntos', 'dominio_directo'],
  },
  {
    clave: 'flag_football',
    nombre: 'Flag Football (Tocho Bandera)',
    descripcion: 'Modalidades 5v5, 7v7, 8v8 (con o sin bloqueo configurable), 4v4 y 9v9.',
    etiquetaEspacioDefault: 'Campo',
    etiquetaOficial: 'Oficial / Referee',
    modalidades: [
      { clave: 'flag_5v5', nombre: 'Flag Football 5v5', jugadoresPorEquipo: 5 },
      { clave: 'flag_7v7', nombre: 'Flag Football 7v7', jugadoresPorEquipo: 7 },
      { clave: 'flag_8v8', nombre: 'Flag Football 8v8 (bloqueo configurable)', jugadoresPorEquipo: 8, reglasDefault: { permiteBloqueo: false } },
      { clave: 'flag_4v4', nombre: 'Flag Football 4v4', jugadoresPorEquipo: 4 },
      { clave: 'flag_9v9', nombre: 'Flag Football 9v9', jugadoresPorEquipo: 9 },
    ],
    estadisticasDisponibles: [
      { key: 'pases_completos', label: 'Pases completos', shortLabel: 'CMP', group: 'Pase', defaultEnabled: true, ratingWeight: 0.7 },
      { key: 'pases_intentos', label: 'Intentos de pase', shortLabel: 'INTP', group: 'Pase', defaultEnabled: false, ratingWeight: 0.05 },
      { key: 'yardas_pase', label: 'Yardas por pase', shortLabel: 'YDS', group: 'Pase', defaultEnabled: false, ratingWeight: 0.06 },
      { key: 'td_pase', label: 'TD por pase', shortLabel: 'TDP', group: 'Anotación', defaultEnabled: true, ratingWeight: 4.0 },
      { key: 'td_carrera', label: 'TD por carrera', shortLabel: 'TDC', group: 'Anotación', defaultEnabled: true, ratingWeight: 4.2 },
      { key: 'td_recepcion', label: 'TD por recepción', shortLabel: 'TDR', group: 'Anotación', defaultEnabled: true, ratingWeight: 4.2 },
      { key: 'td_defensivo', label: 'TD defensivo (Pick-6)', shortLabel: 'TDD', group: 'Defensa', defaultEnabled: true, ratingWeight: 5.0 },
      { key: 'conv_1pt', label: 'Conversiones 1 pt', shortLabel: '1PT', group: 'Anotación', defaultEnabled: true, ratingWeight: 1.2 },
      { key: 'conv_2pt', label: 'Conversiones 2 pts', shortLabel: '2PT', group: 'Anotación', defaultEnabled: true, ratingWeight: 2.0 },
      { key: 'recepciones', label: 'Recepciones', shortLabel: 'REC', group: 'Recepción', defaultEnabled: true, ratingWeight: 1.5 },
      { key: 'intercepciones', label: 'Intercepciones (INT)', shortLabel: 'INT', group: 'Defensa', defaultEnabled: true, ratingWeight: 3.8 },
      { key: 'sacks', label: 'Sacks', shortLabel: 'SCK', group: 'Defensa', defaultEnabled: true, ratingWeight: 3.0 },
      { key: 'banderas_quitadas', label: 'Tacleos / Banderas quitadas', shortLabel: 'FLG', group: 'Defensa', defaultEnabled: true, ratingWeight: 1.2 },
      { key: 'pases_defendidos', label: 'Pases defendidos', shortLabel: 'PD', group: 'Defensa', defaultEnabled: false, ratingWeight: 1.6 },
    ],
    desempateDefault: ['pct_victorias', 'dominio_directo', 'diferencia_puntos', 'puntos_favor'],
  },
];

export function getSportCatalogItem(sportKey: string): SportCatalogItem | undefined {
  return SPORTS_CATALOG.find((s) => s.clave === sportKey);
}

/**
 * Resolves the adaptive space label ("Diamante / Campo", "Campo", or "Cancha")
 * based on sport and optional modality override (e.g. Baseball5 -> Cancha, Futsal -> Cancha).
 */
export function getAdaptiveSpaceLabel(sportKey: string, modalityKey?: string | null): SpaceLabel {
  const sport = getSportCatalogItem(sportKey);
  if (!sport) return 'Campo';
  if (modalityKey) {
    const mod = sport.modalidades.find((m) => m.clave === modalityKey);
    if (mod?.etiquetaEspacioOverride) return mod.etiquetaEspacioOverride;
  }
  return sport.etiquetaEspacioDefault;
}

export function getAdaptiveOfficialLabel(sportKey: string): OfficialLabel {
  const sport = getSportCatalogItem(sportKey);
  return sport?.etiquetaOficial ?? 'Árbitro';
}

export function getDefaultEnabledStats(sportKey: string): Record<string, boolean> {
  const sport = getSportCatalogItem(sportKey);
  if (!sport) return {};
  return Object.fromEntries(sport.estadisticasDisponibles.map((s) => [s.key, s.defaultEnabled]));
}
