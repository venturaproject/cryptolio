import { OperationsError } from './operations.error';
import type { OperationRecord } from './ports/operations.repository';
import type { OperationsActor } from './operations.use-cases';

export type OperationAction = 'downloadPdf' | 'sendEmail';

/**
 * Application authorization policy for operation actions.
 * The policy is deliberately action-based; a broad admin role is not a blanket
 * permission for every operation capability.
 */
export class OperationAuthorization {
  assertCan(
    actor: OperationsActor,
    operation: OperationRecord | null,
    action: OperationAction,
  ): asserts operation is OperationRecord {
    if (!operation) throw new OperationsError('OPERATION_NOT_FOUND', 404);

    const isOwner = operation.ownerId === actor.id;
    const isExplicitlyAllowedAdminAction = action === 'sendEmail' && actor.isAdmin;
    if (!isOwner && !isExplicitlyAllowedAdminAction) {
      throw new OperationsError('OPERATION_NOT_FOUND', 404);
    }
  }
}
