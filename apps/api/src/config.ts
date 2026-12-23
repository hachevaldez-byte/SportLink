import 'dotenv/config';
import path from 'node:path';
import { APP_BRAND_NAME } from '@rostersport/shared';

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4001),
  appBrandName: process.env.APP_BRAND_NAME ?? APP_BRAND_NAME,
  databaseUrl: process.env.DATABASE_URL ?? '',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-insecure-access-secret-change-me',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-insecure-refresh-secret-change-me',
  storageDriver: process.env.STORAGE_DRIVER ?? 'local',
  uploadStorageDir: path.resolve(process.cwd(), process.env.UPLOAD_STORAGE_DIR ?? './storage_privado'),
  mercadopagoEnabled: process.env.MERCADOPAGO_ENABLED === 'true',
  mercadopagoAccessToken: process.env.MERCADOPAGO_ACCESS_TOKEN ?? '',
  mercadopagoWebhookSecret: process.env.MERCADOPAGO_WEBHOOK_SECRET ?? '',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
};
