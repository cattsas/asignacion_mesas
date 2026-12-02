const crypto = require('crypto');
const { redis, MESAS, CUPO, version } = require('./_redis');

// Atómico: devuelve el equipo existente o elige al azar entre los menos ocupados.
// KEYS[1]=asignacion  KEYS[2]=hash de conteos
// ARGV[1]=cupo (0 = sin límite)  ARGV[2]=entero aleatorio  ARGV[3]=cantidad de equipos
const LUA = `
local m = redis.call('GET', KEYS[1])
if m then return {tonumber(m), 0} end
local cupo = tonumber(ARGV[1])
local n = tonumber(ARGV[3])
local min = nil
local counts = {}
for i = 1, n do
  local c = tonumber(redis.call('HGET', KEYS[2], tostring(i)) or '0')
  counts[i] = c
  if min == nil or c < min then min = c end
end
if cupo > 0 and min >= cupo then return {0, 0} end
local cand = {}
for i = 1, n do if counts[i] == min then cand[#cand + 1] = i end end
local pick = cand[(tonumber(ARGV[2]) % #cand) + 1]
redis.call('HINCRBY', KEYS[2], tostring(pick), 1)
redis.call('SET', KEYS[1], pick)
return {pick, 1}
`;

// "José  Pérez" y "jose perez" son la misma persona: sin tildes, minúsculas, espacios simples.
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const v = await version();
    const src = req.method === 'POST' ? (req.body || {}) : (req.query || {});
    const nombre = String(src.nombre || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    const apellido = String(src.apellido || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    if (!norm(nombre) || !norm(apellido)) return res.status(400).json({ error: 'nombre y apellido requeridos' });
    const token = `${norm(apellido)}|${norm(nombre)}`; // identidad de la persona
    const kAsig = `v${v}:asig:${token}`;

    // GET: solo consulta, nunca asigna.
    if (req.method === 'GET') {
      const m = await redis.get(kAsig);
      return m ? res.json({ mesa: Number(m), nueva: false }) : res.status(404).json({ error: 'sin equipo' });
    }
    if (req.method !== 'POST') return res.status(405).end();

    const cupo = CUPO;
    const [mesa, nueva] = await redis.eval(
      LUA, [kAsig, `v${v}:conteos`], [cupo, crypto.randomInt(0, 1_000_000), MESAS]
    );
    if (!mesa) return res.status(409).json({ error: 'equipos completos' });
    if (Number(nueva) === 1) {
      await redis.hset(`v${v}:personas`, { [token]: JSON.stringify({ nombre, apellido, mesa: Number(mesa) }) });
    }
    return res.json({ mesa: Number(mesa), nueva: Number(nueva) === 1 });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'error interno' });
  }
};
