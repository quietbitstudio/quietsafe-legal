"""Místní kontrola statických stránek, bez internetu. Spusťte python _studio/test_site.py."""

from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parents[1]
SITE = "https://quietbitstudio.cz"
PAIRS = [
    ("/", "/en/"),
    ("/studio/", "/en/studio/"),
    ("/produkty/", "/en/products/"),
    ("/sluzby/", "/en/services/"),
    ("/kontakt/", "/en/contact/"),
    ("/mereni-webu/", "/en/website-measurement/"),
    ("/podpora/", "/en/support/"),
    ("/pravni/", "/en/legal/"),
    ("/quietsafe/prirucka/", "/en/quietsafe/guide/"),
]
PRODUCT = {"en": "/quietsafe/", **{
    lang: f"/quietsafe/{lang[:2]}/"
    for lang in "cs de es fr it nl pl pt-BR ru sk tr uk".split()
}}
DOCUMENTS = {"/support.html", "/privacy-policy.html", "/terms.html"}


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.tags = []
        self.ids = []
        self.links = []
        self.choices = []
        self.in_picker = False
        self.title = ""
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a))
        if tag in {"nav", "details"} and {"studio-languages", "qs-language"} & set(a.get("class", "").split()):
            self.in_picker = True
        if self.in_picker and tag == "a" and "hreflang" in a:
            self.choices.append(a)
        if "id" in a:
            self.ids.append(a["id"])
        for key in ("href", "src", "poster"):
            if key in a:
                self.links.append(a[key])
        if a.get("property") == "og:image":
            self.links.append(a.get("content"))

    def handle_data(self, data):
        if self.lasttag == "title":
            self.title += data.strip()

    def handle_endtag(self, tag):
        if tag in {"nav", "details"}:
            self.in_picker = False

    def elements(self, name):
        return [attrs for tag, attrs in self.tags if tag == name]

    def is_studio(self):
        return any("studio-header" in a.get("class", "").split() for a in self.elements("header"))


def check(root):
    files = {}
    for file in root.rglob("*"):
        relative = file.relative_to(root)
        if relative.parts[0] == "pracovni-navrhy":
            continue
        if not any(s.startswith((".", "_")) for s in relative.parts) and file.is_file():
            files["/" + relative.as_posix()] = file
    pages = {url.removesuffix("index.html"): Page(file) for url, file in files.items()
             if url.endswith(".html") and not url.startswith("/admin/")}
    pairs = {url: {"cs": cs, "en": en} for cs, en in PAIRS for url in (cs, en)}
    studio = {url for url, page in pages.items() if page.is_studio()}
    urls = [node.text for node in ElementTree.parse(root / "sitemap.xml").findall("./{*}url/{*}loc")]
    errors = []
    if len(set(urls)) != len(urls):
        errors.append("Duplicitní adresa v sitemap.xml")
    for url in sorted(set(pairs) | studio | set(PRODUCT.values()) | DOCUMENTS):
        if url not in pages or (url in pairs and url not in studio):
            errors.append(f"{url} – chybí stránka nebo hlavička studia")
        if SITE + url not in urls:
            errors.append(f"{url} – chybí v sitemap.xml")
    for address in set(urls) - {SITE + path for path in pages}:
        errors.append(f"sitemap.xml – neznámá adresa {address}")

    for url, page in pages.items():
        if len(set(page.ids)) != len(page.ids):
            errors.append(f"{url} – duplicitní id")
        store_links = [a for a in page.elements("a")
                       if urlsplit(a.get("href", "")).hostname == "apps.microsoft.com"]
        if (url in PRODUCT.values() or url in ("/produkty/", "/en/products/")) and not store_links:
            errors.append(f"{url} – chybí odkaz do Microsoft Storu")
        for anchor in store_links:
            if anchor.get("target") != "_blank" or "noopener" not in anchor.get("rel", "").split():
                errors.append(f"{url} – Microsoft Store se musí otevřít samostatně (target a rel)")
        for raw in set(page.links):
            if not raw or not raw.strip():
                errors.append(f"{url} – prázdný odkaz")
                continue
            ref = urlsplit(urljoin(SITE + url, raw))
            if ref.hostname != urlsplit(SITE).hostname:
                continue
            path = unquote(ref.path)
            if path not in pages and path not in files:
                errors.append(f"{url} – chybí cíl {raw}")
            elif ref.fragment and path in pages and unquote(ref.fragment) not in pages[path].ids:
                errors.append(f"{url} – chybí kotva {raw}")

        if url not in studio and url not in PRODUCT.values():
            continue
        meta = {a.get("property") or a.get("name"): a.get("content", "") for a in page.elements("meta")}
        links = page.elements("link")
        canonical = [a.get("href") for a in links if a.get("rel") == "canonical"]
        if canonical != [SITE + url] or meta.get("og:url") != SITE + url:
            errors.append(f"{url} – nesprávná kanonická adresa nebo og:url")
        for key in ("description", "viewport", "og:title", "og:description", "og:image"):
            if not meta.get(key, "").strip():
                errors.append(f"{url} – chybí {key}")
        if not page.title or len(page.elements("h1")) != 1:
            errors.append(f"{url} – chybí titulek nebo jednoznačný hlavní nadpis")
        languages = {a.get("hreflang"): a.get("href", "") for a in links
                     if a.get("rel") == "alternate" and a.get("hreflang") != "x-default"}
        expected = PRODUCT if url in PRODUCT.values() else pairs.get(url)
        if expected and languages != {k: SITE + v for k, v in expected.items()}:
            errors.append(f"{url} – chybné jazykové protějšky")
        lang = next((a.get("lang") for a in page.elements("html")), None)
        choices = page.choices
        selected = [a["hreflang"] for a in choices if a.get("aria-current") == "page"]
        targets = {a["hreflang"]: urljoin(SITE + url, a.get("href", "")).split("?")[0] for a in choices}
        if (languages.get(lang) != SITE + url or selected != [lang] or targets != languages
                or len(choices) != len(languages)):
            errors.append(f"{url} – ověřte přepínač a aktivní jazyk {lang}")

    if errors:
        raise SystemExit("\n".join(sorted(errors)))
    print(f"OK – studio {len(studio)}, QuietSafe {len(PRODUCT)}, sitemap {len(urls)}, "
          f"zkontrolováno {len(pages)} HTML souborů")


if __name__ == "__main__":
    check(ROOT)
