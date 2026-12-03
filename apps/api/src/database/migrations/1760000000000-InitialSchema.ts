import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1760000000000 implements MigrationInterface {
  name = 'InitialSchema1760000000000';
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE teams (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL, description varchar(2000) NOT NULL DEFAULT '');
      CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL, email varchar(254) NOT NULL UNIQUE, "passwordHash" varchar(255) NOT NULL, role varchar(12) NOT NULL CHECK(role IN ('ADMIN','DEVOPS','VIEWER')), "teamId" uuid REFERENCES teams(id) ON DELETE RESTRICT, "createdAt" timestamptz NOT NULL DEFAULT now());
      CREATE TABLE projects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL, description varchar(2000) NOT NULL DEFAULT '', "teamId" uuid NOT NULL REFERENCES teams(id) ON DELETE RESTRICT);
      CREATE TABLE environments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(12) NOT NULL CHECK(name IN ('DEVELOPMENT','STAGING','PRODUCTION')), "projectId" uuid NOT NULL REFERENCES projects(id) ON DELETE RESTRICT, UNIQUE("projectId",name));
      CREATE TABLE servers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL, provider varchar(120) NOT NULL, region varchar(120) NOT NULL, "cpuCores" int NOT NULL CHECK("cpuCores">0), "ramGb" float8 NOT NULL CHECK("ramGb">0), "storageGb" float8 NOT NULL CHECK("storageGb">0), "ipAddress" varchar(45) NOT NULL, status varchar(20) NOT NULL CHECK(status IN ('RUNNING','STOPPED','MAINTENANCE')), "projectId" uuid NOT NULL REFERENCES projects(id) ON DELETE RESTRICT, "createdAt" timestamptz NOT NULL DEFAULT now());
      CREATE TABLE applications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL, version varchar(120) NOT NULL, status varchar(20) NOT NULL CHECK(status IN ('RUNNING','STOPPED','DEPLOYING')), "serverId" uuid NOT NULL REFERENCES servers(id) ON DELETE RESTRICT, "environmentId" uuid NOT NULL REFERENCES environments(id) ON DELETE RESTRICT);
      CREATE TABLE metrics (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "serverId" uuid NOT NULL REFERENCES servers(id) ON DELETE RESTRICT, "cpuPercent" float8 NOT NULL CHECK("cpuPercent" BETWEEN 0 AND 100), "ramPercent" float8 NOT NULL CHECK("ramPercent" BETWEEN 0 AND 100), available boolean NOT NULL, "recordedAt" timestamptz NOT NULL DEFAULT now());
      CREATE INDEX metrics_server_time ON metrics("serverId","recordedAt" DESC);
      CREATE TABLE alert_rules (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(120) NOT NULL, "serverId" uuid NOT NULL REFERENCES servers(id) ON DELETE RESTRICT, metric varchar(3) NOT NULL CHECK(metric IN ('CPU','RAM')), threshold float8 NOT NULL CHECK(threshold BETWEEN 0 AND 100), severity varchar(8) NOT NULL CHECK(severity IN ('INFO','WARNING','CRITICAL')), enabled boolean NOT NULL DEFAULT true);
      CREATE TABLE alerts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "ruleId" uuid NOT NULL REFERENCES alert_rules(id) ON DELETE RESTRICT, "serverId" uuid NOT NULL REFERENCES servers(id) ON DELETE RESTRICT, status varchar(12) NOT NULL CHECK(status IN ('OPEN','ACKNOWLEDGED','RESOLVED')), severity varchar(8) NOT NULL CHECK(severity IN ('INFO','WARNING','CRITICAL')), message varchar(1000) NOT NULL, value float8 NOT NULL, threshold float8 NOT NULL, "openedAt" timestamptz NOT NULL DEFAULT now(), "acknowledgedAt" timestamptz, "acknowledgedById" uuid REFERENCES users(id) ON DELETE RESTRICT, "resolvedAt" timestamptz, "resolvedById" uuid REFERENCES users(id) ON DELETE RESTRICT, "resolutionReason" varchar(100));
      CREATE UNIQUE INDEX one_active_incident_per_rule ON alerts("ruleId") WHERE status <> 'RESOLVED';
      CREATE INDEX alerts_opened ON alerts("openedAt" DESC);
      CREATE INDEX projects_team ON projects("teamId"); CREATE INDEX users_team ON users("teamId"); CREATE INDEX environments_project ON environments("projectId"); CREATE INDEX servers_project ON servers("projectId"); CREATE INDEX apps_server ON applications("serverId"); CREATE INDEX apps_environment ON applications("environmentId"); CREATE INDEX rules_server ON alert_rules("serverId"); CREATE INDEX alerts_server ON alerts("serverId");
      CREATE FUNCTION enforce_application_project() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
        IF (SELECT "projectId" FROM servers WHERE id=NEW."serverId") IS DISTINCT FROM (SELECT "projectId" FROM environments WHERE id=NEW."environmentId") THEN RAISE EXCEPTION 'Server and environment must belong to the same project' USING ERRCODE='23514'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER application_project BEFORE INSERT OR UPDATE ON applications FOR EACH ROW EXECUTE FUNCTION enforce_application_project();
      CREATE FUNCTION prevent_linked_project_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
        IF NEW."projectId" IS DISTINCT FROM OLD."projectId" AND EXISTS(SELECT 1 FROM applications WHERE (TG_TABLE_NAME='servers' AND "serverId"=OLD.id) OR (TG_TABLE_NAME='environments' AND "environmentId"=OLD.id)) THEN RAISE EXCEPTION 'Cannot move a linked resource to another project' USING ERRCODE='23514'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER server_project BEFORE UPDATE ON servers FOR EACH ROW EXECUTE FUNCTION prevent_linked_project_change();
      CREATE TRIGGER environment_project BEFORE UPDATE ON environments FOR EACH ROW EXECUTE FUNCTION prevent_linked_project_change();
    `);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE alerts, alert_rules, metrics, applications, servers, environments, projects, users, teams CASCADE; DROP FUNCTION enforce_application_project(); DROP FUNCTION prevent_linked_project_change();');
  }
}
