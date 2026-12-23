export type ChargeStatus = 'PENDIENTE' | 'PARCIAL' | 'LIQUIDADO' | 'CANCELADO';

export interface AbonoEntry {
  monto: number;
}

export interface ChargeBalanceSummary {
  montoTotal: number;
  totalAbonado: number;
  saldoPendiente: number;
  estado: ChargeStatus;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Pure calculation of paid amount, pending balance, and status from a list of partial payments (abonos).
 */
export function calculateChargeBalance(
  montoTotal: number,
  abonos: AbonoEntry[],
  cancelled = false
): ChargeBalanceSummary {
  const total = roundMoney(Math.max(0, montoTotal));
  const totalAbonado = roundMoney(
    abonos.reduce((acc, a) => acc + Math.max(0, Number(a.monto) || 0), 0)
  );
  const saldoPendiente = roundMoney(Math.max(0, total - totalAbonado));

  let estado: ChargeStatus;
  if (cancelled) {
    estado = 'CANCELADO';
  } else if (total > 0 && saldoPendiente <= 0) {
    estado = 'LIQUIDADO';
  } else if (totalAbonado > 0 && saldoPendiente > 0) {
    estado = 'PARCIAL';
  } else {
    estado = 'PENDIENTE';
  }

  return {
    montoTotal: total,
    totalAbonado,
    saldoPendiente,
    estado,
  };
}

export function validateNewAbono(
  montoTotal: number,
  existingAbonos: AbonoEntry[],
  newMonto: number,
  cancelled = false
): { valid: boolean; error?: string; nextSummary?: ChargeBalanceSummary } {
  if (cancelled) {
    return { valid: false, error: 'No se pueden registrar abonos en un cargo cancelado.' };
  }
  if (!Number.isFinite(newMonto) || newMonto <= 0) {
    return { valid: false, error: 'El monto del abono debe ser mayor a 0.' };
  }
  const current = calculateChargeBalance(montoTotal, existingAbonos, false);
  if (current.saldoPendiente <= 0) {
    return { valid: false, error: 'Este cargo ya se encuentra liquidado.' };
  }
  const roundedNew = roundMoney(newMonto);
  if (roundedNew > current.saldoPendiente) {
    return {
      valid: false,
      error: `El abono ($${roundedNew.toFixed(2)}) excede el saldo pendiente ($${current.saldoPendiente.toFixed(2)}).`,
    };
  }
  const nextSummary = calculateChargeBalance(montoTotal, [...existingAbonos, { monto: roundedNew }], false);
  return { valid: true, nextSummary };
}

/**
 * Strict rule: A club can ONLY block a player for debt ("ADEUDO") if there is at least one
 * registered charge in the platform with saldoPendiente > 0 for that player in that club.
 */
export function canBlockPlayerForDebt(
  chargesForPlayerInClub: Array<{ estado: ChargeStatus; saldoPendiente: number }>
): { allowed: boolean; totalPendingDebt: number; reason?: string } {
  const activeDebts = chargesForPlayerInClub.filter(
    (c) => c.estado !== 'CANCELADO' && c.saldoPendiente > 0
  );
  const totalPendingDebt = roundMoney(
    activeDebts.reduce((sum, c) => sum + c.saldoPendiente, 0)
  );
  if (totalPendingDebt <= 0) {
    return {
      allowed: false,
      totalPendingDebt: 0,
      reason:
        'No se puede bloquear por adeudo porque no existe ningún cargo registrado en la plataforma con saldo pendiente > 0 para este jugador.',
    };
  }
  return { allowed: true, totalPendingDebt };
}
