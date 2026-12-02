// Servidor local para probar sin desplegar: node dev-server.js
// Sirve los archivos estáticos y ejecuta las funciones de /api.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

process.env.ADMIN_KEY = process.env.ADMIN_KEY || 'admin';
const PORT = process.env.PORT || 3000;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host}`);

  if (u.pathname.startsWith('/api/')) {
    const nombre = u.pathname.slice(5).replace(/[^a-z_]/gi, '');
    const file = path.join(__dirname, 'api', nombre + '.js');
    if (nombre.startsWith('_') || !fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
    let body = '';
    for await (const c of req) body += c;
    try { req.body = body ? JSON.parse(body) : {}; } catch { req.body = {}; }
    req.query = Object.fromEntries(u.searchParams);
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    return require(file)(req, res);
  }

  const rel = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
  const file = path.join(__dirname, rel);
  if (!file.startsWith(__dirname) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.statusCode = 404; return res.end('No encontrado');
  }
  res.setHeader('Content-Type', TIPOS[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => {
  console.log(`Invitado: http://localhost:${PORT}/`);
  console.log(`Panel:    http://localhost:${PORT}/admin.html  (clave: ${process.env.ADMIN_KEY})`);
  console.log(`QR:       http://localhost:${PORT}/qr.html`);
});
