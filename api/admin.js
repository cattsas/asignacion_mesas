const crypto = require('crypto');
const { redis, MESAS, CUPO, version } = require('./_redis');
const { grupoDe } = require('./_reglas');

function claveValida(k) {
  const esperada = process.env.ADMIN_KEY || '';
  const a = Buffer.from(String(k || ''));
  const b = Buffer.from(esperada);
  return esperada.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const key = req.headers['x-admin-key'] || (req.query && req.query.key);
  if (!claveValida(key)) return res.status(401).json({ error: 'no autorizado' });
  try {
    if (req.method === 'POST' && req.query.accion === 'reset') {
      await redis.incr('ver');
      return res.json({ ok: true });
    }
    const v = await version();

    // Eliminar un integrante: libera su lugar y permite que se registre de nuevo.
    if (req.method === 'POST' && req.query.accion === 'eliminar') {
      const id = String((req.body && req.body.id) || '');
      if (!id) return res.status(400).json({ error: 'falta id' });
      const reg = (await redis.hgetall(`v${v}:personas`)) || {};
      let p = reg[id];
      if (typeof p === 'string') { try { p = JSON.parse(p); } catch { p = null; } }
      if (!p) return res.status(404).json({ error: 'no existe' });
      // Solo descuenta si realmente lo borró (evita descontar dos veces).
      if (await redis.hdel(`v${v}:personas`, id)) {
        await redis.del(`v${v}:asig:${id}`);
        await redis.hincrby(`v${v}:conteos`, String(p.mesa), -1);
        const g = grupoDe(p.apellido);
        if (g) await redis.hincrby(`v${v}:grupos`, `${p.mesa}:${g}`, -1);
      }
      return res.json({ ok: true });
    }

    const h = (await redis.hgetall(`v${v}:conteos`)) || {};
    const reg = (await redis.hgetall(`v${v}:personas`)) || {};
    const integrantes = Array.from({ length: MESAS }, () => []);
    for (const [id, val] of Object.entries(reg)) {
      let p = val;
      if (typeof p === 'string') { try { p = JSON.parse(p); } catch { continue; } }
      if (p && integrantes[p.mesa - 1]) integrantes[p.mesa - 1].push({ id, nombre: p.nombre, apellido: p.apellido });
    }
    const mesas = Array.from({ length: MESAS }, (_, i) => ({
      mesa: i + 1,
      personas: Number(h[i + 1] || 0),
      integrantes: integrantes[i].sort((a, b) =>
        (a.apellido + a.nombre).localeCompare(b.apellido + b.nombre, 'es')),
    }));
    const total = mesas.reduce((s, m) => s + m.personas, 0);
    return res.json({ mesas, total, cupo: CUPO });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'error interno' });
  }
};
