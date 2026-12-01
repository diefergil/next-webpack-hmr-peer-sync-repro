# Next.js Webpack HMR: a new client reloads an existing client

Two App Router pages reproduce a development-only state reset with the stock Next.js package. There are no source edits or server restarts during the reproduction, and no application services or third-party providers.

## Run

Requires Node.js supported by Next.js. Start from a fresh checkout so `/b` is not already compiled:

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm run dev
```

In another terminal:

```sh
npm run reproduce
```

The probe opens `/a` in Chromium, clicks its counter to `Count 1`, requests `/b` over HTTP to compile it, then opens `/b` in a second browser context. Compiling `/b` alone preserves `Count 1`. When the second context joins HMR, the first context unexpectedly reloads and shows `Count 0`. The assertion exits with an error when the bug reproduces.

Expected: opening another browser context preserves the first context's state.

Actual: the first context receives another `sync` message and reloads. The probe prints the SYNC/BUILT hash sequence and the browser navigation reason.

## Manual reproduction

1. Start a fresh development server with `npm run dev`.
2. Open `http://127.0.0.1:3360/a` in a browser window and click the counter once.
3. In a terminal, run `curl --silent http://127.0.0.1:3360/b > /dev/null`. The first window should still show `Count 1`.
4. Open `http://127.0.0.1:3360/b` in a separate private browser window. The first window unexpectedly reloads and resets to `Count 0`.

Restart the development server before each reproduction to restore the compilation order.

## Versions checked

- Next.js `16.4.6`: reproduced.
- Next.js `16.5.0-canary.75`: reproduced; this repository pins that canary.
- Node.js `24.15.0`, React/React DOM `19.2.0`, Chromium `145.0.7632.6`, macOS arm64.

To check the stable version, stop the server, install `next@16.4.6` with `--ignore-scripts`, and start the server again.

This reproduction was prepared with AI assistance. It does not contain a vendor patch.
