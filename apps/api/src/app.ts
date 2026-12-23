import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import websocket from '@fastify/websocket';
import { APP_BRAND_NAME } from '@rostersport/shared';
import { env } from './config.js';
import { verifyAccessToken } from './lib/jwt.js';
import { registerWsClient } from './lib/ws.js';
import { authRoutes } from './routes/auth.js';
import { publicRoutes } from './routes/public.js';
import { superAdminRoutes } from './routes/super-admin.js';
import { organizationsRoutes } from './routes/organizations.js';
import { teamsRoutes } from './routes/teams.js';
import { playersRoutes } from './routes/players.js';
import { officialsRoutes } from './routes/officials.js';
import { filesRoutes } from './routes/files.js';
import { notificationsRoutes } from './routes/notifications.js';

export async function buildApp() {
  const app = Fastify({
    logger: env.nodeEnv === 'development',
  });

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, {
    origin: true,
    credentials: true,
  });
  await app.register(multipart, {
    limits: { fileSize: 8 * 1024 * 1024, files: 4 },
  });
  await app.register(websocket);

  await app.register(swagger, {
    openapi: {
      info: {
        title: `${APP_BRAND_NAME} API`,
        description:
          'Plataforma Multi-Deporte de Registro, Gestión de Torneos, Control de Jugadores (CURP/EXT-), Credenciales QR/CR80 y Cobros con Abonos Parciales.',
        version: '1.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
  });

  // Real-time WebSocket endpoint for alerts & live match updates
  app.get('/ws', { websocket: true }, (socket, req) => {
    const query = req.query as { token?: string; torneoId?: string };
    let userId: string | undefined;
    if (query.token) {
      try {
        userId = verifyAccessToken(query.token).sub;
      } catch {
        // anonymous tournament watcher
      }
    }
    registerWsClient({ socket, userId, torneoId: query.torneoId });
    socket.send(JSON.stringify({ event: 'connected', brand: APP_BRAND_NAME }));
  });

  await app.register(publicRoutes);
  await app.register(authRoutes);
  await app.register(filesRoutes);
  await app.register(notificationsRoutes);
  await app.register(superAdminRoutes);
  await app.register(organizationsRoutes);
  await app.register(teamsRoutes);
  await app.register(playersRoutes);
  await app.register(officialsRoutes);

  app.setErrorHandler((err, _req, reply) => {
    const errorObj = err as { statusCode?: number; message?: string };
    const status = errorObj.statusCode ?? 500;
    const message =
      status >= 500 && env.nodeEnv === 'production'
        ? 'Error interno del servidor.'
        : errorObj.message ?? 'Error inesperado.';
    return reply.status(status).send({ error: message });
  });

  return app;
}
