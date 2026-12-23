import crypto from 'node:crypto';

interface Argon2SyncOptions {
  message: string | Buffer;
  nonce: Buffer;
  parallelism: number;
  tagLength: number;
  memory: number;
  passes: number;
}

const cryptoWithArgon2 = crypto as typeof crypto & {
  argon2Sync: (algorithm: 'argon2id', options: Argon2SyncOptions) => Buffer;
};

const DEFAULT_MEMORY = 19456; // 19 MiB (OWASP Argon2id baseline)
const DEFAULT_PASSES = 2;
const DEFAULT_PARALLELISM = 1;
const TAG_LENGTH = 32;

/**
 * Hashes a password with Argon2id (native OpenSSL/Node crypto.argon2Sync)
 * encoded in standard PHC string format.
 */
export function hashPassword(password: string): string {
  const nonce = crypto.randomBytes(16);
  const derived = cryptoWithArgon2.argon2Sync('argon2id', {
    message: password,
    nonce,
    parallelism: DEFAULT_PARALLELISM,
    tagLength: TAG_LENGTH,
    memory: DEFAULT_MEMORY,
    passes: DEFAULT_PASSES,
  });

  return `$argon2id$v=19$m=${DEFAULT_MEMORY},t=${DEFAULT_PASSES},p=${DEFAULT_PARALLELISM}$${nonce.toString('base64')}$${derived.toString('base64')}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[1] !== 'argon2id') {
    return false;
  }

  const paramsPart = parts[3];
  const saltB64 = parts[4];
  const hashB64 = parts[5];

  const paramMap = new Map<string, number>();
  for (const item of paramsPart.split(',')) {
    const [k, v] = item.split('=');
    if (k && v) paramMap.set(k, Number(v));
  }

  const memory = paramMap.get('m') ?? DEFAULT_MEMORY;
  const passes = paramMap.get('t') ?? DEFAULT_PASSES;
  const parallelism = paramMap.get('p') ?? DEFAULT_PARALLELISM;

  const nonce = Buffer.from(saltB64, 'base64');
  const expected = Buffer.from(hashB64, 'base64');

  const actual = cryptoWithArgon2.argon2Sync('argon2id', {
    message: password,
    nonce,
    parallelism,
    tagLength: expected.length,
    memory,
    passes,
  });

  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}
