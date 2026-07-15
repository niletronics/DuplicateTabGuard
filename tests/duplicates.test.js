import assert from "node:assert/strict";
import test from "node:test";

import {
  chooseExistingTab,
  countClosableTabs,
  groupDuplicateTabs
} from "../lib/duplicates.js";
import { displayUrl, normalizeWebUrl } from "../lib/url.js";

test("normalizes safe web URLs without conflating hash routes", () => {
  assert.equal(
    normalizeWebUrl("HTTPS://Example.COM:443/path?q=1#results"),
    "https://example.com/path?q=1#results"
  );
  assert.equal(normalizeWebUrl("http://EXAMPLE.com:80"), "http://example.com/");
  assert.equal(normalizeWebUrl("chrome://settings"), null);
  assert.equal(normalizeWebUrl("file:///tmp/report"), null);
  assert.equal(normalizeWebUrl("not a url"), null);
});

test("keeps distinct paths, query strings, protocols, and fragments separate", () => {
  const tabs = [
    { id: 1, url: "https://example.com/a?q=1#one" },
    { id: 2, url: "https://example.com/a?q=1#two" },
    { id: 3, url: "https://example.com/a?q=2#one" },
    { id: 4, url: "http://example.com/a?q=1#one" },
    { id: 5, url: "https://example.com/b?q=1#one" }
  ];

  assert.deepEqual(groupDuplicateTabs(tabs), []);
});

test("groups exact duplicate pages and orders the oldest observed tab first", () => {
  const tabs = [
    { id: 7, windowId: 1, url: "https://example.com/report" },
    { id: 3, windowId: 1, url: "HTTPS://EXAMPLE.COM:443/report" },
    { id: 8, windowId: 1, url: "https://example.com/other" },
    { id: 9, windowId: 1, url: "edge://settings" }
  ];
  const metadata = new Map([
    [7, { order: 2 }],
    [3, { order: 1 }]
  ]);

  const groups = groupDuplicateTabs(tabs, metadata);

  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].tabs.map((tab) => tab.id), [3, 7]);
  assert.equal(countClosableTabs(groups), 1);
});

test("uses a pending navigation URL during duplicate scans", () => {
  const tabs = [
    { id: 1, url: "https://example.com/start" },
    {
      id: 2,
      url: "https://example.com/old",
      pendingUrl: "https://example.com/start"
    }
  ];

  assert.equal(groupDuplicateTabs(tabs).length, 1);
});

test("counts every closable tab across several groups", () => {
  const tabs = [
    { id: 1, url: "https://a.example/" },
    { id: 2, url: "https://a.example/" },
    { id: 3, url: "https://a.example/" },
    { id: 4, url: "https://b.example/" },
    { id: 5, url: "https://b.example/" }
  ];

  assert.equal(countClosableTabs(groupDuplicateTabs(tabs)), 3);
});

test("prefers an existing match in the current window, then the active tab", () => {
  const matches = [
    { id: 1, windowId: 4, active: true },
    { id: 2, windowId: 9, active: false }
  ];
  const current = { id: 3, windowId: 9 };

  assert.equal(chooseExistingTab(matches, current).id, 2);
  assert.equal(chooseExistingTab(matches, { id: 3, windowId: 8 }).id, 1);
});

test("uses observed order as the final existing-tab tie breaker", () => {
  const matches = [
    { id: 10, windowId: 1, active: false },
    { id: 20, windowId: 1, active: false }
  ];
  const metadata = new Map([
    [10, { order: 8 }],
    [20, { order: 2 }]
  ]);

  assert.equal(chooseExistingTab(matches, { windowId: 1 }, metadata).id, 20);
});

test("formats URLs without exposing credentials", () => {
  assert.equal(
    displayUrl("https://user:secret@example.com:8443/a?q=1#part"),
    "example.com:8443/a?q=1#part"
  );
});

test("scans a large 1,000-tab session without losing duplicate groups", () => {
  const tabs = Array.from({ length: 1_000 }, (_, index) => ({
    id: index + 1,
    url: `https://scale.example/report/${Math.floor(index / 2)}`
  }));

  const groups = groupDuplicateTabs(tabs);
  assert.equal(groups.length, 500);
  assert.equal(countClosableTabs(groups), 500);
});
