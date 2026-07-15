import { normalizeWebUrl } from "./url.js";

function tabUrl(tab) {
  return tab.pendingUrl || tab.url || "";
}

function tabOrder(tab, metadata) {
  const record = metadata.get(tab.id);
  return {
    order: record?.order ?? Number.MAX_SAFE_INTEGER,
    tabId: tab.id
  };
}

function compareOrder(left, right, metadata) {
  const a = tabOrder(left, metadata);
  const b = tabOrder(right, metadata);
  return a.order - b.order || a.tabId - b.tabId;
}

/**
 * Groups tabs that point to the same HTTP(S) document. The oldest observed tab
 * is always first and is therefore the tab retained during cleanup.
 */
export function groupDuplicateTabs(tabs, metadata = new Map()) {
  const byUrl = new Map();

  for (const tab of tabs) {
    const normalizedUrl = normalizeWebUrl(tabUrl(tab));
    if (!normalizedUrl) {
      continue;
    }

    const group = byUrl.get(normalizedUrl) || [];
    group.push(tab);
    byUrl.set(normalizedUrl, group);
  }

  return [...byUrl.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([normalizedUrl, group]) => ({
      normalizedUrl,
      tabs: group.sort((a, b) => compareOrder(a, b, metadata))
    }))
    .sort((a, b) => a.normalizedUrl.localeCompare(b.normalizedUrl));
}

/** Chooses the most useful already-open match for the warning page. */
export function chooseExistingTab(tabs, currentTab, metadata = new Map()) {
  return [...tabs].sort((a, b) => {
    const sameWindow = Number(b.windowId === currentTab.windowId) - Number(a.windowId === currentTab.windowId);
    const active = Number(b.active) - Number(a.active);
    return sameWindow || active || compareOrder(a, b, metadata);
  })[0] || null;
}

export function countClosableTabs(groups) {
  return groups.reduce((total, group) => total + group.tabs.length - 1, 0);
}
