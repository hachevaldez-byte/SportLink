import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserRole } from '@rostersport/shared';
import { verifyAccessToken, type AccessTokenPayload } from './jwt.js';
import { prisma } from './prisma.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AccessTokenPayload;
  }
}

export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return reply.status(401).send({ error: 'Token de autenticación requerido.' });
  }
  const token = header.slice(7).trim();
  try {
    req.authUser = verifyAccessToken(token);
  } catch {
    return reply.status(401).send({ error: 'Sesión inválida o expirada.' });
  }
}

export async function optionalAuthenticate(req: FastifyRequest) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return;
  try {
    req.authUser = verifyAccessToken(header.slice(7).trim());
  } catch {
    // ignore invalid optional token
  }
}

export function requireRoles(...roles: UserRole[]) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    await authenticate(req, reply);
    if (reply.sent) return;
    if (!req.authUser || !roles.includes(req.authUser.rol)) {
      return reply.status(403).send({ error: 'No tienes permisos para realizar esta acción.' });
    }
  };
}

/**
 * Computes effective subscription status (PRUEBA | ACTIVA | GRACIA | SOLO_LECTURA | SUSPENDIDA)
 * and throws/returns false if the organization is currently locked to read-only mode.
 */
export async function evaluateOrgSubscription(organizacionId: string) {
  const org = await prisma.organizacion.findUnique({ where: { id: organizacionId } });
  if (!org) return { org: null, canWrite: false, effectiveStatus: 'SUSPENDIDA' as const };

  if (org.estadoSuscripcion === 'SUSPENDIDA') {
    return { org, canWrite: false, effectiveStatus: 'SUSPENDIDA' as const };
  }

  const now = new Date();
  const graceEnd = new Date(org.fechaVencimiento.getTime() + org.diasGracia * 24 * 60 * 60 * 1000);

  let effectiveStatus = org.estadoSuscripcion;
  if (now > graceEnd) {
    effectiveStatus = 'SOLO_LECTURA';
  } else if (now > org.fechaVencimiento) {
    effectiveStatus = 'GRACIA';
  }

  if (effectiveStatus !== org.estadoSuscripcion) {
    await prisma.organizacion.update({
      where: { id: org.id },
      data: { estadoSuscripcion: effectiveStatus },
    });
  }

  const canWrite =
    effectiveStatus === 'PRUEBA' || effectiveStatus === 'ACTIVA' || effectiveStatus === 'GRACIA';

  return { org, canWrite, effectiveStatus };
}
