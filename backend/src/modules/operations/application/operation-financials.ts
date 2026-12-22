import type { OperationRecord } from './ports/operations.repository';

export function calculateOperationAmounts(
  operation: Pick<OperationRecord, 'quantity' | 'unitPriceEur' | 'feeEur'>,
  effect: 'BUY' | 'SELL',
) {
  const quantity = Number(operation.quantity);
  const unitPrice = Number(operation.unitPriceEur);
  const fee = Number(operation.feeEur);
  const subtotal = quantity * unitPrice;
  return {
    quantity,
    unitPrice,
    fee,
    subtotal,
    total: subtotal + (effect === 'SELL' ? -fee : fee),
  };
}
