import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url), "utf8"));
const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));

test("manifest uses the production service-worker architecture", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background.service_worker, "background.js");
  assert.equal(manifest.background.type, "module");
  assert.equal(manifest.action.default_popup, "popup.html");
  assert.equal(manifest.version, packageJson.version);
  assert.equal(manifest.minimum_chrome_version, "102");
});

test("manifest provides valid square PNG artwork at production sizes", async () => {
  assert.deepEqual(Object.keys(manifest.icons), ["16", "32", "48", "128"]);

  for (const [declaredSize, iconPath] of Object.entries(manifest.icons)) {
    const image = await readFile(new URL(`../${iconPath}`, import.meta.url));
    assert.deepEqual([...image.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(image.readUInt32BE(16), Number(declaredSize));
    assert.equal(image.readUInt32BE(20), Number(declaredSize));
  }
});

test("manifest requests only the permissions required by the feature", () => {
  assert.deepEqual([...manifest.permissions].sort(), ["storage", "tabs"]);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
  assert.equal(manifest.update_url, undefined);
});

test("extension pages use packaged scripts and no inline JavaScript", async () => {
  for (const page of ["popup.html", "warning.html"]) {
    const html = await readFile(new URL(`../${page}`, import.meta.url), "utf8");
    const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];

    assert.ok(scriptTags.length > 0, `${page} should load a script`);
    for (const [, attributes, body] of scriptTags) {
      assert.match(attributes, /\bsrc=/i, `${page} should use packaged script files`);
      assert.equal(body.trim(), "", `${page} should not contain inline JavaScript`);
    }
  }
});

test("runtime scripts contain no remote imports or dynamic code execution", async () => {
  for (const script of [
    "background.js",
    "popup.js",
    "warning.js",
    "lib/duplicates.js",
    "lib/url.js"
  ]) {
    const source = await readFile(new URL(`../${script}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /\bfrom\s+["']https?:\/\//i);
    assert.doesNotMatch(source, /\bimport\s*\(\s*["']https?:\/\//i);
    assert.doesNotMatch(source, /\beval\s*\(|\bnew\s+Function\b/);
    assert.doesNotMatch(source, /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bsendBeacon\s*\(/);
  }
});

test("popup prominently discloses local browsing-data processing", async () => {
  const html = await readFile(new URL("../popup.html", import.meta.url), "utf8");
  assert.match(html, /Open-tab addresses are compared locally\./);
  assert.match(html, /No browsing data leaves your browser\./);
  assert.match(html, /github\.com\/niletronics\/DuplicateTabGuard\/blob\/main\/PRIVACY\.md/);
});

test("store privacy policies identify the publisher and data practices", async () => {
  for (const policy of ["PRIVACY.md", "docs/PRIVACY-CHROME.md", "docs/PRIVACY-EDGE.md"]) {
    const contents = await readFile(new URL(`../${policy}`, import.meta.url), "utf8");
    assert.match(contents, /Nilesh Dattani/);
    assert.match(contents, /niletronics@live\.com/);
    assert.match(contents, /does not transmit/i);
    assert.match(contents, /no analytics/i);
  }
});
