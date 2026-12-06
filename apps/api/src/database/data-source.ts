import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { entities } from './entities';
import { InitialSchema1760000000000 } from './migrations/1760000000000-InitialSchema';
import { SignupRequests1765000000000 } from './migrations/1765000000000-SignupRequests';

export function makeDataSource(): DataSource {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  return new DataSource({ type: 'postgres', url: process.env.DATABASE_URL, entities, migrations: [InitialSchema1760000000000, SignupRequests1765000000000], synchronize: false, migrationsRun: true, logging: false });
}
