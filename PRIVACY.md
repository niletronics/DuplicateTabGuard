# Duplicate Tab Guard Privacy Policy

Effective date: July 15, 2026

Duplicate Tab Guard is developed and published independently by Nilesh Dattani.

## Information the extension handles

To identify duplicate tabs, the extension accesses the URLs and titles of currently open HTTP and HTTPS tabs, along with browser-provided tab and window identifiers. It also creates a small per-session record containing tab ordering and any pending duplicate-tab decision.

The extension does not inject scripts into websites or inspect page bodies, forms, passwords, cookies, downloaded files, or the browser's stored history database.

## How the information is used

Open-tab information is used only to:

- compare newly opened tabs with tabs that are already open;
- show the user an existing matching tab;
- switch to, keep, or close tabs when the user requests that action; and
- preserve tab ordering if the extension service worker restarts during the same browser session.

## Storage and retention

Processing happens locally within the browser. The small tab-ordering record is stored in the browser's session-only extension storage. It is cleared when the browser session ends. Duplicate Tab Guard does not maintain an external database or retain browsing information on a developer-controlled system.

## Transmission and sharing

Duplicate Tab Guard does not transmit browsing information or other user data to the developer or to any third party. It has no analytics, telemetry, advertising, user accounts, external servers, or data-selling functionality. No human reads user browsing information through the extension.

## Permissions

- `tabs` allows the extension to compare open-tab addresses and titles, activate an existing tab, and close duplicates at the user's request.
- `storage` allows the extension to retain its small session-only tab-ordering record.

The extension does not request host permissions and does not inject code into websites.

## User controls

Users decide whether to switch to an existing tab, open a duplicate anyway, or close newer duplicates. Closing tabs removes their session records. Restarting the browser clears all extension session storage. Users can also disable or uninstall the extension at any time through the browser's extension settings.

## Changes to this policy

This policy will be updated before any release that changes how user information is handled. The effective date above identifies the latest revision.

## Contact

Questions or privacy requests can be sent to [niletronics@live.com](mailto:niletronics@live.com).

Source and support: [github.com/niletronics/DuplicateTabGuard](https://github.com/niletronics/DuplicateTabGuard)
