# Chrome Web Store submission

## Product details

- Name: Duplicate Tab Guard
- Category: Productivity
- Language: English (United States)
- Publisher: Nilesh Dattani
- Website: https://github.com/niletronics/DuplicateTabGuard
- Support: https://github.com/niletronics/DuplicateTabGuard/issues
- Support email: niletronics@live.com
- Privacy policy: https://github.com/niletronics/DuplicateTabGuard/blob/main/docs/PRIVACY-CHROME.md

## Detailed description

Duplicate Tab Guard helps prevent tab clutter by warning when a newly opened tab navigates to a web page that is already open.

When a duplicate is detected, choose to switch to the existing tab or continue opening another copy. The toolbar popup can also find duplicates on demand and close the newer copies while keeping the oldest observed tab in each group.

Key features:

- Detects matching HTTP and HTTPS addresses across all browser windows.
- Lets you switch to the existing tab or open a duplicate intentionally.
- Finds and closes newer duplicate tabs only when you request cleanup.
- Treats paths, query strings, protocols, and URL fragments as significant.
- Processes open-tab addresses locally with no analytics, advertising, accounts, or external servers.
- Uses an event-driven Manifest V3 service worker and no content scripts.

Automatic warnings apply to the first web navigation of newly created tabs. Navigating a tab that was already open is not intercepted. Chromium may begin part of a network request before the extension replaces a duplicate navigation with its decision page.

Privacy: Duplicate Tab Guard accesses the addresses and titles of currently open web tabs only to provide duplicate detection, switching, and cleanup. A small tab-order record is retained in session-only browser storage and is cleared when Chrome restarts. Browsing information is never transmitted to the developer or another party. See the privacy policy for complete details.

## Single purpose

Duplicate Tab Guard manages duplicate browser tabs by warning about newly opened duplicates and allowing the user to find and close newer duplicate copies on demand.

## Permission justifications

- `tabs`: Required to read the URLs and titles of open tabs, compare them for exact duplicate addresses, activate the tab selected by the user, and close duplicate tabs at the user's request.
- `storage`: Required to store a compact per-tab ordering record in session-only storage so the service worker can consistently retain the oldest observed tab and recover after an idle restart.
- Host permissions: None.

## Privacy-practices answers

- Handles web history: Yes. URLs and titles of currently open HTTP/HTTPS tabs are processed locally for the user-facing duplicate-tab feature.
- Personally identifiable information: No.
- Authentication information: No.
- Financial information: No.
- Health information: No.
- Personal communications: No.
- Location: No.
- User activity analytics: No.
- Data transmitted off-device: No.
- Data sold, shared, or used for advertising: No.
- Remote code: No.

Certify all Limited Use statements. The dashboard answers, this listing, the in-product disclosure, and the privacy policy must remain consistent.

## Required graphics

- Store icon: `store-assets/chrome/store-icon-128.png`
- Small promotional tile: `store-assets/common/promo-440x280.png`
- Screenshot: `store-assets/screenshots/01-duplicate-warning-1280x800.png`
