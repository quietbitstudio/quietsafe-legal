const backend = "https://quietbit-studio-analytics.quietbitstudio.workers.dev";

export const trafficApi = location.hostname === "127.0.0.1"
  ? "http://127.0.0.1:8787"
  : backend;
