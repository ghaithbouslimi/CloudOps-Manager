import { test, expect, APIRequestContext, request } from '@playwright/test';
import { origin, session, successful } from './helpers';

test('persisted business workflow, strict permissions, incident lifecycle and consistent counters', async () => {
  const admin = await session('ADMIN');
  const devops = await session('DEVOPS');
  const viewer = await session('VIEWER');
  const clients: APIRequestContext[] = [admin, devops, viewer];
  const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const post = async (client: APIRequestContext, path: string, data: any) => successful(await client.post(`/api/${path}`, { data }));
  const get = async (client: APIRequestContext, path: string) => successful(await client.get(`/api/${path}`));
  try {
    const self = await get(admin, 'auth/me');
    expect(self.role).toBe('ADMIN');
    expect(JSON.stringify(self)).not.toMatch(/password|hash|token|JWT_SECRET/i);
    const devopsUser = await get(devops, 'auth/me');

    const team = await post(admin, 'teams', { name: `QA team ${suffix}`, description: 'Acceptance team' });
    const user = await post(admin, 'users', { name: `QA user ${suffix}`, email: `qa-${suffix}@example.test`, password: `Acceptance-${suffix}!`, role: 'VIEWER', teamId: team.id });
    expect(user.role).toBe('VIEWER');
    expect(user.teamId).toBe(team.id);
    expect(JSON.stringify(user)).not.toMatch(/password|hash/i);
    const ownProfile = await request.newContext({ baseURL: process.env.E2E_BASE_URL || origin, extraHTTPHeaders: { Origin: origin } });
    clients.push(ownProfile);
    await post(ownProfile, 'auth/login', { email: user.email, password: `Acceptance-${suffix}!` });
    const renamed = await successful(await ownProfile.patch('/api/auth/me', { data: { name: `QA renamed ${suffix}` } }));
    expect(renamed.name).toBe(`QA renamed ${suffix}`);
    expect((await get(ownProfile, 'auth/me')).name).toBe(renamed.name);
    // Guard reads the current database role rather than trusting stale JWT role claims.
    await successful(await admin.patch(`/api/users/${user.id}`, { data: { role: 'DEVOPS' } }));
    expect((await get(ownProfile, 'auth/me')).role).toBe('DEVOPS');
    const project = await post(admin, 'projects', { name: `QA project ${suffix}`, description: 'Acceptance project', teamId: team.id });
    const otherProject = await post(admin, 'projects', { name: `QA other project ${suffix}`, teamId: team.id });
    const environment = await post(admin, 'environments', { name: 'PRODUCTION', projectId: project.id });
    const otherEnvironment = await post(admin, 'environments', { name: 'DEVELOPMENT', projectId: otherProject.id });
    expect((await admin.post('/api/environments', { data: { name: 'PRODUCTION', projectId: project.id } })).status()).toBe(409);

    const server = await post(devops, 'servers', { name: `QA server ${suffix}`, projectId: project.id, provider: 'Inventory only', region: 'test-eu', cpuCores: 2, ramGb: 4, storageGb: 40, ipAddress: '192.0.2.14', status: 'RUNNING' });
    const application = await post(devops, 'applications', { name: `QA app ${suffix}`, version: '1.0.0', status: 'RUNNING', serverId: server.id, environmentId: environment.id });
    expect(application.serverId).toBe(server.id);
    const emptyHistory = await get(viewer, `servers/${server.id}/metrics?hours=1`);
    expect(emptyHistory.items).toEqual([]);
    expect(emptyHistory.availabilityPercent).toBeNull();
    expect(emptyHistory.latest).toBeNull();
    const unmeasured = await get(viewer, `dashboard?projectId=${project.id}`);
    expect(unmeasured.counts.noData).toBe(1);
    expect(unmeasured.counts.available).toBe(0);
    const invalidApp = await devops.post('/api/applications', { data: { name: 'Invalid association', version: '1', status: 'RUNNING', serverId: server.id, environmentId: otherEnvironment.id } });
    expect(invalidApp.status()).toBe(409);
    expect((await devops.patch(`/api/servers/${server.id}`, { data: { projectId: otherProject.id } })).status()).toBe(409);
    expect((await admin.patch(`/api/environments/${environment.id}`, { data: { projectId: otherProject.id } })).status()).toBe(409);

    const inventory = await get(viewer, `servers?projectId=${project.id}&provider=Inventory%20only&region=test-eu&status=RUNNING&limit=1`);
    expect(inventory.total).toBe(1);
    expect(inventory.items[0].id).toBe(server.id);
    expect((await viewer.get('/api/users')).status()).toBe(403);
    expect((await viewer.post('/api/servers', { data: { name: 'Forbidden' } })).status()).toBe(403);
    expect((await viewer.patch(`/api/servers/${server.id}`, { data: { name: 'Forbidden' } })).status()).toBe(403);
    expect((await viewer.delete(`/api/servers/${server.id}`)).status()).toBe(403);
    expect((await devops.post('/api/projects', { data: { name: 'Forbidden', teamId: team.id } })).status()).toBe(403);
    expect((await viewer.patch('/api/auth/me', { data: { role: 'ADMIN' } })).status()).toBe(400);
    expect((await get(viewer, 'auth/me')).role).toBe('VIEWER');
    expect((await admin.post('/api/teams', { headers: { Origin: 'https://foreign.example' }, data: { name: 'Forbidden origin' } })).status()).toBe(403);
    expect((await admin.post('/api/teams', { headers: { Origin: '' }, data: { name: 'Missing origin' } })).status()).toBe(403);
    expect((await admin.delete(`/api/users/${self.id}`)).status()).toBe(409);
    expect((await devops.post('/api/servers', { data: { ...server, id: undefined, createdAt: undefined, name: 'Invalid IP', ipAddress: 'not-an-ip' } })).status()).toBe(400);
    expect((await viewer.get(`/api/servers/${server.id}/metrics?hours=169`)).status()).toBe(400);
    expect((await viewer.get('/api/servers?limit=101')).status()).toBe(400);

    const rule = await post(devops, 'alert-rules', { name: `QA CPU ${suffix}`, serverId: server.id, metric: 'CPU', threshold: 90, severity: 'CRITICAL', enabled: true });
    const boundaryRule = await post(devops, 'alert-rules', { name: `QA boundary ${suffix}`, serverId: server.id, metric: 'RAM', threshold: 99, severity: 'WARNING', enabled: true });
    const first = await post(devops, 'monitoring/demo', { serverId: server.id, phase: 'BREACH' });
    expect(first.metric.cpuPercent).toBe(99);
    expect(first.metric.ramPercent).toBe(99);
    const concurrent = await Promise.all(Array.from({ length: 4 }, () => post(devops, 'monitoring/demo', { serverId: server.id, phase: 'BREACH' })));
    expect(concurrent).toHaveLength(4);
    let incidents = await get(viewer, `alerts?serverId=${server.id}&limit=100`);
    expect(incidents.total).toBe(1);
    const incident = incidents.items[0];
    expect(incident.ruleId).toBe(rule.id);
    expect(incident.status).toBe('OPEN');
    expect(incidents.items.some((item: any) => item.ruleId === boundaryRule.id)).toBe(false);
    expect((await viewer.post(`/api/alerts/${incident.id}/acknowledge`)).status()).toBe(403);

    const acknowledged = await post(devops, `alerts/${incident.id}/acknowledge`, {});
    expect(acknowledged.status).toBe('ACKNOWLEDGED');
    expect(acknowledged.acknowledgedById).toBe(devopsUser.id);
    expect(Date.parse(acknowledged.acknowledgedAt)).toBeGreaterThan(0);
    let dashboard = await get(viewer, `dashboard?projectId=${project.id}`);
    expect(dashboard.counts.projects).toBe(1);
    expect(dashboard.counts.servers).toBe(1);
    expect(dashboard.counts.applications).toBe(1);
    expect(dashboard.counts.available + dashboard.counts.unavailable + dashboard.counts.noData).toBe(1);
    expect(dashboard.activeAlerts.CRITICAL).toBe(1);
    expect(dashboard.utilization.every((item: any) => item.serverId === server.id)).toBe(true);

    const resolved = await post(devops, `alerts/${incident.id}/resolve`, {});
    expect(resolved.status).toBe('RESOLVED');
    expect(resolved.resolvedById).toBe(devopsUser.id);
    expect(resolved.resolutionReason).toBe('MANUAL');
    expect(Date.parse(resolved.resolvedAt)).toBeGreaterThan(0);
    await post(devops, 'monitoring/demo', { serverId: server.id, phase: 'BREACH' });
    incidents = await get(viewer, `alerts?serverId=${server.id}&limit=100`);
    expect(incidents.total).toBe(2);
    expect(incidents.items.filter((item: any) => item.status === 'OPEN')).toHaveLength(1);
    const recovery = await post(devops, 'monitoring/demo', { serverId: server.id, phase: 'RECOVERY' });
    expect(recovery.metric.cpuPercent).toBe(10);
    incidents = await get(viewer, `alerts?serverId=${server.id}&limit=100`);
    expect(incidents.items.every((item: any) => item.status === 'RESOLVED')).toBe(true);
    const recovered = incidents.items.find((item: any) => item.id !== incident.id);
    expect(recovered.resolutionReason).toBe('RECOVERY');
    expect(recovered.resolvedById).toBeNull();

    const history = await get(viewer, `servers/${server.id}/metrics?hours=1&limit=3`);
    expect(history.simulated).toBe(true);
    expect(history.items).toHaveLength(3);
    expect(history.total).toBeGreaterThanOrEqual(7);
    expect(history.availabilityPercent).toBe(100);
    expect(history.latest.cpuPercent).toBe(10);
    expect(history.items.every((item: any, index: number) => index === 0 || Date.parse(item.recordedAt) >= Date.parse(history.items[index - 1].recordedAt))).toBe(true);
    dashboard = await get(viewer, `dashboard?projectId=${project.id}`);
    expect(dashboard.activeAlerts.CRITICAL).toBe(0);
    expect(dashboard.recentIncidents).toHaveLength(2);
    expect((await devops.delete(`/api/servers/${server.id}`)).status()).toBe(409);
    expect((await devops.delete(`/api/alert-rules/${rule.id}`)).status()).toBe(409);
    expect((await admin.delete(`/api/environments/${environment.id}`)).status()).toBe(409);

    // The entire history is retained; do not delete records to hide audit information.
    await post(devops, 'monitoring/demo', { serverId: server.id, phase: 'BREACH' });
    await successful(await devops.patch(`/api/alert-rules/${rule.id}`, { data: { enabled: false } }));
    incidents = await get(viewer, `alerts?serverId=${server.id}&limit=100`);
    expect(incidents.items.some((item: any) => item.resolutionReason === 'RULE_DISABLED')).toBe(true);
    expect(incidents.items.every((item: any) => item.status === 'RESOLVED')).toBe(true);
    const beforeRestart = await get(admin, `servers/${server.id}`);
    expect(beforeRestart.name).toContain(suffix);
    await successful(await viewer.post('/api/auth/logout'));
    expect((await viewer.get('/api/auth/me')).status()).toBe(401);
  } finally {
    await Promise.all(clients.map(client => client.dispose()));
  }
});

test('anonymous API access and cross-origin login fail without exposing sensitive errors', async ({ request }) => {
  expect((await request.get('/api/dashboard')).status()).toBe(401);
  const response = await request.post('/api/auth/login', { headers: { Origin: 'https://foreign.example' }, data: { email: 'nobody@example.test', password: 'incorrect-password' } });
  expect(response.status()).toBe(403);
  expect(await response.text()).not.toMatch(/passwordHash|DATABASE_URL|JWT_SECRET|stack/i);
  const invalid = await request.post('/api/auth/login', { headers: { Origin: origin }, data: { email: 'nobody@example.test', password: 'incorrect-password' } });
  expect(invalid.status()).toBe(401);
  expect(await invalid.text()).not.toMatch(/passwordHash|DATABASE_URL|JWT_SECRET|stack/i);
});
