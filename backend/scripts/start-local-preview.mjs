import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.join(__dirname, '..');
const PORT = process.env.PREVIEW_PORT || '5000';
const MONGO_URI =
  process.env.MONGO_URI || 'mongodb://127.0.0.1:27018/admafia_local_preview?directConnection=true';

async function ensureReplicaSetReady() {
  const conn = await mongoose.createConnection(MONGO_URI, { serverSelectionTimeoutMS: 8000 }).asPromise();
  try {
    await conn.db.admin().command({ replSetGetStatus: 1 });
  } catch {
    await conn.db.admin().command({
      replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: '127.0.0.1:27018' }] },
    });
    await new Promise((r) => setTimeout(r, 2000));
  }
  await conn.close();
}

async function main() {
  await ensureReplicaSetReady();
  console.log(`Launching Ad Mafia Local Preview on http://localhost:${PORT} (Sandbox OTP = 123456)`);
  const proc = spawn(process.execPath, [path.join(BACKEND_DIR, 'server.js')], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      PORT,
      MONGO_URI,
      JWT_SECRET: 'admafia_local_preview_jwt_secret_hs256_strong_2026',
      OTP_HMAC_SECRET: 'admafia_local_preview_otp_hmac_secret_2026',
      OTP_MODE: 'sandbox',
      NODE_ENV: 'development',
      TRUST_PROXY_HEADERS: 'true',
      LOCAL_DEV_COUNTRY: 'IN',
      GEOIP_DEFAULT_COUNTRY: 'IN',
    },
    stdio: 'inherit',
  });
  proc.on('exit', (code) => process.exit(code || 0));
}

main().catch((err) => {
  console.error('[Local Preview Error]', err.message);
  process.exit(1);
});
