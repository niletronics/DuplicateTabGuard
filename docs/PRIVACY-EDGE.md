# Privacy Policy for Duplicate Tab Guard on Microsoft Edge

Effective date: July 15, 2026

Duplicate Tab Guard is developed and published independently by Nilesh Dattani.

## Personal information accessed and purpose

Duplicate Tab Guard accesses web-browsing activity consisting of the URLs and titles of currently open HTTP and HTTPS tabs, together with Microsoft Edge-provided tab and window identifiers. This information is required to compare a newly opened tab with tabs that are already open, present the matching tab to the user, switch tabs, and close duplicates when requested.

The extension does not inject scripts into websites or inspect page bodies, forms, passwords, cookies, downloaded files, or Microsoft Edge's stored history database.

## Local storage and retention

All processing occurs locally in Microsoft Edge. A small record of tab ordering and pending duplicate decisions is kept in Edge's session-only extension storage so the service worker can recover during the same browser session. Microsoft Edge clears this record when the browser restarts. No browsing information is stored on a developer-controlled system.

## Transmission, disclosure, and monetization

Duplicate Tab Guard does not transmit or disclose personal information to Nilesh Dattani or any third party. It contains no analytics, telemetry, advertising, user accounts, external servers, data selling, or personalized marketing. No human reads user browsing information through the extension.

## Permissions

- `tabs` is used to compare open-tab addresses and titles, activate an existing tab, and close duplicates at the user's request.
- `storage` is used only for the session record described above.

The extension requests no host permissions and injects no code into websites.

## User controls

Users decide whether to switch to an existing tab, open a duplicate anyway, or close newer duplicates. Closing tabs removes their session records. Restarting Microsoft Edge clears extension session storage. The extension can be disabled or uninstalled at any time through Edge's extension settings.

## Updates and contact

This policy will be updated before any release that changes the extension's data practices. Questions or privacy requests can be sent to [niletronics@live.com](mailto:niletronics@live.com).

Source and support: [github.com/niletronics/DuplicateTabGuard](https://github.com/niletronics/DuplicateTabGuard)
