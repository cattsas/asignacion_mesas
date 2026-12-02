# Asignación de equipos – Despedida del año

Cada invitado escanea el QR, toca "Descubrir mi equipo" y recibe un equipo del 1 al 8.
Reparto balanceado (siempre entre los equipos menos ocupados); si vuelve a escanear desde el mismo celular ve el mismo equipo.

## Puesta en marcha
1. Subir esta carpeta a un proyecto de Vercel (`npx vercel`).
2. En Vercel → Storage / Marketplace: crear una base **Upstash Redis** y conectarla al proyecto
   (define `KV_REST_API_URL` y `KV_REST_API_TOKEN`, o `UPSTASH_REDIS_REST_URL/TOKEN`).
3. Variables de entorno:
   - `ADMIN_KEY` (obligatoria): clave del panel `/admin.html`.
   - `CUPO_MAX` (opcional): máximo de personas por equipo. Sin valor = 10. `0` = sin límite.
4. Desplegar (`npx vercel --prod`).
5. Abrir `/qr.html` en el dominio final e imprimir el QR.

## Páginas
- `/` – vista del invitado
- `/admin.html` – ocupación por equipo (requiere `ADMIN_KEY`), con botón para reiniciar el evento
- `/qr.html` – QR de la URL pública

## Estilo
Tokens de `catabot/DESIGN.md` en `styles.css` (verde institucional, filete dorado, tipografía del sistema).
