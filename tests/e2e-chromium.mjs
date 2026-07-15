import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = process.env.EXTENSION_ROOT
  ? path.resolve(process.env.EXTENSION_ROOT)
  : REPOSITORY_ROOT;
const MAX_WORKER_HEAP_BYTES = 12 * 1024 * 1024;
const MAX_INTERACTIVE_HEAP_BYTES = 24 * 1024 * 1024;

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function firstExistingPath(paths) {
  for (const candidate of paths.filter(Boolean)) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Continue to the next supported browser location.
    }
  }
  return null;
}

async function findBrowser() {
  if (process.platform === "win32") {
    return firstExistingPath([
      process.env.BROWSER_BINARY,
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
    ]);
  }

  return firstExistingPath([
    process.env.BROWSER_BINARY,
    "/usr/bin/microsoft-edge",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  ]);
}

async function reservePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function poll(action, description, timeout = 12_000) {
  const deadline = Date.now() + timeout;
  let lastError;

  while (Date.now() < deadline) {
    try {
      const result = await action();
      if (result) {
        return result;
      }
    } catch (error) {
      lastError = error;
    }
    await delay(100);
  }

  throw new Error(`${description} timed out${lastError ? `: ${lastError.message}` : ""}`);
}

class CdpSession {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();

    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (!message.id || !this.pending.has(message.id)) {
        return;
      }

      const { resolve, reject } = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (message.error) {
        reject(new Error(message.error.message));
      } else {
        resolve(message.result);
      }
    });

    socket.addEventListener("close", () => {
      for (const { reject } of this.pending.values()) {
        reject(new Error("DevTools connection closed."));
      }
      this.pending.clear();
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", () => reject(new Error("Unable to open DevTools connection.")), {
        once: true
      });
    });
    return new CdpSession(socket);
  }

  command(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.command("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (result.exceptionDetails) {
      throw new Error(
        result.exceptionDetails.exception?.description ||
        result.exceptionDetails.text ||
        "Runtime evaluation failed."
      );
    }
    return result.result.value;
  }

  close() {
    this.socket.close();
  }
}

async function terminateBrowser(browser) {
  if (!browser || browser.exitCode !== null) {
    return;
  }

  if (process.platform === "win32") {
    await new Promise((resolve) => {
      const killer = spawn("taskkill", ["/pid", String(browser.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true
      });
      killer.once("exit", resolve);
      killer.once("error", resolve);
    });
  } else {
    browser.kill("SIGTERM");
  }
}

const browserPath = await findBrowser();
assert.ok(browserPath, "Set BROWSER_BINARY to a current Chrome or Edge executable.");

const profilePath = await mkdtemp(path.join(os.tmpdir(), "duplicate-tab-guard-e2e-"));
const debuggingPort = await reservePort();
const base = `http://127.0.0.1:${debuggingPort}`;
let browser;
let server;
let openSession;
let warningHeapUsed = 0;
let popupHeapUsed = 0;

try {
  server = http.createServer((_request, response) => {
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": "text/html; charset=utf-8"
    });
    response.end("<!doctype html><title>Project status dashboard</title><h1>Project status dashboard</h1>");
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const testUrl = `http://dashboard.localhost:${server.address().port}/planning?view=quarterly#summary`;

  browser = spawn(browserPath, [
    "--headless=new",
    "--no-first-run",
    "--disable-default-apps",
    `--remote-debugging-port=${debuggingPort}`,
    `--user-data-dir=${profilePath}`,
    `--disable-extensions-except=${ROOT}`,
    `--load-extension=${ROOT}`,
    "about:blank"
  ], {
    stdio: "ignore",
    windowsHide: true
  });

  const targets = async () => {
    const response = await fetch(`${base}/json/list`);
    assert.equal(response.ok, true, "DevTools target listing should succeed");
    return response.json();
  };
  const openTab = async (url) => {
    const response = await fetch(`${base}/json/new?${encodeURIComponent(url)}`, { method: "PUT" });
    assert.equal(response.ok, true, "DevTools should create a browser tab");
    return response.json();
  };

  const worker = await poll(async () => (
    (await targets()).find((target) => (
      target.type === "service_worker" && target.url.endsWith("/background.js")
    ))
  ), "extension service worker startup");
  const extensionId = new URL(worker.url).host;
  const warningPrefix = `chrome-extension://${extensionId}/warning.html`;

  // Complete first-install inventory before exercising normal user behavior.
  await poll(async () => {
    const readyWorker = (await targets()).find((target) => (
      target.type === "service_worker" && target.url.endsWith("/background.js")
    ));
    if (!readyWorker) {
      return false;
    }
    const session = await CdpSession.connect(readyWorker.webSocketDebuggerUrl);
    try {
      const state = await session.evaluate(
        "chrome.storage.session.get('duplicateTabGuardSessionV2')"
      );
      return Boolean(state.duplicateTabGuardSessionV2);
    } finally {
      session.close();
    }
  }, "first-install inventory");

  await openTab(testUrl);
  const firstPage = await poll(async () => (
    (await targets()).find((target) => target.type === "page" && target.url === testUrl)
  ), "first page navigation");
  const firstPageSession = await CdpSession.connect(firstPage.webSocketDebuggerUrl);
  try {
    await poll(async () => firstPageSession.evaluate(
      "document.readyState === 'complete' && document.title === 'Project status dashboard'"
    ), "first page rendering");
  } finally {
    firstPageSession.close();
  }

  await openTab(testUrl);
  let warning;
  try {
    warning = await poll(async () => (
      (await targets()).find((target) => target.type === "page" && target.url.startsWith(warningPrefix))
    ), "duplicate warning");
  } catch (error) {
    const debugTargets = await targets();
    const debugWorker = debugTargets.find((target) => (
      target.type === "service_worker" && target.url.endsWith("/background.js")
    ));
    let sessionState = "worker unavailable";
    if (debugWorker) {
      const debugSession = await CdpSession.connect(debugWorker.webSocketDebuggerUrl);
      sessionState = JSON.stringify({
        storage: await debugSession.evaluate("chrome.storage.session.get()"),
        tabs: await debugSession.evaluate("chrome.tabs.query({})")
      });
      debugSession.close();
    }
    console.error("Open page URLs:", debugTargets.filter((target) => target.type === "page").map((target) => target.url));
    console.error("Extension session:", sessionState);
    throw error;
  }

  openSession = await CdpSession.connect(warning.webSocketDebuggerUrl);
  await poll(async () => openSession.evaluate(
    "!document.querySelector('#open-button').disabled && document.querySelector('#existing-title').textContent !== 'Loading…'"
  ), "warning-page initialization");
  assert.equal(
    await openSession.evaluate("document.querySelector('#existing-title').textContent"),
    "Project status dashboard"
  );
  if (process.env.STORE_SCREENSHOT) {
    const screenshotPath = path.resolve(process.env.STORE_SCREENSHOT);
    await mkdir(path.dirname(screenshotPath), { recursive: true });
    await openSession.command("Page.enable");
    await openSession.command("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    });
    const screenshot = await openSession.command("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false
    });
    await writeFile(screenshotPath, Buffer.from(screenshot.data, "base64"));
    console.log(`Store screenshot: ${screenshotPath}`);
  }
  const promptState = await openSession.evaluate(
    "chrome.tabs.getCurrent().then((tab) => chrome.runtime.sendMessage({type: 'GET_PROMPT', tabId: tab.id}))"
  );
  assert.equal(promptState.ok, true);
  assert.equal(promptState.prompt.requestedUrl, testUrl);
  warningHeapUsed = (await openSession.command("Runtime.getHeapUsage")).usedSize;
  await openSession.evaluate("document.querySelector('#open-button').click(); true");

  try {
    await poll(async () => (
      (await targets()).filter((target) => target.type === "page" && target.url === testUrl).length === 2
    ), "opening an intentional duplicate");
  } catch (error) {
    const debugTargets = await targets();
    console.error("Page URLs after open choice:", debugTargets.filter((target) => target.type === "page").map((target) => target.url));
    const debugWorker = debugTargets.find((target) => target.type === "service_worker" && target.url.endsWith("/background.js"));
    if (debugWorker) {
      const debugSession = await CdpSession.connect(debugWorker.webSocketDebuggerUrl);
      console.error("Session after open choice:", JSON.stringify(await debugSession.evaluate("chrome.storage.session.get()")));
      debugSession.close();
    }
    throw error;
  }
  openSession.close();
  openSession = null;

  const popupTarget = await openTab(`chrome-extension://${extensionId}/popup.html`);
  const popupSession = await CdpSession.connect(popupTarget.webSocketDebuggerUrl);
  await poll(async () => popupSession.evaluate(`(
    !document.querySelector('#close-button').disabled &&
    document.querySelector('#count').textContent === '1 duplicate found'
  )`), "popup duplicate scan");
  popupHeapUsed = (await popupSession.command("Runtime.getHeapUsage")).usedSize;
  await popupSession.evaluate("document.querySelector('#close-button').click(); true");

  await poll(async () => (
    (await targets()).filter((target) => target.type === "page" && target.url === testUrl).length === 1
  ), "on-demand duplicate cleanup");
  await poll(async () => popupSession.evaluate(
    "document.querySelector('#count').textContent === 'No duplicates found'"
  ), "popup cleanup refresh");
  popupSession.close();

  await openTab(testUrl);
  warning = await poll(async () => (
    (await targets()).find((target) => target.type === "page" && target.url.startsWith(warningPrefix))
  ), "second duplicate warning");
  openSession = await CdpSession.connect(warning.webSocketDebuggerUrl);
  await poll(async () => openSession.evaluate("!document.querySelector('#switch-button').disabled"), (
    "switch button initialization"
  ));
  await openSession.evaluate("document.querySelector('#switch-button').click(); true");
  openSession = null;

  await poll(async () => {
    const pages = await targets();
    return (
      pages.filter((target) => target.type === "page" && target.url === testUrl).length === 1 &&
      !pages.some((target) => target.type === "page" && target.url.startsWith(warningPrefix))
    );
  }, "switching to the existing tab");

  const currentWorker = await poll(async () => (
    (await targets()).find((target) => target.type === "service_worker" && target.url.endsWith("/background.js"))
  ), "service worker memory measurement");
  const workerSession = await CdpSession.connect(currentWorker.webSocketDebuggerUrl);
  const heap = await workerSession.command("Runtime.getHeapUsage");
  workerSession.close();
  assert.ok(
    heap.usedSize < MAX_WORKER_HEAP_BYTES,
    `service-worker heap ${heap.usedSize} should remain below ${MAX_WORKER_HEAP_BYTES} bytes`
  );
  const peakInteractiveHeap = heap.usedSize + Math.max(warningHeapUsed, popupHeapUsed);
  assert.ok(
    peakInteractiveHeap < MAX_INTERACTIVE_HEAP_BYTES,
    `combined interactive heap ${peakInteractiveHeap} should remain below ${MAX_INTERACTIVE_HEAP_BYTES} bytes`
  );

  console.log(`Browser: ${path.basename(browserPath)}`);
  console.log("Duplicate intercept: PASS");
  console.log("Open duplicate: PASS");
  console.log("On-demand cleanup: PASS");
  console.log("Switch to existing: PASS");
  console.log(`Service-worker heap: ${(heap.usedSize / 1024 / 1024).toFixed(2)} MiB`);
  console.log(`Warning-page heap: ${(warningHeapUsed / 1024 / 1024).toFixed(2)} MiB`);
  console.log(`Popup heap: ${(popupHeapUsed / 1024 / 1024).toFixed(2)} MiB`);
  console.log(`Peak combined extension JS heap: ${(peakInteractiveHeap / 1024 / 1024).toFixed(2)} MiB`);
} finally {
  openSession?.close();
  await new Promise((resolve) => server?.close(resolve) ?? resolve());
  await terminateBrowser(browser);
  await delay(300);
  await rm(profilePath, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
