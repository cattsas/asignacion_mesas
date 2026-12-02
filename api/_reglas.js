// "José  Pérez" y "jose perez" son lo mismo: sin tildes, minúsculas, espacios simples.
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

// Incompatibilidades: un apellido del grupo A no puede quedar en el mismo equipo
// que uno del grupo B (dentro de un mismo grupo no hay restricción).
// Se aplica en silencio al sortear: el invitado nunca ve un aviso.
const GRUPO_A = ['tisera', 'bayugar'];
const GRUPO_B = ['carrin', 'manriquez', 'veyga'];

// Devuelve 'A', 'B' o '' (sin restricción). Compara por palabra completa,
// así también detecta apellidos compuestos como "Tisera Pérez".
function grupoDe(apellido) {
  const palabras = norm(apellido).split(' ');
  if (palabras.some((p) => GRUPO_A.includes(p))) return 'A';
  if (palabras.some((p) => GRUPO_B.includes(p))) return 'B';
  return '';
}

module.exports = { norm, grupoDe };
