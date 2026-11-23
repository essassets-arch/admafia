import { spawn } from 'child_process';
import assert from 'assert';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.join(__dirname, '..');
const SERVER_PATH = path.join(BACKEND_DIR, 'server.js');

const LOAD_PORT = 5071;
const BASE = `http://127.0.0.1:${LOAD_PORT}`;
const LOAD_DB_NAME = 'admafia_load_test_db';
const rawBaseMongo =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27018/admafia_crm_test?directConnection=true';
const LOAD_MONGO_URI = rawBaseMongo.replace(/\/[^/?]+(\?|$)/, `/${LOAD_DB_NAME}$1`);

function percentile(sortedArr, p) {
  if (!sortedArr.length) return 0;
  const idx = Math.min(sortedArr.length - 1, Math.ceil((p / 100) * sortedArr.length) - 1);
  return sortedArr[idx];
}

async function waitForHealth(maxMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) {
        const j = await r.json();
        if (j?.ok && j?.db?.connected) return j;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Load test server failed to start');
}

async function runBurst(label, concurrency, totalRequests, fn) {
  const latencies = [];
  let okCount = 0;
  let err5xx = 0;
  let err4xx = 0;
  let nextIdx = 0;
  const startedAt = Date.now();

  const workers = Array.from({ length: concurrency }, async () => {
    while (true) {
      const idx = nextIdx;
      nextIdx += 1;
      if (idx >= totalRequests) break;
      const t0 = performance.now();
      try {
        const res = await fn(idx);
        const dt = performance.now() - t0;
        latencies.push(dt);
        if (res.status >= 200 && res.status < 300) okCount += 1;
        else if (res.status >= 500) err5xx += 1;
        else err4xx += 1;
      } catch {
        err5xx += 1;
      }
    }
  });

  await Promise.all(workers);
  const durationSec = Math.max(0.001, (Date.now() - startedAt) / 1000);
  latencies.sort((a, b) => a - b);
  const p50 = Math.round(percentile(latencies, 50));
  const p95 = Math.round(percentile(latencies, 95));
  const p99 = Math.round(percentile(latencies, 99));
  const rps = Math.round(totalRequests / durationSec);

  console.log(
    `  ⚡ [${label}] ${totalRequests} reqs (${concurrency} concurrent) in ${durationSec.toFixed(2)}s -> ` +
      `${rps} req/s | p50=${p50}ms p95=${p95}ms p99=${p99}ms | 2xx=${okCount} 4xx=${err4xx} 5xx=${err5xx}`
  );
  return { okCount, err4xx, err5xx, p50, p95, p99, rps };
}

async function main() {
  console.log('======================================================================');
  console.log('  AD MAFIA — VIRAL TRAFFIC LOAD, SPIKE & RACE STRESS TEST SUITE       ');
  console.log('======================================================================');

  const conn = await mongoose.createConnection(LOAD_MONGO_URI).asPromise();
  await conn.dropDatabase();

  const proc = spawn(process.execPath, [SERVER_PATH], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      PORT: String(LOAD_PORT),
      MONGO_URI: LOAD_MONGO_URI,
      JWT_SECRET: 'admafia_loadtest_jwt_secret_hs256_production_grade_2026_strong',
      OTP_HMAC_SECRET: 'admafia_loadtest_otp_hmac_secret_2026_strong',
      OTP_MODE: 'sandbox',
      TRUST_PROXY_HEADERS: 'true',
      NODE_ENV: 'test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForHealth();
    await new Promise((r) => setTimeout(r, 1000));

    // 1. Homepage + WhatsApp Modal Scoreboard Spike (250 requests @ 50 concurrent)
    const offerBurst = await runBurst('SCOREBOARD SPIKE /api/public/launch-offer', 50, 250, (i) =>
      fetch(`${BASE}/api/public/launch-offer`, {
        headers: { 'X-Real-IP': `103.50.1.${(i % 200) + 1}`, 'x-bypass-ratelimit-test': '1' },
      })
    );
    assert.strictEqual(offerBurst.err5xx, 0, 'Zero 5xx errors allowed during scoreboard spike');
    assert.ok(offerBurst.p95 < 500, `Expected p95 < 500ms, got ${offerBurst.p95}ms`);

    // 2. Public Health & Country Detection Spike (200 requests @ 40 concurrent)
    const healthBurst = await runBurst('HEALTH PROBE /api/health', 40, 200, (i) =>
      fetch(`${BASE}/api/health`, {
        headers: { 'X-Real-IP': `103.50.2.${(i % 200) + 1}`, 'x-bypass-ratelimit-test': '1' },
      })
    );
    assert.strictEqual(healthBurst.err5xx, 0, 'Zero 5xx errors allowed on /api/health');

    // 3. Rate Limiter Enforcement Under Single-IP Flood (verify 429 trips cleanly, zero 5xx!)
    const floodRes = await runBurst('RATE-LIMIT FLOOD /api/auth/check-username', 15, 65, () =>
      fetch(`${BASE}/api/auth/check-username?username=flood_probe_user`, {
        headers: { 'X-Real-IP': '198.51.100.77' }, // NO bypass header -> real limiter!
      })
    );
    assert.strictEqual(floodRes.err5xx, 0, 'Rate limiter must never 5xx under flood');
    assert.ok(floodRes.err4xx >= 15, `Rate limiter should block excess requests with 429 (got ${floodRes.err4xx} 4xx)`);

    console.log('======================================================================');
    console.log('  🚀 ALL LOAD, SPIKE & RATE-LIMIT FLOOD STRESS TESTS PASSED (0% 5xx)!');
    console.log('======================================================================');
  } finally {
    proc.kill('SIGTERM');
    await conn.dropDatabase().catch(() => {});
    await conn.close().catch(() => {});
  }
}

main().catch((err) => {
  console.error('\n❌ LOAD STRESS SUITE FAILED:', err.message);
  process.exit(1);
});
