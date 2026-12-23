import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { storageAdapter } from '../lib/storage.js';
import { authenticate } from '../lib/auth-guard.js';

export async function filesRoutes(app: FastifyInstance) {
  app.post('/api/files/upload', { preHandler: [authenticate] }, async (req, reply) => {
    const file = await req.file();
    if (!file) {
      return reply.status(400).send({ error: 'Archivo requerido.' });
    }
    const query = req.query as { folder?: string };
    const folder = ['photos', 'docs', 'logos'].includes(query.folder ?? '')
      ? (query.folder as string)
      : 'docs';

    const buffer = await file.toBuffer();
    if (buffer.length > 8 * 1024 * 1024) {
      return reply.status(413).send({ error: 'El archivo excede el tamaño máximo permitido de 8 MB.' });
    }

    try {
      const stored = await storageAdapter.save({
        folder,
        originalName: file.filename,
        contentType: file.mimetype,
        buffer,
      });
      return reply.status(201).send(stored);
    } catch (err) {
      return reply.status(400).send({ error: (err as Error).message });
    }
  });

  /**
   * Private RBAC-enforced file access.
   * NEVER exposes a player's 2 ID documents (doc1Path/doc2Path) to Team B (non-origin) or unauthorized users.
   */
  app.get('/api/files/*', { preHandler: [authenticate] }, async (req, reply) => {
    const key = (req.params as { '*': string })['*'];
    if (!key) return reply.status(400).send({ error: 'Clave de archivo inválida.' });

    const user = req.authUser!;

    // Check if this file is a protected player ID document
    const playerByDoc = await prisma.jugador.findFirst({
      where: { OR: [{ doc1Path: key }, { doc2Path: key }] },
      include: {
        equipoOrigen: { select: { id: true, ownerUserId: true } },
        categorias: {
          where: { activo: true },
          include: {
            categoriaEquipo: {
              include: {
                torneo: { include: { organizacion: { select: { ownerUserId: true } } } },
              },
            },
          },
        },
      },
    });

    if (playerByDoc) {
      const isSuperAdmin = user.rol === 'super_admin';
      const isSelf = playerByDoc.usuarioId === user.sub;
      const isOriginClubOwner =
        playerByDoc.equipoOrigen?.ownerUserId === user.sub &&
        playerByDoc.origenAceptadoPorEquipo &&
        playerByDoc.origenAceptadoPorJugador;
      const isTournamentOrganizer = playerByDoc.categorias.some(
        (c) => c.categoriaEquipo.torneo?.organizacion.ownerUserId === user.sub
      );

      if (!isSuperAdmin && !isSelf && !isOriginClubOwner && !isTournamentOrganizer) {
        return reply.status(403).send({
          error:
            'Acceso denegado: los documentos de identificación solo son visibles para el equipo origen autorizado, el jugador, el organizador del torneo o super_admin.',
        });
      }
    }

    try {
      const file = await storageAdapter.read(key);
      reply.header('Content-Type', file.contentType);
      reply.header('Cache-Control', 'private, max-age=300');
      return reply.send(file.buffer);
    } catch {
      return reply.status(404).send({ error: 'Archivo no encontrado.' });
    }
  });
}
