import { Column, Entity, ManyToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Role } from './role.entity';

@Entity('permissions')
export class Permission {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ unique: true, length: 100 }) name!: string;
  @Column({ type: 'text', default: '' }) description!: string;
  @ManyToMany(() => Role, (role) => role.permissions) roles!: Role[];
}
