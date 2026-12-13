import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('api_clients')
@Index(['ownerId', 'createdAt'])
export class ApiClient {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'owner_id', type: 'uuid' }) ownerId!: string;
  @Column({ length: 100 }) name!: string;
  @Column({ name: 'client_id', unique: true, length: 40 }) clientId!: string;
  @Column({ name: 'secret_hash', length: 64, select: false }) secretHash!: string;
  @Column({ type: 'jsonb' }) scopes!: string[];
  @Column({ default: true }) active!: boolean;
  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  lastUsedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}

@Entity('api_client_tokens')
@Index(['clientId'])
export class ApiClientToken {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'client_id', length: 40 }) clientId!: string;
  @Column({ name: 'access_token_hash', unique: true, length: 64, select: false })
  accessTokenHash!: string;
  @Column({ name: 'refresh_token_hash', unique: true, length: 64, select: false })
  refreshTokenHash!: string;
  @Column({ type: 'jsonb' }) scopes!: string[];
  @Column({ name: 'access_expires_at', type: 'timestamptz' }) accessExpiresAt!: Date;
  @Column({ name: 'refresh_expires_at', type: 'timestamptz' }) refreshExpiresAt!: Date;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
