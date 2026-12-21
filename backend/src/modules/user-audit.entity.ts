import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('user_audit_events')
@Index('user_audit_subject_created_idx', ['subjectUserId', 'createdAt'])
export class UserAuditEvent {
  @PrimaryColumn({ name: 'audit_id', type: 'uuid' }) auditId!: string;
  @Column({ name: 'subject_user_id', type: 'uuid' }) subjectUserId!: string;
  @Column({ name: 'actor_user_id', type: 'uuid', nullable: true }) actorUserId!: string | null;
  @Column({ type: 'varchar', length: 80 }) action!: string;
  @Column({ name: 'resource_type', type: 'varchar', length: 80 }) resourceType!: string;
  @Column({ name: 'resource_id', type: 'varchar', length: 120, nullable: true })
  resourceId!: string | null;
  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" }) details!: Record<string, unknown>;
  @Column({ name: 'previous_hash', type: 'char', length: 64, nullable: true })
  previousHash!: string | null;
  @Column({ name: 'event_hash', type: 'char', length: 64, unique: true }) eventHash!: string;
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' }) createdAt!: Date;
}
