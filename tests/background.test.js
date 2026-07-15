import assert from "node:assert/strict";
import test from "node:test";

function clone(value) {
  return structuredClone(value);
}

function createEvent() {
  const listeners = [];
  return {
    addListener(listener) {
      listeners.push(listener);
    },
    emit(...args) {
      for (const listener of listeners) {
        listener(...args);
      }
    },
    listeners
  };
}

function createStorageArea() {
  const values = {};
  return {
    values,
    async get(key) {
      if (typeof key === "string") {
        return key in values ? { [key]: clone(values[key]) } : {};
      }
      return clone(values);
    },
    async set(items) {
      Object.assign(values, clone(items));
    }
  };
}

function createChromeMock(initialTabs, initialSession = {}) {
  const tabData = new Map(initialTabs.map((tab) => [tab.id, clone(tab)]));
  const onCreated = createEvent();
  const onUpdated = createEvent();
  const onRemoved = createEvent();
  const onReplaced = createEvent();
  const onMessage = createEvent();
  const windowUpdates = [];

  const tabs = {
    onCreated,
    onUpdated,
    onRemoved,
    onReplaced,
    async query() {
      return [...tabData.values()].map(clone);
    },
    async get(tabId) {
      const tab = tabData.get(tabId);
      if (!tab) {
        throw new Error(`No tab with id: ${tabId}.`);
      }
      return clone(tab);
    },
    async update(tabId, changes) {
      const tab = tabData.get(tabId);
      if (!tab) {
        throw new Error(`No tab with id: ${tabId}.`);
      }

      if (changes.active) {
        for (const other of tabData.values()) {
          if (other.windowId === tab.windowId) {
            other.active = false;
          }
        }
      }
      Object.assign(tab, changes);
      if (changes.url) {
        delete tab.pendingUrl;
      }
      return clone(tab);
    },
    async remove(tabIds) {
      for (const tabId of Array.isArray(tabIds) ? tabIds : [tabIds]) {
        if (tabData.delete(tabId)) {
          onRemoved.emit(tabId, { isWindowClosing: false });
        }
      }
    }
  };

  const sessionStorage = createStorageArea();
  Object.assign(sessionStorage.values, clone(initialSession));

  const chrome = {
    storage: { session: sessionStorage },
    tabs,
    windows: {
      async update(windowId, changes) {
        windowUpdates.push({ windowId, changes: clone(changes) });
      }
    },
    runtime: {
      onMessage,
      getURL(path) {
        return `chrome-extension://test-extension/${path}`;
      },
      sendMessage(message) {
        return new Promise((resolve, reject) => {
          const listener = onMessage.listeners[0];
          if (!listener) {
            reject(new Error("No message listener registered."));
            return;
          }
          const timeout = setTimeout(() => reject(new Error("Message response timed out.")), 2_000);
          listener(clone(message), {}, (response) => {
            clearTimeout(timeout);
            resolve(response);
          });
        });
      }
    }
  };

  return {
    chrome,
    tabData,
    windowUpdates,
    createTab(tab) {
      tabData.set(tab.id, clone(tab));
      onCreated.emit(clone(tab));
    },
    navigate(tabId, url) {
      const tab = tabData.get(tabId);
      tab.pendingUrl = url;
      onUpdated.emit(tabId, { status: "loading" }, clone(tab));
    },
    commit(tabId, url) {
      const tab = tabData.get(tabId);
      tab.url = url;
      delete tab.pendingUrl;
      onUpdated.emit(tabId, { url, status: "complete" }, clone(tab));
    }
  };
}

async function waitUntil(predicate, message) {
  const deadline = Date.now() + 2_000;
  while (Date.now() < deadline) {
    if (predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(message);
}

test("service worker intercepts, switches, allows, cleans, and revalidates", async () => {
  const reportUrl = "https://example.com/report";
  const mock = createChromeMock([{
    id: 1,
    windowId: 10,
    active: true,
    title: "Power report",
    url: reportUrl
  }]);
  globalThis.chrome = mock.chrome;

  await import(`../background.js?mock=${Date.now()}`);

  let response = await mock.chrome.runtime.sendMessage({ type: "SCAN_DUPLICATES" });
  assert.equal(response.ok, true);
  assert.equal(response.closableCount, 0);

  mock.createTab({ id: 2, windowId: 20, active: true, url: "about:blank" });
  mock.navigate(2, reportUrl);
  await waitUntil(
    () => mock.tabData.get(2)?.url.startsWith("chrome-extension://test-extension/warning.html"),
    "duplicate navigation should show the warning page"
  );

  response = await mock.chrome.runtime.sendMessage({ type: "GET_PROMPT", tabId: 2 });
  assert.equal(response.prompt.existingTabId, 1);
  assert.equal(response.prompt.existingTitle, "Power report");

  response = await mock.chrome.runtime.sendMessage({ type: "SWITCH_TO_EXISTING", tabId: 2 });
  assert.equal(response.fallbackOpened, false);
  assert.equal(mock.tabData.has(2), false);
  assert.deepEqual(mock.windowUpdates.at(-1), { windowId: 10, changes: { focused: true } });
  assert.equal(mock.tabData.get(1).active, true);

  mock.createTab({ id: 3, windowId: 10, active: true, url: "about:blank" });
  mock.navigate(3, reportUrl);
  await waitUntil(
    () => mock.tabData.get(3)?.url.startsWith("chrome-extension://test-extension/warning.html"),
    "second duplicate should show the warning page"
  );
  response = await mock.chrome.runtime.sendMessage({ type: "OPEN_DUPLICATE", tabId: 3 });
  assert.equal(response.ok, true);
  assert.equal(mock.tabData.get(3).url, reportUrl);

  response = await mock.chrome.runtime.sendMessage({ type: "SCAN_DUPLICATES" });
  assert.equal(response.closableCount, 1);
  assert.equal(response.groups[0].keeper.id, 1);
  assert.deepEqual(response.groups[0].duplicates.map((tab) => tab.id), [3]);

  response = await mock.chrome.runtime.sendMessage({ type: "CLOSE_DUPLICATES" });
  assert.equal(response.closedCount, 1);
  assert.equal(mock.tabData.has(1), true);
  assert.equal(mock.tabData.has(3), false);

  mock.createTab({ id: 4, windowId: 10, active: true, url: "about:blank" });
  mock.navigate(4, "https://example.com/unique");
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(mock.tabData.get(4).url, "about:blank");
  mock.commit(4, "https://example.com/unique");

  mock.createTab({ id: 5, windowId: 10, active: true, url: "about:blank" });
  mock.navigate(5, reportUrl);
  await waitUntil(
    () => mock.tabData.get(5)?.url.startsWith("chrome-extension://test-extension/warning.html"),
    "stale-target scenario should first show a warning"
  );
  mock.commit(1, "https://example.com/different");

  response = await mock.chrome.runtime.sendMessage({ type: "SWITCH_TO_EXISTING", tabId: 5 });
  assert.equal(response.fallbackOpened, true);
  assert.equal(mock.tabData.get(5).url, reportUrl);

  response = await mock.chrome.runtime.sendMessage({ type: "UNKNOWN" });
  assert.equal(response.ok, false);
  assert.match(response.error, /Unknown request/);
});

test("cold-start inventory recognizes a tab created while the worker was asleep", async () => {
  const reportUrl = "https://example.com/report#summary";
  const savedState = {
    duplicateTabGuardSessionV2: {
      sequence: 1,
      tabs: { 1: { order: 1 } }
    }
  };
  const mock = createChromeMock([
    {
      id: 1,
      windowId: 10,
      active: false,
      title: "Existing report",
      status: "complete",
      url: reportUrl
    },
    {
      id: 2,
      windowId: 10,
      active: true,
      title: "Duplicate report",
      status: "complete",
      url: reportUrl
    }
  ], savedState);
  globalThis.chrome = mock.chrome;

  await import(`../background.js?cold-start=${Date.now()}`);
  await waitUntil(
    () => mock.tabData.get(2)?.url.startsWith("chrome-extension://test-extension/warning.html"),
    "cold-start reconciliation should intercept the untracked duplicate"
  );

  const response = await mock.chrome.runtime.sendMessage({ type: "GET_PROMPT", tabId: 2 });
  assert.equal(response.ok, true);
  assert.equal(response.prompt.existingTabId, 1);
});

test("simultaneous cold-start duplicates always retain the older tab", async () => {
  const reportUrl = "https://example.com/report";
  const savedState = {
    duplicateTabGuardSessionV2: {
      sequence: 1,
      tabs: { 1: { order: 1 } }
    }
  };
  const mock = createChromeMock([
    { id: 1, windowId: 10, active: false, status: "complete", url: "about:blank" },
    { id: 2, windowId: 10, active: false, status: "complete", title: "Older", url: reportUrl },
    { id: 3, windowId: 10, active: true, status: "complete", title: "Newer", url: reportUrl }
  ], savedState);
  globalThis.chrome = mock.chrome;

  await import(`../background.js?simultaneous=${Date.now()}`);
  // Chromium may deliver the queued onCreated event after startup inventory.
  mock.chrome.tabs.onCreated.emit(clone(mock.tabData.get(3)));
  await waitUntil(
    () => mock.tabData.get(3)?.url.startsWith("chrome-extension://test-extension/warning.html"),
    "the newer simultaneous duplicate should be intercepted"
  );

  assert.equal(mock.tabData.get(2).url, reportUrl);
  const response = await mock.chrome.runtime.sendMessage({ type: "GET_PROMPT", tabId: 3 });
  assert.equal(response.prompt.existingTabId, 2);
});
