import crypto from 'node:crypto';
import { env } from '../config.js';
import { prisma } from '../lib/prisma.js';

export async function isMercadoPagoEnabled(): Promise<boolean> {
  const config = await prisma.configuracionPlataforma.findUnique({ where: { id: 'singleton' } });
  // Must be enabled BOTH in platform configuration AND via env/feature flag (disabled by default)
  return Boolean((config?.mercadopagoEnabled ?? false) || env.mercadopagoEnabled);
}

export interface MercadoPagoCheckoutResult {
  enabled: boolean;
  preferenceId?: string;
  initPoint?: string;
  message: string;
}

/**
 * Modular Mercado Pago checkout preference creator.
 * Disabled by default (`MERCADOPAGO_ENABLED=false`) so organizations use manual super_admin activation.
 */
export async function createMercadoPagoPreference(params: {
  organizacionId: string;
  organizacionFolio: string;
  planId: string;
  planNombre: string;
  precioMxn: number;
  payerEmail: string;
}): Promise<MercadoPagoCheckoutResult> {
  const enabled = await isMercadoPagoEnabled();
  if (!enabled) {
    return {
      enabled: false,
      message:
        'Mercado Pago está desactivado en la configuración actual. Solicita activación manual de pago con el super_admin.',
    };
  }

  if (!env.mercadopagoAccessToken) {
    return {
      enabled: false,
      message: 'Falta configurar MERCADOPAGO_ACCESS_TOKEN en apps/api/.env.',
    };
  }

  const externalReference = `${params.organizacionId}:${params.planId}:${Date.now()}`;
  const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.mercadopagoAccessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      items: [
        {
          title: `${env.appBrandName} — ${params.planNombre} (${params.organizacionFolio})`,
          quantity: 1,
          currency_id: 'MXN',
          unit_price: params.precioMxn,
        },
      ],
      payer: { email: params.payerEmail },
      external_reference: externalReference,
    }),
  });

  if (!response.ok) {
    return {
      enabled: true,
      message: `Error al generar preferencia en Mercado Pago (HTTP ${response.status}).`,
    };
  }

  const json = (await response.json()) as { id?: string; init_point?: string };
  return {
    enabled: true,
    preferenceId: json.id,
    initPoint: json.init_point,
    message: 'Preferencia de pago generada correctamente.',
  };
}

export function verifyMercadoPagoWebhookSignature(rawBody: string, signatureHeader?: string): boolean {
  if (!env.mercadopagoWebhookSecret) return false;
  if (!signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', env.mercadopagoWebhookSecret)
    .update(rawBody)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signatureHeader));
}
