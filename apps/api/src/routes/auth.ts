import type { FastifyInstance } from 'fastify';
import { loginSchema, registerSchema } from '@rostersport/shared';
import { prisma } from '../lib/prisma.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { hashToken, signAccessToken, signRefreshToken, verifyRefreshToken } from '../lib/jwt.js';
import { nextFolio } from '../lib/folios.js';
import { authenticate } from '../lib/auth-guard.js';

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/register', async (req, reply) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Datos inválidos.', details: parsed.error.flatten() });
    }
    const data = parsed.data;
    const email = data.email.trim().toLowerCase();

    const exists = await prisma.usuario.findUnique({ where: { email } });
    if (exists) {
      return reply.status(409).send({ error: 'Ya existe una cuenta registrada con ese correo.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.usuario.create({
        data: {
          email,
          nombre: data.nombre.trim(),
          passwordHash: hashPassword(data.password),
          rol: data.rol,
        },
      });

      let organizacion = null;
      let equipo = null;

      if (data.rol === 'organizador') {
        const config = await tx.configuracionPlataforma.findUnique({ where: { id: 'singleton' } });
        const trialDays = config?.defaultTrialDays ?? 30;
        const graceDays = config?.defaultGraceDays ?? 7;
        const defaultPlan = await tx.planSuscripcion.findFirst({ where: { codigo: 'MENSUAL' } });
        const folio = await nextFolio('ORG', tx);
        organizacion = await tx.organizacion.create({
          data: {
            folio,
            nombre: (data.organizacionNombre || data.nombre).trim(),
            etiquetaTipo: data.etiquetaTipo ?? 'Liga',
            ownerUserId: user.id,
            planId: defaultPlan?.id,
            estadoSuscripcion: 'PRUEBA',
            fechaInicioPrueba: new Date(),
            fechaVencimiento: new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000),
            diasGracia: graceDays,
          },
        });
      } else if (data.rol === 'equipo') {
        const folio = await nextFolio('EQP', tx);
        equipo = await tx.equipo.create({
          data: {
            folio,
            ownerUserId: user.id,
            nombre: (data.equipoNombre || data.nombre).trim(),
            ciudad: data.ciudad?.trim() || null,
          },
        });
      }

      const accessToken = signAccessToken({
        sub: user.id,
        email: user.email,
        rol: user.rol,
        nombre: user.nombre,
      });
      const refresh = signRefreshToken(user.id);
      await tx.refreshToken.create({
        data: {
          usuarioId: user.id,
          tokenHash: hashToken(refresh.token),
          expiresAt: refresh.expiresAt,
        },
      });

      return { user, organizacion, equipo, accessToken, refreshToken: refresh.token };
    });

    return reply.status(201).send({
      user: {
        id: result.user.id,
        email: result.user.email,
        nombre: result.user.nombre,
        rol: result.user.rol,
      },
      organizacion: result.organizacion,
      equipo: result.equipo,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  });

  app.post('/api/auth/login', async (req, reply) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Credenciales inválidas.' });
    }
    const email = parsed.data.email.trim().toLowerCase();
    const user = await prisma.usuario.findUnique({ where: { email } });
    if (!user || !user.activo || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return reply.status(401).send({ error: 'Correo o contraseña incorrectos.' });
    }

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      rol: user.rol,
      nombre: user.nombre,
    });
    const refresh = signRefreshToken(user.id);

    await prisma.refreshToken.create({
      data: {
        usuarioId: user.id,
        tokenHash: hashToken(refresh.token),
        expiresAt: refresh.expiresAt,
      },
    });

    return {
      user: { id: user.id, email: user.email, nombre: user.nombre, rol: user.rol },
      accessToken,
      refreshToken: refresh.token,
    };
  });

  app.post('/api/auth/refresh', async (req, reply) => {
    const { refreshToken } = (req.body ?? {}) as { refreshToken?: string };
    if (!refreshToken) {
      return reply.status(400).send({ error: 'refreshToken requerido.' });
    }

    try {
      const decoded = verifyRefreshToken(refreshToken);
      const tokenHash = hashToken(refreshToken);
      const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
      if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
        return reply.status(401).send({ error: 'Refresh token inválido o revocado.' });
      }

      const user = await prisma.usuario.findUnique({ where: { id: decoded.sub } });
      if (!user || !user.activo) {
        return reply.status(401).send({ error: 'Usuario inactivo.' });
      }

      // Rotate refresh token
      const nextRefresh = signRefreshToken(user.id);
      await prisma.$transaction([
        prisma.refreshToken.update({
          where: { id: stored.id },
          data: { revokedAt: new Date() },
        }),
        prisma.refreshToken.create({
          data: {
            usuarioId: user.id,
            tokenHash: hashToken(nextRefresh.token),
            expiresAt: nextRefresh.expiresAt,
          },
        }),
      ]);

      const accessToken = signAccessToken({
        sub: user.id,
        email: user.email,
        rol: user.rol,
        nombre: user.nombre,
      });

      return { accessToken, refreshToken: nextRefresh.token };
    } catch {
      return reply.status(401).send({ error: 'Refresh token inválido.' });
    }
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const { refreshToken } = (req.body ?? {}) as { refreshToken?: string };
    if (refreshToken) {
      await prisma.refreshToken
        .updateMany({
          where: { tokenHash: hashToken(refreshToken), revokedAt: null },
          data: { revokedAt: new Date() },
        })
        .catch(() => undefined);
    }
    return reply.send({ ok: true });
  });

  app.get('/api/auth/me', { preHandler: [authenticate] }, async (req, reply) => {
    const userId = req.authUser!.sub;
    const user = await prisma.usuario.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        nombre: true,
        rol: true,
        activo: true,
        organizaciones: {
          select: { id: true, folio: true, nombre: true, etiquetaTipo: true, estadoSuscripcion: true },
        },
        equipos: { select: { id: true, folio: true, nombre: true, logoPath: true } },
        jugador: { select: { id: true, folio: true, nombreCompleto: true, bloqueadoGlobal: true } },
      },
    });
    if (!user) return reply.status(404).send({ error: 'Usuario no encontrado.' });

    const unreadNotifications = await prisma.notificacion.count({
      where: { usuarioId: userId, leida: false },
    });

    return { user, unreadNotifications };
  });

  app.post('/api/auth/push-token', { preHandler: [authenticate] }, async (req, reply) => {
    const { token, plataforma } = (req.body ?? {}) as { token?: string; plataforma?: string };
    if (!token) return reply.status(400).send({ error: 'Token push requerido.' });
    const saved = await prisma.pushToken.upsert({
      where: { token },
      update: { usuarioId: req.authUser!.sub, plataforma: plataforma ?? 'android', activo: true },
      create: { usuarioId: req.authUser!.sub, token, plataforma: plataforma ?? 'android' },
    });
    return { ok: true, pushToken: saved };
  });
}
