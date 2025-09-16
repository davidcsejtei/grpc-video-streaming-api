import http from 'k6/http';
import grpc from 'k6/net/grpc';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

// ---------- Konfiguráció ----------
const HTTP_URL = __ENV.HTTP_URL || 'http://localhost:3000/helloka';
const GRPC_TARGET = __ENV.GRPC_TARGET || 'localhost:50051';
const PROTO_DIR = __ENV.PROTO_DIR || './src/proto';
const PROTO_FILE = __ENV.PROTO_FILE || 'helloka.proto';

// Terhelési profil
const BASELINE_RATE = Number(__ENV.BASELINE_RATE || 200); // req/s
const BASELINE_DURATION = __ENV.BASELINE_DURATION || '60s';
const RAMP_START = Number(__ENV.RAMP_START || 50);
const RAMP_PEAK = Number(__ENV.RAMP_PEAK || 500);
const RAMP_STEP = Number(__ENV.RAMP_STEP || 5);
const RAMP_STAGE_SEC = Number(__ENV.RAMP_STAGE_SEC || 15);

// ---------- Metrikák ----------
const HTTP_DUR = new Trend('http_duration', true);
const GRPC_DUR = new Trend('grpc_duration', true);

// ---------- Szenariók ----------
export const options = {
  scenarios: {
    http_baseline: {
      executor: 'constant-arrival-rate',
      rate: BASELINE_RATE,
      timeUnit: '1s',
      duration: BASELINE_DURATION,
      preAllocatedVUs: Math.max(50, BASELINE_RATE),
      maxVUs: Math.max(200, BASELINE_RATE * 2),
      exec: 'httpTest',
    },
    grpc_baseline: {
      executor: 'constant-arrival-rate',
      rate: BASELINE_RATE,
      timeUnit: '1s',
      duration: BASELINE_DURATION,
      preAllocatedVUs: Math.max(50, BASELINE_RATE),
      maxVUs: Math.max(200, BASELINE_RATE * 2),
      exec: 'grpcTestPersistent',
      startTime: addSec(BASELINE_DURATION, 5),
    },
    http_ramp: {
      executor: 'ramping-arrival-rate',
      startRate: RAMP_START,
      timeUnit: '1s',
      preAllocatedVUs: Math.max(100, RAMP_PEAK),
      maxVUs: Math.max(400, RAMP_PEAK * 2),
      stages: buildRampStages(RAMP_START, RAMP_PEAK, RAMP_STEP, RAMP_STAGE_SEC),
      exec: 'httpTest',
      startTime: chainTimes([BASELINE_DURATION, '5s', rampTotalTime()], 10),
    },
    grpc_ramp: {
      executor: 'ramping-arrival-rate',
      startRate: RAMP_START,
      timeUnit: '1s',
      preAllocatedVUs: Math.max(100, RAMP_PEAK),
      maxVUs: Math.max(400, RAMP_PEAK * 2),
      stages: buildRampStages(RAMP_START, RAMP_PEAK, RAMP_STEP, RAMP_STAGE_SEC),
      exec: 'grpcTestPersistent',
      startTime: chainTimes(
        [BASELINE_DURATION, '5s', rampTotalTime(), '5s', rampTotalTime()],
        10,
      ),
    },
  },
  thresholds: {
    http_duration: ['p(95)<150'],
    grpc_duration: ['p(95)<150'],
  },
};

// ---------- Időzítés segédek ----------
function addSec(durationStr, extraSec) {
  const sec =
    toSeconds(durationStr) +
    (typeof extraSec === 'number' ? extraSec : toSeconds(extraSec));
  return `${sec}s`;
}
function chainTimes(parts, padSec = 0) {
  const total = parts.reduce((acc, p) => acc + toSeconds(p), 0) + padSec;
  return `${total}s`;
}
function toSeconds(s) {
  if (typeof s === 'number') return s;
  if (s.endsWith('ms')) return Math.ceil(parseInt(s) / 1000);
  if (s.endsWith('s')) return parseInt(s);
  if (s.endsWith('m')) return parseInt(s) * 60;
  return parseInt(s) || 0;
}
function buildRampStages(start, peak, steps, perStageSec) {
  const inc = Math.max(1, Math.floor((peak - start) / steps));
  const stages = [];
  let current = start;
  for (let i = 0; i < steps; i++) {
    current += inc;
    stages.push({ target: current, duration: `${perStageSec}s` });
  }
  stages.push({ target: current, duration: `${perStageSec * 2}s` });
  return stages;
}
function rampTotalTime() {
  return `${RAMP_STEP * RAMP_STAGE_SEC + RAMP_STAGE_SEC * 2}s`;
}

// ---------- HTTP teszt ----------
export function httpTest() {
  const res = http.get(HTTP_URL, { headers: { Accept: 'application/json' } });
  check(res, { 'http 200': (r) => r.status === 200 });
  HTTP_DUR.add(res.timings.duration);
}

// ---------- gRPC kliens VU-nként ----------
const client = new grpc.Client();
client.load([PROTO_DIR], PROTO_FILE);
let connected = false;

// Tartós kapcsolat + manuális időmérés
export function grpcTestPersistent() {
  if (!connected) {
    try {
      client.connect(GRPC_TARGET, { plaintext: true }); // TLS: { tls: { insecureSkipVerify: true } }
      connected = true;
    } catch (e) {
      console.error('gRPC connect failed:', String(e));
      return;
    }
  }

  const t0 = Date.now();
  let res;
  try {
    res = client.invoke('helloka.HellokaService/GetHelloka', {});
    check(res, { 'grpc OK': (r) => r && r.status === grpc.StatusOK });
  } catch (e) {
    console.error('gRPC invoke error:', String(e));
  } finally {
    const ms = Date.now() - t0;
    GRPC_DUR.add(ms);
    if (!res || res.status !== grpc.StatusOK) {
      // csak akkor logolunk, ha tényleg hiba van
      console.error('gRPC non-OK or missing response');
    }
  }
}

// futás végén zárjuk a klienst
export function teardown() {
  try {
    client.close();
  } catch (_) {}
}
