import { trafficApi } from "./traffic-config.js?v=1";

function recordView() {
  if (document.visibilityState !== "visible") return;
  document.removeEventListener("visibilitychange", recordView);
  if (!trafficApi) return;
  fetch(trafficApi + "/view", {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true
  }).catch(() => {});
}

document.addEventListener("visibilitychange", recordView);
recordView();
