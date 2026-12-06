import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

export const roles = ['ADMIN', 'DEVOPS', 'VIEWER'] as const;
export type Role = typeof roles[number];
abstract class RecordBase {
  @PrimaryGeneratedColumn('uuid') id!: string;
}
@Entity('teams')
export class Team extends RecordBase {
  @Column() name!: string;
  @Column({ default: '' }) description!: string;
}
@Entity('users')
export class User extends RecordBase {
  @Column() name!: string;
  @Index({ unique: true }) @Column() email!: string;
  @Column({ select: false }) passwordHash!: string;
  @Column() role!: Role;
  @Column({ type: 'uuid', nullable: true }) teamId!: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date;
}
@Entity('projects')
export class Project extends RecordBase {
  @Column() name!: string;
  @Column({ default: '' }) description!: string;
  @Column('uuid') teamId!: string;
}
@Entity('environments')
export class Environment extends RecordBase {
  @Column() name!: string;
  @Column('uuid') projectId!: string;
}
@Entity('servers')
export class Server extends RecordBase {
  @Column() name!: string;
  @Column() provider!: string;
  @Column() region!: string;
  @Column('int') cpuCores!: number;
  @Column('float') ramGb!: number;
  @Column('float') storageGb!: number;
  @Column() ipAddress!: string;
  @Column() status!: string;
  @Column('uuid') projectId!: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date;
}
@Entity('applications')
export class Application extends RecordBase {
  @Column() name!: string;
  @Column() version!: string;
  @Column() status!: string;
  @Column('uuid') serverId!: string;
  @Column('uuid') environmentId!: string;
}
@Entity('metrics')
export class Metric extends RecordBase {
  @Column('uuid') serverId!: string;
  @Column('float') cpuPercent!: number;
  @Column('float') ramPercent!: number;
  @Column() available!: boolean;
  @Column('timestamptz') recordedAt!: Date;
}
@Entity('alert_rules')
export class AlertRule extends RecordBase {
  @Column() name!: string;
  @Column('uuid') serverId!: string;
  @Column() metric!: string;
  @Column('float') threshold!: number;
  @Column() severity!: string;
  @Column({ default: true }) enabled!: boolean;
}
@Entity('alerts')
export class Alert extends RecordBase {
  @Column('uuid') ruleId!: string;
  @Column('uuid') serverId!: string;
  @Column() status!: string;
  @Column() severity!: string;
  @Column() message!: string;
  @Column('float') value!: number;
  @Column('float') threshold!: number;
  @Column('timestamptz') openedAt!: Date;
  @Column({ type:'timestamptz', nullable:true }) acknowledgedAt!: Date | null;
  @Column({ type:'uuid', nullable:true }) acknowledgedById!: string | null;
  @Column({ type:'timestamptz', nullable:true }) resolvedAt!: Date | null;
  @Column({ type:'uuid', nullable:true }) resolvedById!: string | null;
  @Column({ type:'varchar', nullable:true }) resolutionReason!: string | null;
}
// A public request for a Viewer account. It becomes a User only after an approver accepts it.
@Entity('signup_requests')
export class SignupRequest extends RecordBase {
  @Column() name!: string;
  @Column() email!: string;
  @Column({ select: false }) passwordHash!: string;
  @Column() status!: 'PENDING' | 'APPROVED' | 'REJECTED';
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date;
  @Column('timestamptz') expiresAt!: Date;
  @Column({ type:'timestamptz', nullable:true }) decidedAt!: Date | null;
  @Column({ type:'varchar', nullable:true }) decidedBy!: string | null;
}
export const entities = [User, Team, Project, Environment, Server, Application, Metric, AlertRule, Alert, SignupRequest];
