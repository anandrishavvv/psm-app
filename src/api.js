import { API_URL } from './config';
import { demoApi, isDemo } from './demo';

let token = null;
export const setToken = (t) => { token = t; };

export async function api(path, method = 'GET', body) {
  if (isDemo()) return demoApi(path, method, body); // demo mode: sample data, no server
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => ac.abort(), 15000) : null;
  try {
    const r = await fetch(API_URL + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      ...(ac ? { signal: ac.signal } : {}),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong'), { code: d.code, status: r.status });
    return d;
  } catch (e) {
    if (e.name === 'AbortError') throw Object.assign(new Error('Server is waking up, please try again in a few seconds.'), { status: 408 });
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
