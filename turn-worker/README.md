# Servidor TURN propio (Cloudflare) para el escaneo con el móvil

## Por qué

Cuando el ordenador y el móvil están en redes muy distintas (ordenador por cable de un
centro escolar, escritorio remoto, móvil con datos), la conexión directa entre los dos
no pasa y hace falta un servidor **TURN** que reenvíe el tráfico.

El TURN del proyecto original solo entrega credenciales a sus propios dominios
(`proxy/turncredentials.php`). Desde GitHub Pages se rechazan, la aplicación se queda
sin TURN y el móvil no conecta en el colegio (en casa sí, porque allí basta la
conexión directa).

Este Worker de Cloudflare hace el mismo papel que `turncredentials.php`, pero con el
servicio TURN de Cloudflare: guarda la clave de la API y entrega al navegador un
usuario y una contraseña **temporales** (4 h por defecto), solo si la petición viene
de la dirección del fork.

## Instalación (una vez, desde el navegador)

### 1. Crear la clave TURN

Panel de Cloudflare → **Realtime** (antes «Calls») → **TURN Server** → **Create**.
Ponle un nombre (p. ej. `qcmcam`) y copia los dos valores que aparecen:

- **Turn Token ID** → será `TURN_KEY_ID`
- **API Token** → será `TURN_KEY_API_TOKEN` (solo se muestra una vez)

### 2. Crear el Worker

**Workers & Pages** → **Create** → **Worker** («Start with Hello World») →
nombre `qcmcam-turn` → **Deploy**. Luego **Edit code**, borra todo, pega el
contenido de [`worker.js`](worker.js) y pulsa **Deploy**.

### 3. Configurar el Worker

En el Worker → **Settings** → **Variables and Secrets** → **Add**:

| Nombre | Tipo | Valor |
| --- | --- | --- |
| `TURN_KEY_ID` | Text | el Turn Token ID del paso 1 |
| `TURN_KEY_API_TOKEN` | **Secret** | el API Token del paso 1 |
| `ALLOWED_ORIGINS` | Text (opcional) | `https://ravioligit.github.io` (es el valor por defecto) |
| `TURN_TTL_SECONDS` | Text (opcional) | `14400` (4 h, valor por defecto) |

`ALLOWED_ORIGINS` admite varias direcciones separadas por comas, sin la ruta ni la
barra final. Para probar en local añade `http://localhost:5173`.

Copia la dirección del Worker: `https://qcmcam-turn.<tu-subdominio>.workers.dev`.

### 4. Decirle a la aplicación dónde está

El fork ya trae la dirección del Worker desplegado
(`https://qcmcam-turn.pollofocus-amigos-usuario.workers.dev`, en
`src/lib/ts/services/peerServerConfig.ts`). Solo hace falta este paso si cambias
de Worker:

En GitHub, en el repositorio → **Settings** → **Secrets and variables** →
**Actions** → pestaña **Variables** → **New repository variable**:

- Nombre: `TURN_CREDENTIALS_ENDPOINT`
- Valor: la dirección del Worker del paso 3

Después vuelve a publicar: **Actions** → «Desplegar en GitHub Pages» →
**Run workflow** (o haz push a `fork-primaria`).

En local, lo mismo con un archivo `.env.local` (no se sube a git):

```
VITE_TURN_CREDENTIALS_ENDPOINT=https://qcmcam-turn.<tu-subdominio>.workers.dev
```

## Comprobar que funciona

Abre la aplicación publicada, pulsa F12 → **Consola** y pega:

```js
fetch('https://qcmcam-turn.<tu-subdominio>.workers.dev', { headers: { 'X-Requested-With': 'qcmcam2' } })
  .then(r => r.json()).then(console.log)
```

Debe mostrar `iceServers` con URLs `turn:`/`turns:turn.cloudflare.com` y un `username`.
Si no hay TURN, la aplicación escribe en la consola
«Sin credenciales TURN: solo STUN…» al emparejar el móvil.

Respuestas de error del Worker (campo `code`):

- `origin_not_allowed`: la dirección de la aplicación no está en `ALLOWED_ORIGINS`.
- `missing_config`: faltan `TURN_KEY_ID` o `TURN_KEY_API_TOKEN`.
- `upstream_error`: Cloudflare rechazó la clave (revisa los dos valores del paso 1).

## Despliegue alternativo por línea de comandos

```sh
cd turn-worker
npx wrangler login
npx wrangler secret put TURN_KEY_ID
npx wrangler secret put TURN_KEY_API_TOKEN
npx wrangler deploy
```

`wrangler.toml` fija `ALLOWED_ORIGINS` y `TURN_TTL_SECONDS`, que al desplegar así
sustituyen a los que se hayan puesto en el panel.

## Coste y seguridad

- El TURN de Cloudflare tiene un tramo gratuito mensual muy amplio para este uso (los
  votos son mensajes de pocos bytes; solo pasa por el TURN cuando la conexión directa
  falla). Consulta las condiciones actuales en la página de precios de Cloudflare
  Realtime.
- La clave de la API nunca llega al navegador; las credenciales que sí llegan caducan.
- La comprobación del origen frena a otras webs, no a un script que falsifique la
  cabecera `Origin`. Si vieras un consumo anómalo, borra la clave TURN y crea otra
  (paso 1), o añade una regla de limitación de peticiones al Worker en el panel de
  Cloudflare.
