const crypto = require('crypto');
const { redis, MESAS, CUPO, version } = require('./_redis');
const { norm, grupoDe } = require('./_reglas');

// Atómico: devuelve el equipo existente o elige al azar entre los menos ocupados,
// descartando los equipos con integrantes del grupo incompatible (ver _reglas.js).
// KEYS[1]=asignacion  KEYS[2]=hash de conteos  KEYS[3]=hash de grupos ("equipo:grupo" -> cantidad)
// ARGV[1]=cupo (0 = sin límite)  ARGV[2]=entero aleatorio  ARGV[3]=cantidad de equipos
// ARGV[4]=grupo de la persona ('A', 'B' o '')
const LUA = `
local m = redis.call('GET', KEYS[1])
if m then return {tonumber(m), 0} end
local cupo = tonumber(ARGV[1])
local n = tonumber(ARGV[3])
local g = ARGV[4]
local otro = ''
if g == 'A' then otro = 'B' elseif g == 'B' then otro = 'A' end

local counts = {}
for i = 1, n do counts[i] = tonumber(redis.call('HGET', KEYS[2], tostring(i)) or '0') end

local function elegibles(respetar)
  local lista = {}
  for i = 1, n do
    local ok = (cupo == 0 or counts[i] < cupo)
    if ok and respetar and otro ~= '' then
      if tonumber(redis.call('HGET', KEYS[3], i .. ':' .. otro) or '0') > 0 then ok = false end
    end
    if ok then lista[#lista + 1] = i end
  end
  return lista
end

-- Si respetar la incompatibilidad deja sin lugar, se asigna igual (sin error visible).
local el = elegibles(true)
if #el == 0 then el = elegibles(false) end
if #el == 0 then return {0, 0} end

local min = counts[el[1]]
for _, i in ipairs(el) do if counts[i] < min then min = counts[i] end end
local cand = {}
for _, i in ipairs(el) do if counts[i] == min then cand[#cand + 1] = i end end

local pick = cand[(tonumber(ARGV[2]) % #cand) + 1]
redis.call('HINCRBY', KEYS[2], tostring(pick), 1)
if g ~= '' then redis.call('HINCRBY', KEYS[3], pick .. ':' .. g, 1) end
redis.call('SET', KEYS[1], pick)
return {pick, 1}
`;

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

    const [mesa, nueva] = await redis.eval(
      LUA,
      [kAsig, `v${v}:conteos`, `v${v}:grupos`],
      [CUPO, crypto.randomInt(0, 1_000_000), MESAS, grupoDe(apellido)]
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
