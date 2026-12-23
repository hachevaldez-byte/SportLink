/**
 * Official Mexican CURP validation, normalization, synthetic EXT- ID generation
 * for foreign/no-CURP players, name similarity duplicate detection, and privacy masking.
 */

const VALID_STATE_CODES = new Set([
  'AS', 'BC', 'BS', 'CC', 'CL', 'CM', 'CS', 'CH', 'DF', 'DG',
  'GT', 'GR', 'HG', 'JC', 'MC', 'MN', 'MS', 'NT', 'NL', 'OC',
  'PL', 'QT', 'QR', 'SP', 'SL', 'SR', 'TC', 'TS', 'TL', 'VZ',
  'YN', 'ZS', 'NE',
]);

const CURP_REGEX = /^[A-Z][AEIOUX][A-Z]{2}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[HM](AS|BC|BS|CC|CL|CM|CS|CH|DF|DG|GT|GR|HG|JC|MC|MN|MS|NT|NL|OC|PL|QT|QR|SP|SL|SR|TC|TS|TL|VZ|YN|ZS|NE)[B-DF-HJ-NP-TV-Z]{3}[0-9A-Z]\d$/;

export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function normalizeCurp(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export interface CurpValidationResult {
  valid: boolean;
  normalized: string;
  errors: string[];
  extracted?: {
    yy: string;
    mm: string;
    dd: string;
    sex: 'M' | 'F'; // M = masculino (H in CURP), F = femenino (M in CURP)
    stateCode: string;
  };
}

/**
 * Validates Mexican CURP structure (18 chars), calendar date validity,
 * and optional consistency with birthDate (YYYY-MM-DD) and sex ('M' | 'F').
 */
export function validateCurp(
  rawCurp: string,
  expected?: { fechaNacimiento?: string | Date; sexo?: 'M' | 'F' }
): CurpValidationResult {
  const normalized = normalizeCurp(rawCurp);
  const errors: string[] = [];

  if (normalized.length !== 18) {
    errors.push('La CURP debe tener exactamente 18 caracteres.');
    return { valid: false, normalized, errors };
  }

  if (!CURP_REGEX.test(normalized)) {
    errors.push('La estructura de la CURP no coincide con el formato oficial de RENAPO.');
    return { valid: false, normalized, errors };
  }

  const yy = normalized.slice(4, 6);
  const mm = normalized.slice(6, 8);
  const dd = normalized.slice(8, 10);
  const curpSexChar = normalized[10]; // H = Hombre (M), M = Mujer (F)
  const stateCode = normalized.slice(11, 13);

  if (!VALID_STATE_CODES.has(stateCode)) {
    errors.push(`Entidad federativa inválida en CURP (${stateCode}).`);
  }

  const mappedSex: 'M' | 'F' = curpSexChar === 'H' ? 'M' : 'F';

  // Validate calendar month/day
  const monthNum = Number(mm);
  const dayNum = Number(dd);
  const maxDaysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][monthNum - 1] ?? 31;
  if (dayNum < 1 || dayNum > maxDaysInMonth) {
    errors.push('La fecha codificada en la CURP no es válida.');
  }

  if (expected?.fechaNacimiento) {
    const d =
      typeof expected.fechaNacimiento === 'string'
        ? parseIsoDateParts(expected.fechaNacimiento)
        : {
            year: expected.fechaNacimiento.getUTCFullYear(),
            month: expected.fechaNacimiento.getUTCMonth() + 1,
            day: expected.fechaNacimiento.getUTCDate(),
          };

    if (d) {
      const expYY = String(d.year).slice(-2);
      const expMM = String(d.month).padStart(2, '0');
      const expDD = String(d.day).padStart(2, '0');
      if (yy !== expYY || mm !== expMM || dd !== expDD) {
        errors.push('La fecha de nacimiento no coincide con la codificada en la CURP.');
      }
      // Check century digit rule: 0-9 for 1900-1999, A-Z for >= 2000
      const centuryChar = normalized[16];
      if (d.year >= 2000 && /^[0-9]$/.test(centuryChar)) {
        errors.push('Para nacidos a partir del año 2000, la posición 17 de la CURP debe ser una letra (A-Z).');
      } else if (d.year < 2000 && /^[A-Z]$/.test(centuryChar)) {
        errors.push('Para nacidos antes del año 2000, la posición 17 de la CURP debe ser un dígito (0-9).');
      }
    }
  }

  if (expected?.sexo && expected.sexo !== mappedSex) {
    errors.push('El sexo capturado no coincide con el sexo indicado en la CURP.');
  }

  return {
    valid: errors.length === 0,
    normalized,
    errors,
    extracted: { yy, mm, dd, sex: mappedSex, stateCode },
  };
}

function parseIsoDateParts(iso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

/**
 * Pure deterministic SHA-256 implementation (works identically in Node, Browser, React Native)
 * so EXT- synthetic codes are 100% reproducible across every workspace.
 */
function sha256Hex(ascii: string): string {
  const utf8 = unescape(encodeURIComponent(ascii));
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const maxWord = 0x100000000;
  const words: number[] = [];
  const bitLength = utf8.length * 8;

  const hash: number[] = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const k: number[] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  for (let i = 0; i < utf8.length; i++) {
    words[i >> 2] = (words[i >> 2] ?? 0) | (utf8.charCodeAt(i) << ((3 - (i % 4)) * 8));
  }
  words[utf8.length >> 2] = (words[utf8.length >> 2] ?? 0) | (0x80 << ((3 - (utf8.length % 4)) * 8));
  words[(((utf8.length + 8) >> 6) << 4) + 15] = bitLength;

  const w = new Array<number>(64);
  for (let j = 0; j < words.length; j += 16) {
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i++) {
      if (i < 16) {
        w[i] = words[j + i] ?? 0;
      } else {
        const s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + k[i] + w[i]) | 0;
      const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }
    hash[0] = (hash[0] + a) | 0;
    hash[1] = (hash[1] + b) | 0;
    hash[2] = (hash[2] + c) | 0;
    hash[3] = (hash[3] + d) | 0;
    hash[4] = (hash[4] + e) | 0;
    hash[5] = (hash[5] + f) | 0;
    hash[6] = (hash[6] + g) | 0;
    hash[7] = (hash[7] + h) | 0;
  }

  return hash
    .map((val) => ((val < 0 ? val + maxWord : val)).toString(16).padStart(8, '0'))
    .join('')
    .toUpperCase();
}

/**
 * Generates deterministic synthetic identifier with EXT- prefix for foreign / no-CURP players.
 */
export function generateSyntheticExtCode(params: {
  nombreCompleto: string;
  fechaNacimiento: string; // YYYY-MM-DD
  sexo: 'M' | 'F';
  paisOrigen: string;
}): string {
  const normName = normalizeText(params.nombreCompleto);
  const normDate = params.fechaNacimiento.slice(0, 10);
  const normSex = params.sexo.toUpperCase();
  const normCountry = normalizeText(params.paisOrigen || 'DESCONOCIDO');
  const seed = `${normName}|${normDate}|${normSex}|${normCountry}`;
  const digest = sha256Hex(seed).slice(0, 14);
  return `EXT-${digest}`;
}

/**
 * Computes normalized Levenshtein similarity [0..1] between two player names
 * to trigger duplicate review alerts for players without CURP.
 */
export function nameSimilarity(a: string, b: string): number {
  const s1 = normalizeText(a);
  const s2 = normalizeText(b);
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;

  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  const maxLen = Math.max(m, n);
  return Number((1 - dp[m][n] / maxLen).toFixed(4));
}

export function maskCurp(curp?: string | null): string {
  if (!curp) return 'SIN CURP';
  const clean = curp.trim();
  if (clean.length < 8) return '****';
  return `${clean.slice(0, 4)}**********${clean.slice(-4)}`;
}

export function maskPhone(phone?: string | null): string {
  if (!phone) return '****';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `******${digits.slice(-4)}`;
}

export function toInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return fullName.trim();
  return `${parts[0]} ${parts
    .slice(1)
    .map((p) => `${p[0]?.toUpperCase() ?? ''}.`)
    .join(' ')}`;
}
