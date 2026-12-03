export type RecordData = { id: string; name?: string; [key: string]: string | number | boolean | null | undefined };
export type User = RecordData & { name: string; email: string; role: 'ADMIN' | 'DEVOPS' | 'VIEWER' };
export type ListData<T = RecordData> = { items: T[]; total: number; page: number; limit: number };
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, { credentials: 'include', ...options, headers: { 'Content-Type': 'application/json', ...options?.headers } });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('cloudops:unauthorized'));
    throw new ApiError(Array.isArray(data?.message) ? data.message.join('. ') : data?.message || `Request failed (${response.status})`, response.status);
  }
  return data as T;
}
export function label(value: unknown): string { if (value === null || value === undefined || value === '') return '—'; if (typeof value === 'boolean') return value ? 'Enabled' : 'Disabled'; return String(value).replaceAll('_', ' '); }
export function date(value: unknown): string { return value ? new Date(String(value)).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—'; }
