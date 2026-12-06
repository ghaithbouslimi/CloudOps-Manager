import { MigrationInterface, QueryRunner } from 'typeorm';

export class SignupRequests1765000000000 implements MigrationInterface {
  name = 'SignupRequests1765000000000';
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE signup_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL, email varchar(254) NOT NULL, "passwordHash" varchar(255) NOT NULL, status varchar(10) NOT NULL CHECK(status IN ('PENDING','APPROVED','REJECTED')), "createdAt" timestamptz NOT NULL DEFAULT now(), "expiresAt" timestamptz NOT NULL, "decidedAt" timestamptz, "decidedBy" varchar(254));
      CREATE UNIQUE INDEX one_pending_signup_per_email ON signup_requests(email) WHERE status = 'PENDING';
      CREATE INDEX signup_requests_created ON signup_requests("createdAt" DESC);
    `);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE signup_requests;');
  }
}
