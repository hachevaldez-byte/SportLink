import { prisma } from '../lib/prisma.js';
import { broadcastToUser } from '../lib/ws.js';

export interface NotifyParams {
  usuarioId: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  data?: Record<string, unknown>;
}

/**
 * Persists an in-app notification in PostgreSQL, broadcasts over WebSocket,
 * and dispatches Expo Push Notifications if the user has active mobile push tokens.
 */
export async function sendNotification(params: NotifyParams) {
  const created = await prisma.notificacion.create({
    data: {
      usuarioId: params.usuarioId,
      tipo: params.tipo,
      titulo: params.titulo,
      mensaje: params.mensaje,
      dataJson: (params.data ?? {}) as object,
    },
  });

  broadcastToUser(params.usuarioId, 'notification', created);

  // Fire-and-forget Expo Push dispatch (never fails the primary business operation)
  const tokens = await prisma.pushToken.findMany({
    where: { usuarioId: params.usuarioId, activo: true },
  });

  const expoTokens = tokens
    .map((t) => t.token)
    .filter((t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken['));

  if (expoTokens.length > 0 && process.env.NODE_ENV !== 'test') {
    const messages = expoTokens.map((to) => ({
      to,
      sound: 'default',
      title: params.titulo,
      body: params.mensaje,
      data: { ...(params.data ?? {}), tipo: params.tipo, notificationId: created.id },
    }));

    fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    }).catch(() => undefined);
  }

  return created;
}

export async function notifyMany(userIds: string[], params: Omit<NotifyParams, 'usuarioId'>) {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  await Promise.all(uniqueIds.map((usuarioId) => sendNotification({ ...params, usuarioId })));
}
