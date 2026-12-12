import { excludeOwnBrowser, trafficApi } from "/traffic-config.js?v=2";

const auth = document.getElementById("auth");
const login = document.getElementById("login");
const setup = document.getElementById("setup");
const setupSwitch = document.getElementById("show-setup");
const authStatus = document.getElementById("auth-status");
const statsStatus = document.getElementById("stats-status");
const ownViewsStatus = document.getElementById("own-views-status");
const dashboard = document.getElementById("dashboard");
const periods = document.getElementById("periods");
const results = document.getElementById("results");
const total = document.getElementById("total");
const daily = document.getElementById("daily");
const countFormat = new Intl.NumberFormat("cs-CZ");
const dayFormat = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeZone: "UTC" });
const unavailableMessage = "Spojení s počítadlem se nezdařilo. Zkus to za chvíli znovu.";
const messages = {
  invalid_setup: "Jednorázový kód není platný.",
  invalid_password: "Nové heslo musí mít alespoň 8 znaků a vejít se do 256 bajtů.",
  setup_complete: "Účet je už nastavený. Přihlas se heslem správce.",
  invalid_login: "Přihlášení se nezdařilo. Zkontroluj heslo.",
  rate_limit: "Příliš mnoho pokusů. Počkej 15 minut a zkus to znovu."
};

let token = "";
let requestNumber = 0;

async function callApi(path, method = "GET", data) {
  if (!trafficApi) throw new Error("Přehled zatím není připojený k počítadlu.");
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (data) headers["Content-Type"] = "application/json";
  let reply;
  try {
    reply = await fetch(trafficApi + path, {
      method,
      headers,
      body: data ? JSON.stringify(data) : undefined,
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer"
    });
  } catch {
    throw new Error(unavailableMessage);
  }
  if (!reply.ok) {
    const body = await reply.json().catch(() => ({}));
    const error = new Error(messages[body.error] ?? unavailableMessage);
    error.status = reply.status;
    throw error;
  }
  return reply.json();
}

function showLogin(message = "") {
  token = "";
  requestNumber++;
  results.hidden = true;
  daily.replaceChildren();
  total.textContent = "";
  dashboard.hidden = true;
  auth.hidden = false;
  authStatus.textContent = message;
}

function showSetupForm(visible) {
  setup.hidden = !visible;
  login.hidden = visible;
  setupSwitch.textContent = visible ? "Zpět k přihlášení" : "První nastavení";
}

function closeSetup() {
  setup.reset();
  showSetupForm(false);
  setupSwitch.hidden = true;
}

async function checkSetupAvailability() {
  const status = await callApi("/setup-status").catch(() => null);
  if (status?.available === true && !token) {
    setupSwitch.hidden = false;
    return true;
  }
  closeSetup();
  return false;
}

function formatDay(day) {
  return dayFormat.format(new Date(day + "T00:00:00Z"));
}

async function showStats(selected) {
  for (const button of periods.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button === selected));
  }
  const currentRequest = ++requestNumber;
  results.hidden = true;
  statsStatus.textContent = "Načítám přehled…";
  try {
    const data = await callApi("/stats?period=" + encodeURIComponent(selected.dataset.period));
    if (currentRequest !== requestNumber) return;
    const start = formatDay(data.from);
    statsStatus.textContent = data.from === data.to ? start : start + " – " + formatDay(data.to);
    total.textContent = data.total === null ? "—" : countFormat.format(data.total);
    const rows = document.createDocumentFragment();
    for (const entry of data.days.toReversed()) {
      const row = document.createElement("tr");
      row.insertCell().textContent = formatDay(entry.day);
      row.insertCell().textContent = entry.views === null ? "—" : countFormat.format(entry.views);
      rows.append(row);
    }
    daily.replaceChildren(rows);
    results.hidden = false;
  } catch (error) {
    if (currentRequest !== requestNumber) return;
    if (error.status === 401) {
      showLogin("Přihlášení vypršelo. Přihlas se znovu.");
    } else {
      statsStatus.textContent = error.message;
    }
  }
}

async function authenticate(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const confirm = form === setup;
  const data = Object.fromEntries(new FormData(form));
  if (confirm && data.password !== data.confirm) {
    authStatus.textContent = "Zadaná hesla se neshodují.";
    return;
  }
  const submit = form.querySelector("button");
  submit.disabled = true;
  authStatus.textContent = "Ověřuji…";
  try {
    const session = await callApi(confirm ? "/setup" : "/login", "POST", data);
    token = session.token;
    ownViewsStatus.textContent = excludeOwnBrowser()
      ? "Zobrazení z tohoto prohlížeče se nezapočítávají."
      : "Prohlížeč nepovolil uložit výjimku. Zobrazení se mohou započítat.";
    form.reset();
    auth.hidden = true;
    dashboard.hidden = false;
    authStatus.textContent = "";
    closeSetup();
    await showStats(periods.querySelector("[data-period=today]"));
  } catch (error) {
    if (confirm && error.status === 409) closeSetup();
    authStatus.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}

setupSwitch.addEventListener("click", async () => {
  const opening = setup.hidden;
  if (opening && !(await checkSetupAvailability())) return;
  showSetupForm(opening);
  authStatus.textContent = "";
});
login.addEventListener("submit", authenticate);
setup.addEventListener("submit", authenticate);
periods.addEventListener("click", event => {
  const button = event.target.closest("button[data-period]");
  if (button && token) showStats(button);
});
document.getElementById("sign-out").addEventListener("click", async () => {
  requestNumber++;
  dashboard.hidden = true;
  try {
    await callApi("/logout", "POST");
    showLogin();
  } catch {
    showLogin("Přehled je zavřený. Pokud odhlášení nedorazilo na server, relace vyprší automaticky.");
  }
});
window.addEventListener("pageshow", event => {
  if (event.persisted) void checkSetupAvailability();
});
void checkSetupAvailability();
