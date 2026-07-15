# Privacy Policy for Duplicate Tab Guard on Google Chrome

Effective date: July 15, 2026

Duplicate Tab Guard is developed and published independently by Nilesh Dattani.

## Data access and purpose

Duplicate Tab Guard accesses the URLs and titles of currently open HTTP and HTTPS tabs, together with Chrome-provided tab and window identifiers. This web-browsing information is required to compare a newly opened tab with tabs that are already open, present the matching tab to the user, switch tabs, and close duplicates when requested.

The extension does not inject scripts into websites or inspect page bodies, forms, passwords, cookies, downloaded files, or Chrome's stored history database.

## Local storage and retention

All processing occurs locally in Google Chrome. A small record of tab ordering and pending duplicate decisions is kept in `chrome.storage.session` so the Manifest V3 service worker can recover during the same browser session. Chrome clears this session-only record when the browser restarts. No browsing information is stored on a developer-controlled system.

## Transmission, sharing, and monetization

Duplicate Tab Guard does not transmit user information to Nilesh Dattani or any third party. It contains no analytics, telemetry, advertising, user accounts, external servers, data selling, or personalized marketing. No human reads user browsing information through the extension.

The use of information received from Google APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Permissions

- `tabs` is used to compare open-tab addresses and titles, activate an existing tab, and close duplicates at the user's request.
- `storage` is used only for the session record described above.

The extension requests no host permissions and injects no code into websites.

## User controls

Users decide whether to switch to an existing tab, open a duplicate anyway, or close newer duplicates. Closing tabs removes their session records. Restarting Chrome clears extension session storage. The extension can be disabled or uninstalled at any time through Chrome's extension settings.

## Updates and contact

This policy will be updated before any release that changes the extension's data practices. Questions or privacy requests can be sent to [niletronics@live.com](mailto:niletronics@live.com).

Source and support: [github.com/niletronics/DuplicateTabGuard](https://github.com/niletronics/DuplicateTabGuard)
