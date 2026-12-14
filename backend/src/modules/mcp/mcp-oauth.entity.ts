import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('mcp_oauth_clients')
@Index(['clientId'], { unique: true })
export class McpOAuthClient {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'client_id', type: 'varchar', length: 80 }) clientId!: string;
  @Column({ name: 'client_name', type: 'varchar', length: 120 }) clientName!: string;
  @Column({ name: 'redirect_uris', type: 'jsonb' }) redirectUris!: string[];
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('mcp_oauth_authorizations')
@Index(['authorizationCodeHash'], { unique: true })
@Index(['expiresAt'])
export class McpOAuthAuthorization {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'client_id', type: 'varchar', length: 80 }) clientId!: string;
  @Column({ name: 'user_id', type: 'uuid' }) userId!: string;
  @Column({ name: 'redirect_uri', type: 'text' }) redirectUri!: string;
  @Column({ type: 'jsonb' }) scopes!: string[];
  @Column({ name: 'state', type: 'text' }) state!: string;
  @Column({ name: 'code_challenge', type: 'varchar', length: 128 }) codeChallenge!: string;
  @Column({ name: 'csrf_hash', type: 'varchar', length: 64 }) csrfHash!: string;
  @Column({ name: 'authorization_code_hash', type: 'varchar', length: 64, nullable: true })
  authorizationCodeHash!: string | null;
  @Column({ name: 'expires_at', type: 'timestamptz' }) expiresAt!: Date;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('mcp_oauth_tokens')
@Index(['accessTokenHash'], { unique: true })
@Index(['refreshTokenHash'], { unique: true })
@Index(['userId'])
@Index(['familyId'])
export class McpOAuthToken {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'family_id', type: 'uuid' }) familyId!: string;
  @Column({ name: 'client_id', type: 'varchar', length: 80 }) clientId!: string;
  @Column({ name: 'user_id', type: 'uuid' }) userId!: string;
  @Column({ type: 'jsonb' }) scopes!: string[];
  @Column({ name: 'access_token_hash', type: 'varchar', length: 64 }) accessTokenHash!: string;
  @Column({ name: 'refresh_token_hash', type: 'varchar', length: 64 }) refreshTokenHash!: string;
  @Column({ name: 'access_expires_at', type: 'timestamptz' }) accessExpiresAt!: Date;
  @Column({ name: 'refresh_expires_at', type: 'timestamptz' }) refreshExpiresAt!: Date;
  @Column({ name: 'refresh_used_at', type: 'timestamptz', nullable: true })
  refreshUsedAt!: Date | null;
  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true }) revokedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
