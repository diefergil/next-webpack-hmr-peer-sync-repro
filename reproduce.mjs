import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:3360";
const browser = await chromium.launch();
const events = [];
const pendingTimers = new Set();

function signal(label) {
  let resolve;
  let timer;
  const promise = new Promise((done, reject) => {
    resolve = done;
    timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label}`)), 60_000);
    pendingTimers.add(timer);
  }).finally(() => {
    clearTimeout(timer);
    pendingTimers.delete(timer);
  });
  return { promise, resolve };
}

try {
  const contextA = await browser.newContext();
  const a = await contextA.newPage();
  const counter = a.getByRole("button", { name: /^Count \d+$/ });
  const cdpA = await contextA.newCDPSession(a);
  await cdpA.send("Page.enable");
  await cdpA.send("Network.enable");
  const built = signal("A to receive BUILT after compiling /b");
  cdpA.on("Page.frameRequestedNavigation", event => {
    events.push({ client: "A", kind: "navigation", reason: event.reason });
  });
  cdpA.on("Network.webSocketFrameReceived", event => {
    let message;
    try { message = JSON.parse(event.response.payloadData); } catch { return; }
    if (["sync", "built"].includes(message.type)) {
      events.push({ client: "A", kind: message.type, hash: message.hash });
    }
    if (message.type === "built") built.resolve();
  });

  await a.goto(`${origin}/a`);
  await a.getByRole("button", { name: "Count 0", exact: true }).click();
  const before = (await counter.textContent()).trim();

  // An HTTP request compiles the second route without connecting another HMR client.
  const [response] = await Promise.all([a.request.get(`${origin}/b`), built.promise]);
  assert.equal(response.status(), 200);
  const afterCompile = (await counter.textContent()).trim();
  assert.equal(afterCompile, before, "Compiling /b alone must preserve A's counter");

  const contextB = await browser.newContext();
  const b = await contextB.newPage();
  const cdpB = await contextB.newCDPSession(b);
  await cdpB.send("Network.enable");
  const syncB = signal("B's initial SYNC");
  cdpB.on("Network.webSocketFrameReceived", event => {
    let message;
    try { message = JSON.parse(event.response.payloadData); } catch { return; }
    if (message.type === "sync") {
      events.push({ client: "B", kind: message.type, hash: message.hash });
      syncB.resolve();
    }
  });

  const navigation = a.waitForEvent("framenavigated", {
    predicate: frame => frame === a.mainFrame(),
    timeout: 2_000,
  }).then(() => true).catch(() => false);

  await Promise.all([b.goto(`${origin}/b`), syncB.promise]);
  const reloadedAfterJoin = await navigation;
  const afterJoin = (await counter.textContent()).trim();
  console.log(JSON.stringify({ browser: browser.version(), before, afterCompile, afterJoin, reloadedAfterJoin, events }, null, 2));

  assert.equal(afterJoin, before, "Opening B must not reload A and erase its state");
  assert.equal(reloadedAfterJoin, false, "A must not navigate when another HMR client joins");
} finally {
  for (const timer of pendingTimers) clearTimeout(timer);
  await browser.close();
}
