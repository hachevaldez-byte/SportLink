import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { requireRoles } from '../lib/auth-guard.js';
import { sendNotification } from '../services/notifications.js';

export async function superAdminRoutes(app: FastifyInstance) {
  const guard = [requireRoles('super_admin')];

  app.get('/api/super-admin/dashboard', { preHandler: guard }, async () => {
    const [config, plans, organizations, sports, disputes, demos] = await Promise.all([
      prisma.configuracionPlataforma.findUnique({ where: { id: 'singleton' } }),
      prisma.planSuscripcion.findMany({ orderBy: { periodoMeses: 'asc' } }),
      prisma.organizacion.findMany({
        include: {
          owner: { select: { id: true, email: true, nombre: true } },
          plan: true,
          pagos: { orderBy: { createdAt: 'desc' }, take: 5 },
          _count: { select: { torneos: true, sedes: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.deporte.findMany({
        include: { modalidades: { orderBy: { nombre: 'asc' } } },
        orderBy: { nombre: 'asc' },
      }),
      prisma.disputaBloqueo.findMany({
        include: {
          bloqueo: {
            include: {
              jugador: { select: { id: true, folio: true, nombreCompleto: true } },
              equipo: { select: { id: true, folio: true, nombre: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.solicitudDemo.findMany({ orderBy: { createdAt: 'desc' }, take: 25 }),
    ]);

    return {
      config,
      plans: plans.map((p) => ({ ...p, precioMxn: Number(p.precioMxn) })),
      organizations,
      sports,
      disputes,
      demos,
    };
  });

  app.patch('/api/super-admin/config', { preHandler: guard }, async (req) => {
    const body = (req.body ?? {}) as {
      mercadopagoEnabled?: boolean;
      defaultTrialDays?: number;
      defaultGraceDays?: number;
    };
    const updated = await prisma.configuracionPlataforma.upsert({
      where: { id: 'singleton' },
      update: {
        ...(body.mercadopagoEnabled !== undefined ? { mercadopagoEnabled: body.mercadopagoEnabled } : {}),
        ...(body.defaultTrialDays !== undefined ? { defaultTrialDays: Number(body.defaultTrialDays) } : {}),
        ...(body.defaultGraceDays !== undefined ? { defaultGraceDays: Number(body.defaultGraceDays) } : {}),
      },
      create: {
        id: 'singleton',
        mercadopagoEnabled: Boolean(body.mercadopagoEnabled),
        defaultTrialDays: Number(body.defaultTrialDays ?? 30),
        defaultGraceDays: Number(body.defaultGraceDays ?? 7),
      },
    });
    return { config: updated };
  });

  app.patch('/api/super-admin/plans/:id', { preHandler: guard }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as {
      nombre?: string;
      precioMxn?: number;
      diasPrueba?: number;
      diasGracia?: number;
      activo?: boolean;
    };
    try {
      const updated = await prisma.planSuscripcion.update({
        where: { id },
        data: {
          ...(body.nombre !== undefined ? { nombre: body.nombre } : {}),
          ...(body.precioMxn !== undefined ? { precioMxn: Number(body.precioMxn) } : {}),
          ...(body.diasPrueba !== undefined ? { diasPrueba: Number(body.diasPrueba) } : {}),
          ...(body.diasGracia !== undefined ? { diasGracia: Number(body.diasGracia) } : {}),
          ...(body.activo !== undefined ? { activo: Boolean(body.activo) } : {}),
        },
      });
      return { plan: { ...updated, precioMxn: Number(updated.precioMxn) } };
    } catch {
      return reply.status(404).send({ error: 'Plan no encontrado.' });
    }
  });

  /**
   * Manual subscription payment activation (default flow when Mercado Pago is off).
   */
  app.post('/api/super-admin/organizations/:id/manual-payment', { preHandler: guard }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as {
      planId: string;
      referencia?: string;
      notas?: string;
      montoMxn?: number;
    };

    const [org, plan] = await Promise.all([
      prisma.organizacion.findUnique({ where: { id } }),
      prisma.planSuscripcion.findUnique({ where: { id: body.planId } }),
    ]);
    if (!org) return reply.status(404).send({ error: 'Organización no encontrada.' });
    if (!plan) return reply.status(404).send({ error: 'Plan no encontrado.' });

    const baseDate = org.fechaVencimiento > new Date() ? org.fechaVencimiento : new Date();
    const nextExpiration = new Date(baseDate);
    nextExpiration.setMonth(nextExpiration.getMonth() + plan.periodoMeses);

    const [pago, updatedOrg] = await prisma.$transaction([
      prisma.pagoSuscripcion.create({
        data: {
          organizacionId: org.id,
          planId: plan.id,
          montoMxn: body.montoMxn ?? Number(plan.precioMxn),
          metodo: 'MANUAL',
          referencia: body.referencia ?? 'ACTIVACION-MANUAL',
          notas: body.notas ?? null,
          estado: 'APROBADO',
          registradoPorId: req.authUser!.sub,
          pagadoEn: new Date(),
        },
      }),
      prisma.organizacion.update({
        where: { id: org.id },
        data: {
          planId: plan.id,
          estadoSuscripcion: 'ACTIVA',
          fechaVencimiento: nextExpiration,
          diasGracia: plan.diasGracia,
        },
      }),
    ]);

    await sendNotification({
      usuarioId: org.ownerUserId,
      tipo: 'SUSCRIPCION_ACTIVADA',
      titulo: 'Suscripción activada',
      mensaje: `Tu organización ${org.nombre} (${org.folio}) fue activada con ${plan.nombre} hasta ${nextExpiration.toISOString().slice(0, 10)}.`,
    });

    return { pago, organizacion: updatedOrg };
  });

  app.patch('/api/super-admin/organizations/:id', { preHandler: guard }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as {
      diasGracia?: number;
      estadoSuscripcion?: 'PRUEBA' | 'ACTIVA' | 'GRACIA' | 'SOLO_LECTURA' | 'SUSPENDIDA';
      fechaVencimiento?: string;
    };
    try {
      const updated = await prisma.organizacion.update({
        where: { id },
        data: {
          ...(body.diasGracia !== undefined ? { diasGracia: Number(body.diasGracia) } : {}),
          ...(body.estadoSuscripcion ? { estadoSuscripcion: body.estadoSuscripcion } : {}),
          ...(body.fechaVencimiento ? { fechaVencimiento: new Date(body.fechaVencimiento) } : {}),
        },
      });
      return { organizacion: updated };
    } catch {
      return reply.status(404).send({ error: 'Organización no encontrada.' });
    }
  });

  app.post('/api/super-admin/sports/:sportId/modalities', { preHandler: guard }, async (req, reply) => {
    const { sportId } = req.params as { sportId: string };
    const body = (req.body ?? {}) as {
      clave: string;
      nombre: string;
      jugadoresPorEquipo: number;
      etiquetaEspacioOverride?: string | null;
    };
    if (!body.clave || !body.nombre) {
      return reply.status(400).send({ error: 'clave y nombre requeridos.' });
    }
    const created = await prisma.modalidadDeporte.create({
      data: {
        deporteId: sportId,
        clave: body.clave.trim().toLowerCase(),
        nombre: body.nombre.trim(),
        jugadoresPorEquipo: Number(body.jugadoresPorEquipo || 5),
        etiquetaEspacioOverride: body.etiquetaEspacioOverride ?? null,
      },
    });
    return reply.status(201).send({ modalidad: created });
  });

  /**
   * Audited super_admin intervention on player block disputes (lift or uphold block).
   */
  app.post('/api/super-admin/disputes/:id/resolve', { preHandler: guard }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as {
      decision: 'LEVANTAR_BLOQUEO' | 'MANTENER_BLOQUEO';
      motivo: string;
      evidencia?: string;
    };
    if (!body.motivo || body.motivo.trim().length < 5) {
      return reply.status(400).send({ error: 'Debes documentar el motivo de la resolución auditada.' });
    }

    const dispute = await prisma.disputaBloqueo.findUnique({
      where: { id },
      include: { bloqueo: { include: { jugador: true, equipo: true } } },
    });
    if (!dispute) return reply.status(404).send({ error: 'Disputa no encontrada.' });

    const now = new Date();
    const levantar = body.decision === 'LEVANTAR_BLOQUEO';

    await prisma.$transaction(async (tx) => {
      await tx.disputaBloqueo.update({
        where: { id: dispute.id },
        data: {
          estado: levantar ? 'RESUELTA_LEVANTADO' : 'RESUELTA_MANTENIDO',
          resolucionNota: body.motivo.trim(),
          resueltoPorId: req.authUser!.sub,
          resueltoEn: now,
        },
      });

      if (levantar) {
        await tx.bloqueoJugador.update({
          where: { id: dispute.bloqueoId },
          data: {
            activo: false,
            levantadoPorId: req.authUser!.sub,
            motivoLevantamiento: body.motivo.trim(),
            evidenciaLevantamiento: body.evidencia ?? null,
            levantadoEn: now,
          },
        });

        const remainingActive = await tx.bloqueoJugador.count({
          where: { jugadorId: dispute.bloqueo.jugadorId, activo: true },
        });
        await tx.jugador.update({
          where: { id: dispute.bloqueo.jugadorId },
          data: { bloqueadoGlobal: remainingActive > 0 },
        });
      }
    });

    const notifyTargets = [dispute.bloqueo.equipo.ownerUserId];
    if (dispute.bloqueo.jugador.usuarioId) notifyTargets.push(dispute.bloqueo.jugador.usuarioId);

    for (const uid of notifyTargets) {
      await sendNotification({
        usuarioId: uid,
        tipo: 'DISPUTA_BLOQUEO_RESUELTA',
        titulo: levantar ? 'Bloqueo levantado por administración' : 'Disputa de bloqueo resuelta',
        mensaje: `Resolución de super_admin sobre ${dispute.bloqueo.jugador.folio}: ${body.motivo.trim()}`,
      });
    }

    return { ok: true, decision: body.decision };
  });

  /**
   * Direct super_admin audited block lift even without a prior dispute ticket.
   */
  app.post('/api/super-admin/blocks/:bloqueoId/lift', { preHandler: guard }, async (req, reply) => {
    const { bloqueoId } = req.params as { bloqueoId: string };
    const body = (req.body ?? {}) as { motivo: string; evidencia?: string };
    if (!body.motivo || body.motivo.trim().length < 5) {
      return reply.status(400).send({ error: 'Debes registrar motivo auditado para levantar el bloqueo.' });
    }
    const block = await prisma.bloqueoJugador.findUnique({
      where: { id: bloqueoId },
      include: { jugador: true },
    });
    if (!block) return reply.status(404).send({ error: 'Bloqueo no encontrado.' });

    await prisma.$transaction(async (tx) => {
      await tx.bloqueoJugador.update({
        where: { id: bloqueoId },
        data: {
          activo: false,
          levantadoPorId: req.authUser!.sub,
          motivoLevantamiento: body.motivo.trim(),
          evidenciaLevantamiento: body.evidencia ?? null,
          levantadoEn: new Date(),
        },
      });
      const remaining = await tx.bloqueoJugador.count({
        where: { jugadorId: block.jugadorId, activo: true },
      });
      await tx.jugador.update({
        where: { id: block.jugadorId },
        data: { bloqueadoGlobal: remaining > 0 },
      });
    });

    return { ok: true };
  });
}
