(() => {
  const preferenceKey = "quietbit:studio-language";
  const page = new URL(location.href);
  const english = document.documentElement.lang === "en";

  if (!english && page.pathname === "/" && page.searchParams.get("lang") !== "cs") {
    let preference;
    try { preference = localStorage.getItem(preferenceKey); } catch { /* Optional preference. */ }
    if (preference !== "cs" && preference !== "en") {
      preference = (navigator.languages?.length ? navigator.languages : [navigator.language])
        .map(tag => tag?.toLowerCase().split("-")[0])
        .find(code => code === "cs" || code === "en") ?? "en";
    }

    if (preference === "en") {
      page.pathname = "/en/";
      location.replace(page.href);
      return;
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    document.querySelector(".studio-languages").addEventListener("click", event => {
      const link = event.target.closest("a[hreflang]");
      if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;

      try { localStorage.setItem(preferenceKey, link.hreflang); } catch { /* The direct link still works. */ }
      const destination = new URL(link.href);
      const explicitLanguage = destination.searchParams.get("lang");
      destination.search = location.search;
      destination.searchParams.delete("lang");
      if (explicitLanguage) destination.searchParams.set("lang", explicitLanguage);
      destination.hash = location.hash;
      event.preventDefault();
      if (destination.href !== location.href) location.assign(destination.href);
    });

    if (english) {
      const labels = {
        "#privacy-consent-title": "Privacy and cookie settings",
        ".privacy-consent__copy p": "We use essential technologies to operate this website. With your consent, we also use Microsoft UET and Google Ads to measure visits and ad performance more accurately. Without consent, advertising tags stay in limited mode without advertising cookies.",
        ".privacy-consent__copy a": "Learn more",
        '[data-consent="denied"]': "Essential only",
        '[data-consent="granted"]': "Allow all",
        ".privacy-settings-button": "Privacy settings"
      };
      for (const [selector, label] of Object.entries(labels)) {
        const control = document.querySelector(selector);
        if (control) control.textContent = label;
      }
      const more = document.querySelector(".privacy-consent__copy a");
      if (more) more.href = "/en/website-measurement/";
    }

    import("/traffic.js?v=2").catch(() => {});
  });
})();
