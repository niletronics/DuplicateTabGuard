const WEB_PROTOCOLS = new Set(["http:", "https:"]);

/**
 * Returns a stable representation of a web URL for duplicate comparisons.
 * Fragments are retained because hash-routed applications can use them as paths.
 */
export function normalizeWebUrl(value) {
  if (!value || typeof value !== "string") {
    return null;
  }

  try {
    const url = new URL(value);
    if (!WEB_PROTOCOLS.has(url.protocol)) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

export function displayUrl(value) {
  try {
    const url = new URL(value);
    return `${url.host}${url.pathname}${url.search}${url.hash}`;
  } catch {
    return value;
  }
}
