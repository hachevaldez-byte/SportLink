import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config.js';

export interface StoredFileMeta {
  key: string;
  contentType: string;
  size: number;
}

export interface StorageAdapter {
  save(params: {
    folder: string;
    originalName: string;
    contentType: string;
    buffer: Buffer;
  }): Promise<StoredFileMeta>;
  read(key: string): Promise<{ buffer: Buffer; contentType: string }>;
  delete(key: string): Promise<void>;
}

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);

function guessContentType(ext: string): string {
  switch (ext.toLowerCase()) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.pdf':
      return 'application/pdf';
    default:
      return 'application/octet-stream';
  }
}

/**
 * Local private filesystem adapter (stored outside any public static directory).
 * Designed behind StorageAdapter so migrating to S3 or Cloudflare R2 requires zero route changes.
 */
export class LocalStorageAdapter implements StorageAdapter {
  constructor(private readonly baseDir: string) {}

  private resolveSafePath(key: string): string {
    const cleaned = key.replace(/\\/g, '/').replace(/^\/+/, '');
    if (cleaned.includes('..')) {
      throw new Error('Ruta de archivo inválida.');
    }
    const target = path.resolve(this.baseDir, cleaned);
    if (!target.startsWith(path.resolve(this.baseDir))) {
      throw new Error('Acceso fuera del directorio privado denegado.');
    }
    return target;
  }

  async save(params: {
    folder: string;
    originalName: string;
    contentType: string;
    buffer: Buffer;
  }): Promise<StoredFileMeta> {
    const ext = path.extname(params.originalName || '').toLowerCase() || '.bin';
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new Error(`Formato de archivo no permitido (${ext}). Solo JPG, PNG, WEBP o PDF.`);
    }
    const safeFolder = params.folder.replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    const key = `${safeFolder}/${fileName}`;
    const absPath = this.resolveSafePath(key);

    await fs.mkdir(path.dirname(absPath), { recursive: true });
    await fs.writeFile(absPath, params.buffer);

    return {
      key,
      contentType: params.contentType || guessContentType(ext),
      size: params.buffer.length,
    };
  }

  async read(key: string): Promise<{ buffer: Buffer; contentType: string }> {
    const absPath = this.resolveSafePath(key);
    const buffer = await fs.readFile(absPath);
    const ext = path.extname(absPath);
    return { buffer, contentType: guessContentType(ext) };
  }

  async delete(key: string): Promise<void> {
    const absPath = this.resolveSafePath(key);
    await fs.unlink(absPath).catch(() => undefined);
  }
}

export const storageAdapter: StorageAdapter = new LocalStorageAdapter(env.uploadStorageDir);
