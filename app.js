(function () {
  // La mesa se identifica por nombre y apellido (lo resuelve el servidor).
  // Se recuerdan en este dispositivo solo para mostrar la mesa sin volver a tipear.
  const KEY = 'mesa_persona';
  const $ = (id) => document.getElementById(id);

  function mostrar(mesa, nueva) {
    $('inicio').hidden = true;
    $('resultado').hidden = false;
    $('diversion').hidden = false;
    $('mesa-num').textContent = mesa;
    $('pill').textContent = nueva ? 'Mesa asignada' : 'Tu mesa asignada';
  }

  function error(texto) {
    const e = $('error');
    e.textContent = texto;
    e.hidden = false;
  }

  async function asignar() {
    const btn = $('btn');
    btn.disabled = true;
    $('error').hidden = true;
    $('btn-txt').textContent = 'Asignando…';
    btn.insertAdjacentHTML('afterbegin', '<span class="spinner" id="sp"></span>');
    try {
      const r = await fetch('/api/asignar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: $('nombre').value.trim(),
          apellido: $('apellido').value.trim(),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        try {
          localStorage.setItem(KEY, JSON.stringify({ nombre: $('nombre').value.trim(), apellido: $('apellido').value.trim() }));
        } catch (e) {}
        return mostrar(d.mesa, d.nueva);
      }
      if (r.status === 409) $('modal-llenas').showModal();
      else error('No pudimos asignarte una mesa. Intentá de nuevo.');
    } catch (e) {
      error('Sin conexión. Revisá tu internet e intentá de nuevo.');
    }
    const sp = $('sp'); if (sp) sp.remove();
    $('btn-txt').textContent = 'Descubrir mi mesa';
    validar();
  }

  // El botón se habilita solo con nombre y apellido completos.
  function validar() {
    $('btn').disabled = !($('nombre').value.trim() && $('apellido').value.trim());
  }
  $('nombre').addEventListener('input', validar);
  $('apellido').addEventListener('input', validar);
  $('btn').addEventListener('click', asignar);
  $('modal-cerrar').addEventListener('click', () => $('modal-llenas').close());
  validar();

  // Los navegadores solo dejan cerrar por script las pestañas abiertas por script:
  // si no se puede cerrar, se deja la pestaña en blanco.
  $('salir').addEventListener('click', () => {
    window.close();
    setTimeout(() => location.replace('about:blank'), 200);
  });

  // Si ya tiene mesa, mostrarla sin pedir otro clic (consulta de solo lectura).
  const previo = (() => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } })();
  if (previo && previo.nombre && previo.apellido) {
    const qs = new URLSearchParams({ nombre: previo.nombre, apellido: previo.apellido });
    fetch('/api/asignar?' + qs)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && d.mesa) mostrar(d.mesa, false); })
      .catch(() => {});
  }
})();
