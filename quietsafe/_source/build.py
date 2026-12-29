"""Generate the static product pages. Run with --check to verify committed output."""

import argparse
import html
import json
import re
from pathlib import Path


SOURCE = Path(__file__).resolve().parent
PRODUCT = SOURCE.parent
SITE = "https://quietbitstudio.cz"
HOME = "/quietsafe/"
LANGUAGES = {
    "en": ("en", "en-US", "English", "EN"),
    "cs": ("cs", "cs-CZ", "Čeština", "CS"),
    "de": ("de", "de-DE", "Deutsch", "DE"),
    "es": ("es", "es-ES", "Español", "ES"),
    "fr": ("fr", "fr-FR", "Français", "FR"),
    "it": ("it", "it-IT", "Italiano", "IT"),
    "nl": ("nl", "nl-NL", "Nederlands", "NL"),
    "pl": ("pl", "pl-PL", "Polski", "PL"),
    "pt": ("pt-BR", "pt-BR", "Português (Brasil)", "PT-BR"),
    "ru": ("ru", "ru-RU", "Русский", "RU"),
    "sk": ("sk", "sk-SK", "Slovenčina", "SK"),
    "tr": ("tr", "tr-TR", "Türkçe", "TR"),
    "uk": ("uk", "uk-UA", "Українська", "UK"),
}
CONSENT_CONTROLS = {
    "#privacy-consent-title": "consent_title",
    ".privacy-consent__copy p": "consent_text",
    ".privacy-consent__copy a": "consent_more",
    '[data-consent="denied"]': "consent_essential",
    '[data-consent="granted"]': "consent_allow",
    ".privacy-settings-button": "consent_settings",
}
TOKEN = re.compile(r"\{\{([a-z_]+)\}\}")


def page_path(code):
    return HOME if code == "en" else f"{HOME}{code}/"


def json_script(value):
    return json.dumps(value, ensure_ascii=False).replace("<", "\\u003c")


def picker(code, label):
    _, _, name, badge = LANGUAGES[code]
    lines = [
        '      <details class="qs-language">',
        f'        <summary aria-label="{html.escape(label)} · {html.escape(name)}">',
        f'          <span aria-hidden="true">{badge}</span>'
        f'<span class="qs-language-name">{html.escape(name)}</span>',
        "        </summary>",
        '        <ul class="qs-language-menu">',
    ]
    for other, (tag, _, native, abbreviation) in LANGUAGES.items():
        href = page_path(other) + ("?lang=en" if other == "en" else "")
        current = ' aria-current="page"' if other == code else ""
        lines.append(
            f'          <li><a href="{href}" hreflang="{tag}" data-language="{other}"{current}>'
            f'<span lang="{tag}">{html.escape(native)}</span><small aria-hidden="true">{abbreviation}</small></a></li>'
        )
    return "\n".join([*lines, "        </ul>", "      </details>"])


def gallery_values(region, data):
    labels = data[region]
    files = data["images"]
    keys = ("gallery", "select", "expand", "enlarge", "previous", "next", "close", "full")
    if (len(files) != 10 or len(set(files)) != 10 or set(labels) != {*keys, "titles", "captions"}
            or not all(isinstance(labels[k], str) and labels[k].strip() for k in keys)):
        raise ValueError(f"{region}: incomplete gallery")
    values = {"gallery_" + k: html.escape(labels[k]) for k in keys}
    items, targets = [], []
    for i, (name, title, caption) in enumerate(zip(files, labels["titles"], labels["captions"], strict=True), 1):
        if not re.fullmatch(r"[a-z0-9-]+", name) or not title.strip() or not caption.strip():
            raise ValueError(f"{region}: invalid slide {i}")
        for ext in ("png", "webp"):
            if not (PRODUCT / "gallery" / f"{name}.{ext}").is_file():
                raise FileNotFoundError(name + "." + ext)
        url = HOME + "gallery/" + name
        title, caption = html.escape(title), html.escape(caption)
        current = ' aria-current="true"' if i == 1 else ''
        if i == 1:
            values.update(gallery_src=url + ".png", gallery_title=title, gallery_caption=caption)
        targets.append(f'<span id="galerie-{i}" class="qs-target" aria-hidden="true"></span>')
        items.append(f'<a class="qs-thumb" href="{url}.png" data-title="{title}" data-caption="{caption}"'
                     f' aria-label="{i:02d} · {title}" title="{title}"{current}>'
                     f'<img src="{url}.webp" width="320" height="200" loading="lazy" alt=""></a>')
    values.update(gallery_thumbs="\n          ".join(items), gallery_targets="".join(targets),
                  gallery_count=str(len(files)))
    return values


def build(code, template, copy, gallery):
    tag, region, _, _ = LANGUAGES[code]
    values = {key: html.escape(value) for key, value in copy.items()}
    values.update(gallery_values(region, gallery))
    values.update(
        studio_home="/?lang=cs" if code == "cs" else "/en/",
        guide_url="/quietsafe/prirucka/" if code == "cs" else "/en/quietsafe/guide/",
        canonical=SITE + page_path(code),
        alternates="\n".join([
            *(
                f'  <link rel="alternate" hreflang="{tag}" href="{SITE}{page_path(other)}">'
                for other, (tag, _, _, _) in LANGUAGES.items()
            ),
            f'  <link rel="alternate" hreflang="x-default" href="{SITE}{HOME}">',
        ]),
        tag=tag,
        language_home=" data-language-home" if code == "en" else "",
        language_codes=" ".join(LANGUAGES),
        og_locale=region.replace("-", "_"),
        store=f"https://apps.microsoft.com/detail/9PLM3BWGZHS3?hl={region}",
        language_picker=picker(code, copy["language_label"]),
        json_summary=json_script(copy["summary"]),
        consent_json=json_script({selector: copy[key] for selector, key in CONSENT_CONTROLS.items()}),
    )
    return TOKEN.sub(lambda match: values[match.group(1)], template)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    template = (SOURCE / "page.html").read_text(encoding="utf-8")
    required = set(json.loads((SOURCE / "cs.json").read_text(encoding="utf-8")))
    gallery = json.loads((SOURCE / "gallery.json").read_text(encoding="utf-8"))
    if set(gallery) != {"images", *(lang[1] for lang in LANGUAGES.values())}:
        raise ValueError("Gallery languages differ from the product pages")
    for code in LANGUAGES:
        copy = json.loads((SOURCE / f"{code}.json").read_text(encoding="utf-8"))
        if set(copy) != required or not all(isinstance(value, str) and value.strip() for value in copy.values()):
            raise SystemExit(f"{code}: incomplete translation or keys differ from cs.json")
        page = PRODUCT / "index.html" if code == "en" else PRODUCT / code / "index.html"
        result = build(code, template, copy, gallery)
        if args.check:
            if not page.is_file() or page.read_text(encoding="utf-8") != result:
                raise SystemExit(f"Regenerate {page}")
        else:
            page.parent.mkdir(exist_ok=True)
            page.write_text(result, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
