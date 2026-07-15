# Duplicate Tab Guard

A small Manifest V3 extension that warns when a newly opened tab navigates to a web page that is already open. One source package runs in Google Chrome and Microsoft Edge.

## Behavior

- Watches the first HTTP or HTTPS navigation in each newly created tab.
- Compares the exact normalized destination with tabs across all browser windows.
- Shows a decision page with **Switch to existing tab** and **Open duplicate anyway**.
- Scans and closes newer duplicate tabs on demand from the toolbar popup.
- Keeps the oldest observed tab in each duplicate group.
- Treats paths, query strings, protocols, and fragments as significant. This avoids conflating hash-routed application pages.
- Revalidates the existing tab before switching. If it closed or navigated away, the requested page opens in the current tab instead.

## Lightweight design

- Event-driven Manifest V3 service worker; Chromium unloads it when idle.
- No content scripts, host permissions, injected website code, network requests, telemetry, or periodic timers.
- No continuous duplicate scans or toolbar-badge polling. A full scan runs only when the user opens the popup or requests cleanup.
- One compact session record per open tab, plus short-lived sets for in-progress startup/event reconciliation.
- Session state is kept in `storage.session`, remains memory-only, and is cleared on browser restart.
- Popup and warning-page resources exist only while those interfaces are open.

## Privacy

Duplicate Tab Guard compares the URLs and titles of currently open web tabs locally. It does not transmit browsing information, use analytics or advertising, create user accounts, or connect to an external service. See [PRIVACY.md](PRIVACY.md) for the complete policy.

The Edge end-to-end test measures the service worker, warning page, popup, and peak combined extension-context JavaScript heap. When dormant, Chromium unloads the service worker.

## Install locally in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Select **Load unpacked**.
4. Choose this project folder.
5. Pin **Duplicate Tab Guard** to the toolbar if desired.

## Install locally in Microsoft Edge

1. Open `edge://extensions`.
2. Turn on **Developer mode**.
3. Select **Load unpacked**.
4. Choose this project folder.

## Try it

1. Open any normal `http://` or `https://` page.
2. Create a new tab and enter the same address.
3. Choose **Switch to existing tab** or **Open duplicate anyway**.
4. To clean up duplicates later, select the extension toolbar button and choose **Close newer duplicates**.

## Test plan

| Layer | Coverage |
| --- | --- |
| Pure unit tests | URL safety and normalization, distinct hash routes, pending URLs, grouping, multi-group counts, keeper ordering, display redaction, and a 1,000-tab scale case |
| Package tests | Manifest V3 structure, minimal permissions, packaged-only scripts, version alignment, and valid PNG icon dimensions |
| Mocked browser tests | Intercept, prompt data, cross-window switch, intentional duplicate, cleanup, unique navigation, stale-target fallback, unknown messages, service-worker cold start, and simultaneous-tab ordering |
| Real Chromium E2E | Local page intercept, warning-page initialization, open-anyway button, popup scan/cleanup, switch button, per-context heaps, and combined interactive heap ceiling |

Run the dependency-free unit and mocked-browser suite:

```powershell
npm.cmd test
```

Run the real-browser test using an installed Edge or Chrome binary:

```powershell
npm.cmd run test:e2e
```

Run everything:

```powershell
npm.cmd run test:all
```

Set `BROWSER_BINARY` if the browser is installed somewhere nonstandard. The E2E test uses an isolated temporary profile and a local HTTP server, then removes both.

## Production release

Regenerate extension and store artwork:

```powershell
npm.cmd run icons
npm.cmd run store-assets
```

Capture the required 1280x800 store screenshot from the real-browser E2E scenario:

```powershell
npm.cmd run screenshots
```

Build a production-only ZIP with `manifest.json` at the archive root:

```powershell
npm.cmd run release
```

Build, unpack, and run the real-browser E2E suite against the exact production ZIP:

```powershell
npm.cmd run test:release
```

The deterministic release builder includes only the runtime allowlist, uses portable ZIP paths, and verifies every entry. Tests, scripts, repository files, listing documents, and store artwork are excluded from the extension package. Generated ZIP files are placed in `dist/`.

Store-specific submission copy, privacy answers, permission justifications, certification notes, and asset paths are in `store-listing/`.

Create a standalone maintenance archive containing the source, tests, scripts, policies, listings, and store artwork:

```powershell
npm.cmd run source-archive
```

The source archive excludes Git history, local agent metadata, dependencies, logs, `dist/`, and other generated output. Extract its contents directly into the root of a new or empty repository.

## Current verification result

- 17 unit, package, and mocked-browser tests pass.
- Real Microsoft Edge E2E scenarios pass.
- Active service-worker JavaScript heap remains below a 12 MiB regression ceiling; combined worker-plus-UI heap remains below 24 MiB.
- No host permissions or remote code.

## Permissions

- `tabs`: read open-tab URLs and activate or close tabs.
- `storage`: retain per-session tab ordering and cold-start reconciliation state.

## Scope and limitations

- Only HTTP and HTTPS tabs are considered. Browser settings, local files, PDFs opened under non-web schemes, and extension pages are ignored.
- Automatic prompting applies to newly created tabs, including tabs opened from links or the browser's duplicate-tab command. Navigating an older existing tab is not intercepted.
- Chromium does not expose a historical creation timestamp for tabs that predate the extension's first observation. Those tabs receive a stable observed order; newly created tabs are always ordered after them.
- The extension can replace a pending navigation very early, but the browser may have already initiated part of the network request before the warning page appears.

After changing extension files, select **Reload** on the browser's extensions page.
