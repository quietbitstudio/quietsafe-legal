const backend = "https://quietbit-studio-analytics.quietbitstudio.workers.dev";
const ownBrowserKey = "quietbit:exclude-own-views";

export const trafficApi = location.hostname === "127.0.0.1"
  ? "http://127.0.0.1:8787"
  : backend;

export function excludeOwnBrowser() {
  try {
    localStorage.setItem(ownBrowserKey, "1");
    return true;
  } catch {
    return false;
  }
}

export function isOwnBrowserExcluded() {
  try {
    return localStorage.getItem(ownBrowserKey) === "1";
  } catch {
    return false;
  }
}
