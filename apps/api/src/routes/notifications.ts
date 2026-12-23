import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../lib/auth-guard.js';

export async function notificationsRoutes(app: FastifyInstance) {
  app.get('/api/notifications', { preHandler: [authenticate] }, async (req) => {
    const list = await prisma.notificacion.findMany({
      where: { usuarioId: req.authUser!.sub },
      orderBy: { creadoEn: 'desc' },
      take: 60,
    });
    return { notificaciones: list };
  });

  app.post('/api/notifications/:id/read', { preHandler: [authenticate] }, async (req) => {
    const { id } = req.params as { id: string };
    await prisma.notificacion.updateMany({
      where: { id, usuarioId: req.authUser!.sub },
      data: { leida: true },
    });
    return { ok: true };
  });

  app.post('/api/notifications/read-all', { preHandler: [authenticate] }, async (req) => {
    await prisma.notificacion.updateMany({
      where: { usuarioId: req.authUser!.sub, leida: false },
      data: { leida: true },
    });
    return { ok: true };
  });
}
