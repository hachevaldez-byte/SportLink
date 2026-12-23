export type Rama = 'varonil' | 'femenil' | 'mixto';
export type ReglaEdadTipo = 'libre' | 'rango_anos' | 'rango_fechas';

export interface CategoryEligibilityRule {
  rama: Rama;
  reglaEdadTipo: ReglaEdadTipo;
  anoMin?: number | null;
  anoMax?: number | null;
  fechaNacimientoMin?: string | Date | null;
  fechaNacimientoMax?: string | Date | null;
}

export interface PlayerEligibilityInput {
  fechaNacimiento: string | Date;
  sexo: 'M' | 'F';
}

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
}

function toUtcDateOnly(input: string | Date): Date {
  if (input instanceof Date) {
    return new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()));
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(input.trim());
  if (m) {
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }
  const parsed = new Date(input);
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

/**
 * Evaluates whether a player meets a category's branch (rama) and age/date rules.
 */
export function evaluatePlayerEligibility(
  player: PlayerEligibilityInput,
  rule: CategoryEligibilityRule
): EligibilityResult {
  const reasons: string[] = [];

  if (rule.rama === 'varonil' && player.sexo !== 'M') {
    reasons.push('La categoría es rama varonil.');
  } else if (rule.rama === 'femenil' && player.sexo !== 'F') {
    reasons.push('La categoría es rama femenil.');
  }

  const birthDate = toUtcDateOnly(player.fechaNacimiento);
  const birthYear = birthDate.getUTCFullYear();

  if (rule.reglaEdadTipo === 'rango_anos') {
    if (rule.anoMin != null && birthYear < rule.anoMin) {
      reasons.push(`Año de nacimiento (${birthYear}) menor al mínimo permitido (${rule.anoMin}).`);
    }
    if (rule.anoMax != null && birthYear > rule.anoMax) {
      reasons.push(`Año de nacimiento (${birthYear}) mayor al máximo permitido (${rule.anoMax}).`);
    }
  } else if (rule.reglaEdadTipo === 'rango_fechas') {
    if (rule.fechaNacimientoMin) {
      const minDate = toUtcDateOnly(rule.fechaNacimientoMin);
      if (birthDate < minDate) {
        reasons.push(`Fecha de nacimiento anterior al límite mínimo (${minDate.toISOString().slice(0, 10)}).`);
      }
    }
    if (rule.fechaNacimientoMax) {
      const maxDate = toUtcDateOnly(rule.fechaNacimientoMax);
      if (birthDate > maxDate) {
        reasons.push(`Fecha de nacimiento posterior al límite máximo (${maxDate.toISOString().slice(0, 10)}).`);
      }
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
  };
}

/**
 * Computes exact age in completed years at a given reference date (defaults to today).
 */
export function calculateAgeYears(birthDateInput: string | Date, referenceDate: Date = new Date()): number {
  const birth = toUtcDateOnly(birthDateInput);
  const refYear = referenceDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth();
  const refDay = referenceDate.getUTCDate();

  let age = refYear - birth.getUTCFullYear();
  if (
    refMonth < birth.getUTCMonth() ||
    (refMonth === birth.getUTCMonth() && refDay < birth.getUTCDate())
  ) {
    age -= 1;
  }
  return age;
}

export function isMinorPlayer(birthDateInput: string | Date, referenceDate: Date = new Date()): boolean {
  return calculateAgeYears(birthDateInput, referenceDate) < 18;
}
