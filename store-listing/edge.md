# Microsoft Edge Add-ons submission

## Product details

- Name: Duplicate Tab Guard
- Category: Productivity
- Language: English (United States)
- Publisher: Nilesh Dattani
- Website: https://github.com/niletronics/DuplicateTabGuard
- Support: https://github.com/niletronics/DuplicateTabGuard/issues
- Support email: niletronics@live.com
- Privacy requirements: Yes, the extension accesses web-browsing activity locally.
- Privacy policy: https://github.com/niletronics/DuplicateTabGuard/blob/main/docs/PRIVACY-EDGE.md
- Mature content: No.

## Description

Duplicate Tab Guard helps prevent tab clutter in Microsoft Edge by warning when a newly opened tab navigates to a web page that is already open.

When a duplicate is detected, choose to switch to the existing tab or continue opening another copy. The toolbar popup can also find duplicates on demand and close the newer copies while keeping the oldest observed tab in each group.

Key features:

- Detects matching HTTP and HTTPS addresses across all Edge windows.
- Lets you switch to the existing tab or open a duplicate intentionally.
- Finds and closes newer duplicate tabs only when you request cleanup.
- Treats paths, query strings, protocols, and URL fragments as significant.
- Processes open-tab addresses locally with no analytics, advertising, accounts, or external servers.
- Uses an event-driven Manifest V3 service worker and no content scripts.

Automatic warnings apply to the first web navigation of newly created tabs. Navigating a tab that was already open is not intercepted. Microsoft Edge may begin part of a network request before the extension replaces a duplicate navigation with its decision page.

Privacy: Duplicate Tab Guard accesses the addresses and titles of currently open web tabs only to provide duplicate detection, switching, and cleanup. A small tab-order record is retained in session-only Edge storage and is cleared when Microsoft Edge restarts. Browsing information is never transmitted to the developer or another party. See the privacy policy for complete details.

## Search terms

duplicate tabs; tab cleanup; tab manager; productivity

## Certification notes

No account, credentials, network service, or special hardware is required.

Test procedure:

1. Open any normal HTTP or HTTPS page.
2. Create a new tab and enter the same complete address.
3. Verify that the decision page offers **Switch to existing tab** and **Open duplicate anyway**.
4. Select **Open duplicate anyway** and verify that a second copy opens.
5. Select the extension toolbar button and verify that one newer duplicate is reported.
6. Select **Close newer duplicate** and verify that the newer copy closes while the original remains.
7. Repeat steps 1-3 and select **Switch to existing tab**; verify that Edge focuses the original and closes the decision tab.

The extension supports HTTP and HTTPS pages. Internal browser pages, extension pages, and local-file URLs are intentionally ignored. All processing is local, and the package contains no remote code.

## Graphics

- Extension logo: `store-assets/edge/edge-logo-300.png`
- Optional small promotional tile: `store-assets/common/promo-440x280.png`
- Optional screenshot: `store-assets/screenshots/01-duplicate-warning-1280x800.png`
