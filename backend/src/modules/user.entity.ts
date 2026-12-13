import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Role } from './role.entity';

@Entity('app_users')
export class AppUser {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ length: 120 }) name!: string;
  @Column({ unique: true, length: 255 }) email!: string;
  @Column({ name: 'password_hash', length: 255, select: false }) passwordHash!: string;
  @Column({ default: true }) active!: boolean;
  @Column({ name: 'mfa_enabled', default: true }) mfaEnabled!: boolean;
  @Column({ name: 'mfa_configured', default: false }) mfaConfigured!: boolean;
  @Column({ name: 'mfa_secret', type: 'text', nullable: true, select: false })
  mfaSecret!: string | null;
  @Column({ type: 'text', nullable: true }) avatar!: string | null;
  @Column({ type: 'varchar', length: 3, default: 'EUR' }) currency!: 'EUR' | 'USD';
  @ManyToMany(() => Role, (role) => role.users, { cascade: false })
  @JoinTable({
    name: 'user_roles',
    joinColumn: { name: 'user_id' },
    inverseJoinColumn: { name: 'role_id' },
  })
  roles!: Role[];
  @CreateDateColumn({ name: 'created_at' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt!: Date;
}
