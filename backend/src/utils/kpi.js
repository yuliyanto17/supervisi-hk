import { env } from '../config/env.js';

// Klien API KPI (https://kpi.urip.care/api). Kredensial hanya ada di backend.
let token = null;
let tokenExp = 0;

function expDariJwt(t) {
  try {
    const p = JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString());
    return p.exp ? p.exp * 1000 : Date.now() + 60 * 60 * 1000;
  } catch {
    return Date.now() + 30 * 60 * 1000;
  }
}

async function panggil(url, init = {}) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new Error(`API KPI tidak dapat dihubungi (${e.name === 'TimeoutError' ? 'timeout' : e.message})`);
  }
  const body = await res.json().catch(() => null);
  return { res, body };
}

async function login() {
  if (!env.KPI_USERNAME || !env.KPI_PASSWORD) throw new Error('KPI_USERNAME / KPI_PASSWORD belum diisi di .env');
  const { res, body } = await panggil(`${env.KPI_API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: env.KPI_USERNAME, password: env.KPI_PASSWORD }),
  });
  const t = body?.data?.token;
  if (!res.ok || !t) throw new Error(`Login API KPI gagal: ${body?.message || res.status}`);
  token = t;
  tokenExp = expDariJwt(t) - 60_000; // perbarui 1 menit sebelum kedaluwarsa
}

async function kpiGet(path, ulang = true) {
  if (!token || Date.now() >= tokenExp) await login();
  const { res, body } = await panggil(`${env.KPI_API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 && ulang) {
    token = null;
    return kpiGet(path, false);
  }
  if (!res.ok) throw new Error(`API KPI ${path} gagal: ${body?.message || res.status}`);
  return body;
}

// Semua pegawai dengan unit_kerja = KPI_UNIT_CS ("Cleaning Service")
export async function ambilPegawaiCs() {
  const unit = env.KPI_UNIT_CS.trim().toLowerCase();
  const semua = [];
  for (let page = 1; page <= 20; page++) {
    const body = await kpiGet(`/pegawai?page=${page}&limit=2000`);
    semua.push(...(Array.isArray(body?.data) ? body.data : []));
    if (!body?.pagination?.hasNextPage) break;
  }
  const unik = new Map();
  for (const p of semua) {
    if (p?.id && String(p.unit_kerja ?? '').trim().toLowerCase() === unit) unik.set(p.id, p);
  }
  return [...unik.values()];
}
