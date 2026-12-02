const MESAS = 8;

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

// Sin credenciales (desarrollo local): base en memoria que imita lo que usa la API.
function crearFake() {
  const kv = new Map();
  return {
    async get(k) { return kv.has(k) ? kv.get(k) : null; },
    async incr(k) { const n = Number(kv.get(k) || 0) + 1; kv.set(k, n); return n; },
    async hset(k, obj) { kv.set(k, { ...(kv.get(k) || {}), ...obj }); },
    async hgetall(k) { return kv.get(k) || null; },
    async hdel(k, f) { const h = kv.get(k) || {}; if (!(f in h)) return 0; delete h[f]; return 1; },
    async del(k) { return kv.delete(k) ? 1 : 0; },
    async hincrby(k, f, n) { const h = kv.get(k) || {}; h[f] = Number(h[f] || 0) + n; kv.set(k, h); return h[f]; },
    // Misma lógica que el script Lua de asignar.js
    async eval(_script, [kAsig, kConteos, kGrupos], [cupo, aleatorio, n, g]) {
      if (kv.has(kAsig)) return [Number(kv.get(kAsig)), 0];
      const h = kv.get(kConteos) || {};
      const gr = kv.get(kGrupos) || {};
      const otro = g === 'A' ? 'B' : g === 'B' ? 'A' : '';
      const counts = Array.from({ length: n }, (_, i) => Number(h[i + 1] || 0));
      const elegibles = (respetar) => counts.map((c, i) => i + 1).filter((i) =>
        (cupo === 0 || counts[i - 1] < cupo) && !(respetar && otro && Number(gr[`${i}:${otro}`] || 0) > 0));
      let el = elegibles(true);
      if (!el.length) el = elegibles(false);
      if (!el.length) return [0, 0];
      const min = Math.min(...el.map((i) => counts[i - 1]));
      const cand = el.filter((i) => counts[i - 1] === min);
      const pick = cand[aleatorio % cand.length];
      kv.set(kConteos, { ...h, [pick]: counts[pick - 1] + 1 });
      if (g) kv.set(kGrupos, { ...gr, [`${pick}:${g}`]: Number(gr[`${pick}:${g}`] || 0) + 1 });
      kv.set(kAsig, pick);
      return [pick, 1];
    },
  };
}

let redis;
if (url && token) {
  const { Redis } = require('@upstash/redis');
  redis = new Redis({ url, token });
} else {
  console.warn('[local] Sin credenciales de Redis: usando base en memoria (se pierde al reiniciar).');
  redis = crearFake();
}

// Versión del evento: reiniciar = incrementar la versión (las claves viejas quedan huérfanas).
async function version() {
  return Number((await redis.get('ver')) || 0);
}

// Máximo de personas por equipo. Por defecto 10; CUPO_MAX=0 desactiva el límite.
const n = Number(process.env.CUPO_MAX);
const CUPO = process.env.CUPO_MAX === undefined || process.env.CUPO_MAX === '' || Number.isNaN(n) ? 10 : n;

module.exports = { redis, MESAS, CUPO, version };
