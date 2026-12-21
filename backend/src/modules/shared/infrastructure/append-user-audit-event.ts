import { createHash, randomUUID } from 'node:crypto';
import type { EntityManager } from 'typeorm';
import { UserAuditEvent } from '../../user-audit.entity';

export type UserAuditInput = {
  subjectUserId: string;
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  details?: Record<string, unknown>;
};

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export async function appendUserAuditEvent(manager: EntityManager, input: UserAuditInput) {
  // The subject row is the per-user mutex, serializing concurrent appends in the chain.
  await manager.query('SELECT id FROM app_users WHERE id = $1 FOR UPDATE', [input.subjectUserId]);
  const repository = manager.getRepository(UserAuditEvent);
  const previous = await repository.findOne({
    where: { subjectUserId: input.subjectUserId },
    order: { createdAt: 'DESC', auditId: 'DESC' },
    select: { eventHash: true },
  });
  const auditId = randomUUID();
  const createdAt = new Date();
  const normalized = {
    auditId,
    subjectUserId: input.subjectUserId,
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId ?? null,
    details: input.details ?? {},
    previousHash: previous?.eventHash ?? null,
    createdAt: createdAt.toISOString(),
  };
  const eventHash = createHash('sha256').update(canonicalJson(normalized)).digest('hex');
  await repository.save(
    repository.create({
      ...normalized,
      createdAt,
      eventHash,
    }),
  );
  return { auditId, eventHash };
}
