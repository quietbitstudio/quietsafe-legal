(() => {
  const root = document.documentElement;
  const languages = new Set(root.dataset.languageCodes.split(" "));
  const preferenceKey = "quietsafe:language";
  const current = new URL(location.href);
  const home = "/quietsafe/";

  if ("languageHome" in root.dataset && !current.searchParams.has("lang")) {
    let preference;
    try { preference = localStorage.getItem(preferenceKey); } catch { /* Optional preference. */ }
    const detected = (navigator.languages?.length ? navigator.languages : [navigator.language])
      .map(tag => tag?.toLowerCase().split("-")[0])
      .find(code => languages.has(code));
    const selected = languages.has(preference) ? preference : detected;

    if (selected && selected !== "en") {
      location.replace(home + selected + "/" + current.search + current.hash);
      return;
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    const picker = document.querySelector(".qs-language");
    picker?.addEventListener("click", event => {
      const link = event.target.closest("a[data-language]");
      if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const code = link.dataset.language;
      if (!languages.has(code)) return;

      try { localStorage.setItem(preferenceKey, code); } catch { /* The direct link still works. */ }
      const destination = new URL(link.href);
      destination.search = current.search;
      destination.searchParams.delete("lang");
      if (code === "en") destination.searchParams.set("lang", "en");
      destination.hash = location.hash;
      event.preventDefault();
      if (destination.href !== location.href) location.assign(destination.href);
      else picker.open = false;
    });

    picker?.addEventListener("keydown", event => {
      if (event.key === "Escape" && picker.open) {
        picker.open = false;
        picker.querySelector("summary").focus();
      }
    });

    const consent = document.getElementById("qs-consent-copy");
    if (consent) {
      for (const [selector, label] of Object.entries(JSON.parse(consent.textContent))) {
        const control = document.querySelector(selector);
        if (control) control.textContent = label;
      }
    }

    import("/traffic.js?v=2").catch(() => {});
  });
})();
