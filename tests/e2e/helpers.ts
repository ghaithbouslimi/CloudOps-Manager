import { APIRequestContext, APIResponse, expect, request } from '@playwright/test';

export const origin = process.env.APP_ORIGIN || process.env.E2E_BASE_URL || 'http://localhost:3000';
export function password(role: 'ADMIN' | 'DEVOPS' | 'VIEWER'): string {
  const value = process.env[`DEMO_${role}_PASSWORD`];
  if (!value) throw new Error(`DEMO_${role}_PASSWORD must be configured before acceptance tests`);
  return value;
}
export async function successful(response: APIResponse): Promise<any> {
  expect(response.ok(), `${response.url()} returned ${response.status()}: ${await response.text()}`).toBeTruthy();
  if (response.status() === 204) return null;
  return response.json();
}
export async function session(role: 'ADMIN' | 'DEVOPS' | 'VIEWER'): Promise<APIRequestContext> {
  const context = await request.newContext({ baseURL: process.env.E2E_BASE_URL || origin, extraHTTPHeaders: { Origin: origin } });
  const login = await context.post('/api/auth/login', { data: { email: `${role.toLowerCase()}@cloudops.local`, password: password(role) } });
  await successful(login);
  const cookies = (await context.storageState()).cookies;
  const cookie = cookies.find(item => item.name === 'cloudops_session');
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe('Strict');
  return context;
}
