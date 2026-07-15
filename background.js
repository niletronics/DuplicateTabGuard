import {
  chooseExistingTab,
  countClosableTabs,
  groupDuplicateTabs
} from "./lib/duplicates.js";
import { normalizeWebUrl } from "./lib/url.js";

const SESSION_KEY = "duplicateTabGuardSessionV2";

// One record per open tab: { order, candidate?, prompt? }.
// A single map minimizes persistent service-worker state while retaining enough
// information to identify newly opened tabs and keep the oldest duplicate.
const tabState = new Map();
const processingTabs = new Set();
const reconciledTabs = new Set();

let sequence = 0;
let persistQueue = Promise.resolve();
let initializationPromise;

function mapFromObject(object = {}) {
  return new Map(
    Object.entries(object).map(([key, value]) => [Number(key), value])
  );
}

function persistSession() {
  const snapshot = {
    sequence,
    tabs: Object.fromEntries(tabState.entries())
  };

  persistQueue = persistQueue
    .then(() => chrome.storage.session.set({ [SESSION_KEY]: snapshot }))
    .catch((error) => console.error("Unable to save session state", error));
  return persistQueue;
}

async function initialize() {
  const [sessionResult, tabs] = await Promise.all([
    chrome.storage.session.get(SESSION_KEY),
    chrome.tabs.query({})
  ]);

  const saved = sessionResult[SESSION_KEY] || {};
  const savedTabs = mapFromObject(saved.tabs);
  const hasSavedInventory = saved.tabs && typeof saved.tabs === "object";
  const newTabs = [];
  sequence = Number.isSafeInteger(saved.sequence) ? saved.sequence : 0;

  for (const tab of tabs) {
    const record = savedTabs.get(tab.id);
    if (record && Number.isSafeInteger(record.order)) {
      tabState.set(tab.id, record);
      sequence = Math.max(sequence, record.order);
    } else {
      const record = { order: ++sequence };
      if (hasSavedInventory) {
        record.candidate = true;
        newTabs.push(tab);
        reconciledTabs.add(tab.id);
      }
      tabState.set(tab.id, record);
    }
  }

  await persistSession();

  // A service worker can wake after a newly created tab already exists. Tabs
  // missing from the saved same-session inventory are therefore evaluated here
  // as well as through normal tab events.
  for (const tab of newTabs) {
    const url = tab.pendingUrl || tab.url;
    if (normalizeWebUrl(url)) {
      await evaluateCandidate(tab.id, url, tab.status === "complete");
    }
  }
}

async function allDuplicateGroups() {
  return groupDuplicateTabs(await chrome.tabs.query({}), tabState);
}

async function findExistingMatches(tabId, requestedUrl) {
  const normalized = normalizeWebUrl(requestedUrl);
  if (!normalized) {
    return [];
  }

  return (await chrome.tabs.query({})).filter((tab) => (
    tab.id !== tabId &&
    normalizeWebUrl(tab.pendingUrl || tab.url) === normalized
  ));
}

async function evaluateCandidate(tabId, requestedUrl, committed = false) {
  const record = tabState.get(tabId);
  if (!record?.candidate || processingTabs.has(tabId) || !normalizeWebUrl(requestedUrl)) {
    return;
  }

  processingTabs.add(tabId);

  try {
    const currentTab = await chrome.tabs.get(tabId);
    // The committed event can omit a URL fragment even though tabs.get() has
    // the complete address. Prefer the live tab value once navigation commits.
    const liveUrl = currentTab.pendingUrl || currentTab.url;
    const comparableUrl = committed && normalizeWebUrl(liveUrl) ? liveUrl : requestedUrl;
    const matches = (await findExistingMatches(tabId, comparableUrl)).filter((tab) => {
      const otherOrder = tabState.get(tab.id)?.order;
      return !Number.isSafeInteger(otherOrder) || otherOrder < record.order;
    });

    if (matches.length) {
      const existing = chooseExistingTab(matches, currentTab, tabState);
      delete record.candidate;
      record.prompt = {
        requestedUrl: comparableUrl,
        existingTabId: existing.id,
        existingTitle: existing.title || "Untitled tab",
        existingUrl: existing.pendingUrl || existing.url || comparableUrl
      };
    } else if (committed) {
      delete record.candidate;
    }

    await persistSession();

    if (record.prompt) {
      await chrome.tabs.update(tabId, {
        url: chrome.runtime.getURL("warning.html")
      });
    }
  } catch (error) {
    // A fast user action can close the candidate while it is being evaluated.
    if (!String(error).includes("No tab with id")) {
      console.error("Unable to evaluate candidate tab", error);
    }
  } finally {
    processingTabs.delete(tabId);
  }
}

async function handleCreated(tab) {
  await initializationPromise;
  if (reconciledTabs.delete(tab.id)) {
    return;
  }
  tabState.set(tab.id, { order: ++sequence, candidate: true });

  const initialUrl = tab.pendingUrl || tab.url;
  if (normalizeWebUrl(initialUrl)) {
    // onCreated URLs can still be preliminary; onUpdated will identify commit.
    await evaluateCandidate(tab.id, initialUrl, false);
  } else {
    await persistSession();
  }
}

async function handleUpdated(tabId, changeInfo, eventTab) {
  await initializationPromise;

  if (changeInfo.status === "complete") {
    try {
      // Fragment-only state can settle one task after Chromium reports
      // completion. Yield once so tabs.get() returns the final address.
      await new Promise((resolve) => setTimeout(resolve, 0));
      const tab = await chrome.tabs.get(tabId);
      await evaluateCandidate(tabId, tab.pendingUrl || tab.url, true);
    } catch (error) {
      if (!String(error).includes("No tab with id")) {
        throw error;
      }
    }
    return;
  }

  const preliminaryUrl = eventTab?.pendingUrl || changeInfo.url;
  if (preliminaryUrl) {
    await evaluateCandidate(tabId, preliminaryUrl, false);
  }
}

async function handleRemoved(tabId) {
  await initializationPromise;
  processingTabs.delete(tabId);
  reconciledTabs.delete(tabId);
  if (tabState.delete(tabId)) {
    await persistSession();
  }
}

async function handleReplaced(addedTabId, removedTabId) {
  await initializationPromise;
  const record = tabState.get(removedTabId);
  if (record) {
    if (reconciledTabs.delete(removedTabId)) {
      reconciledTabs.add(addedTabId);
    }
    tabState.set(addedTabId, record);
    tabState.delete(removedTabId);
    await persistSession();
  }
}

function serializeGroups(groups) {
  return groups.map((group) => ({
    normalizedUrl: group.normalizedUrl,
    keeper: {
      id: group.tabs[0].id,
      title: group.tabs[0].title || "Untitled tab",
      url: group.tabs[0].url || group.normalizedUrl
    },
    duplicates: group.tabs.slice(1).map((tab) => ({
      id: tab.id,
      title: tab.title || "Untitled tab",
      url: tab.url || group.normalizedUrl
    }))
  }));
}

async function scanDuplicates() {
  const groups = await allDuplicateGroups();
  return {
    groups: serializeGroups(groups),
    closableCount: countClosableTabs(groups)
  };
}

async function closeDuplicates() {
  const groups = await allDuplicateGroups();
  const tabIds = groups.flatMap((group) => group.tabs.slice(1).map((tab) => tab.id));

  if (tabIds.length) {
    await chrome.tabs.remove(tabIds);
  }

  return { closedCount: tabIds.length };
}

async function openRequestedUrl(tabId) {
  const record = tabState.get(tabId);
  if (!record?.prompt) {
    throw new Error("This duplicate-tab decision has expired.");
  }

  const requestedUrl = record.prompt.requestedUrl;
  delete record.prompt;
  await persistSession();
  await chrome.tabs.update(tabId, { url: requestedUrl });
}

async function switchToExisting(tabId) {
  const record = tabState.get(tabId);
  if (!record?.prompt) {
    throw new Error("This duplicate-tab decision has expired.");
  }

  // Revalidate at click time: the original tab may have closed or navigated
  // while the decision page was visible.
  const matches = await findExistingMatches(tabId, record.prompt.requestedUrl);
  if (!matches.length) {
    await openRequestedUrl(tabId);
    return { fallbackOpened: true };
  }

  const currentTab = await chrome.tabs.get(tabId);
  const preferred = matches.find((tab) => tab.id === record.prompt.existingTabId);
  const existing = preferred || chooseExistingTab(matches, currentTab, tabState);

  delete record.prompt;
  await persistSession();
  await chrome.windows.update(existing.windowId, { focused: true });
  await chrome.tabs.update(existing.id, { active: true });
  await chrome.tabs.remove(tabId);
  return { fallbackOpened: false };
}

async function handleMessage(message) {
  await initializationPromise;

  switch (message?.type) {
    case "GET_PROMPT":
      return { prompt: tabState.get(message.tabId)?.prompt || null };
    case "OPEN_DUPLICATE":
      await openRequestedUrl(message.tabId);
      return {};
    case "SWITCH_TO_EXISTING":
      return switchToExisting(message.tabId);
    case "SCAN_DUPLICATES":
      return scanDuplicates();
    case "CLOSE_DUPLICATES":
      return closeDuplicates();
    default:
      throw new Error("Unknown request.");
  }
}

function runEvent(label, promise) {
  void promise.catch((error) => console.error(`${label} failed`, error));
}

chrome.tabs.onCreated.addListener((tab) => runEvent("Tab creation", handleCreated(tab)));
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" && !changeInfo.url && !tab?.pendingUrl) {
    return;
  }
  runEvent("Tab update", handleUpdated(tabId, changeInfo, tab));
});
chrome.tabs.onRemoved.addListener((tabId) => runEvent("Tab removal", handleRemoved(tabId)));
chrome.tabs.onReplaced.addListener((addedTabId, removedTabId) => (
  runEvent("Tab replacement", handleReplaced(addedTabId, removedTabId))
));

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then((payload) => sendResponse({ ok: true, ...payload }))
    .catch((error) => sendResponse({ ok: false, error: error.message }));
  return true;
});

initializationPromise = initialize().catch((error) => {
  console.error("Duplicate Tab Guard failed to initialize", error);
  throw error;
});
