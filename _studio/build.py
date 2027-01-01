"""Generátor statických stránek QuietBit Studio. Spusťte z libovolné složky."""
import argparse
from html import escape
import json
from pathlib import Path
import re
from string import Template
from urllib.parse import urlsplit

SOURCE = Path(__file__).resolve().parent
ROOT = SOURCE.parent
SITE = "https://quietbitstudio.cz"
LANGS = ('cs', 'en')
ACTIVE = ' aria-current="page"'
ARROW = '<span aria-hidden="true">→</span>'


def read(name):
    return (SOURCE / name).read_text(encoding='utf-8').strip()


PAGES = json.loads(read('pages.json'))
PRODUCTS = json.loads(read('products.json'))
BASE = Template(read('base.html'))
NAV = ('products', 'studio', 'services', 'support', 'contact')


def url(page, lang):
    path = PAGES[page][lang][0]
    return '/?lang=cs' if path == '/' else path


def link(href, label, cls='', current=False):
    style = f' class="{cls}"' if cls else ''
    target = ' target="_blank" rel="noopener"' if urlsplit(href).hostname == 'apps.microsoft.com' else ''
    return f'<a href="{escape(href)}"{style}{target}{ACTIVE if current else ""}>{label}</a>'


def app_card(product, lang, featured=False):
    cs = lang == 'cs'
    data = product[lang]
    label = escape(product['name'])
    guide = url(product['guide'], lang)
    gallery = data['url'] + '#galerie'
    region = 'cs-CZ' if cs else 'en-US'
    actions = [link(data['url'], ('Prohlédnout aplikaci' if cs else 'Explore the app') + ' ' + ARROW, 'studio-button')]
    if featured:
        actions.append(link(gallery, 'Galerie' if cs else 'Gallery', 'text-link'))
    else:
        actions.append(link(product['store'] + '?hl=' + region, 'Microsoft Store ↗', 'text-link'))
    resources = [
        link(gallery, 'Galerie' if cs else 'Gallery'),
        link(guide, 'Příručka' if cs else 'User guide'),
        link(guide+'#faq', 'Časté otázky' if cs else 'FAQ'),
        link(guide+'#updates', 'Aktualizace' if cs else 'Updates'),
        link(url('support', lang)+'#'+product['id'], 'Podpora' if cs else 'Support'),
        link(url('legal', lang)+'#'+product['id'], 'Právní informace' if cs else 'Legal'),
    ]
    extra = '' if featured else '<div class="resource-links">' + ''.join(resources) + '</div>'
    return f"""<article class="product" id="{product['id']}">
      <div class="product-copy">
        <h2><img src="{product['icon']}" width="62" height="62" alt="">{label}</h2>
        <p>{escape(data['description'])}</p>
        <div class="actions">{''.join(actions)}</div>
      </div>
      <a class="product-image" href="{escape(gallery)}">
        <img src="{product['preview']}" alt="{escape(data['alt'])}" width="2240" height="1400" loading="lazy">
      </a>
      {extra}
    </article>"""


def resource(product, lang, legal):
    cs = lang == 'cs'
    guide = url(product['guide'], lang)
    if legal:
        items = [(product['terms'], 'Licenční podmínky (EN)' if cs else 'License terms'),
                 (product['privacy'], 'Zásady ochrany soukromí (EN)' if cs else 'Privacy policy')]
    else:
        items = [(guide, 'První kroky' if cs else 'Getting started'),
                 (guide+'#backup', 'Zálohy a obnova' if cs else 'Backups and recovery'),
                 (guide+'#faq', 'Časté otázky' if cs else 'FAQ'),
                 (guide+'#updates', 'Aktualizace' if cs else 'Updates')]
    entries = ''.join(link(href, name) for href, name in items)
    return f"""<section class="resource" id="{product['id']}">
      <h2><img src="{product['icon']}" alt="" width="42" height="42">{link(product[lang]['url'], escape(product['name']))}</h2>
      <div class="resource-links">{entries}</div>
    </section>"""


def body(page, lang, title, description):
    cs = lang == 'cs'
    intro = f'<section class="container page-intro"><h1>{title}</h1><p>{description}</p></section>'
    if page == 'products':
        cards = '\n'.join(app_card(p, lang) for p in PRODUCTS)
        return intro + f'<div class="container page-content catalog">{cards}</div>'
    if page in ('support', 'legal'):
        items = ''.join(resource(p, lang, page=='legal') for p in PRODUCTS)
        if page == 'legal':
            more = link(url('measurement',lang), PAGES['measurement'][lang][1] + ' ' + ARROW, 'text-link')
        else:
            more = read('support-'+lang+'.html')
        return intro + f'<div class="container page-content resources">{items}{more}</div>'
    fragment = read(page+'-'+lang+'.html')
    if page == 'home':
        fragment = fragment.replace('{{featured}}', app_card(PRODUCTS[0], lang, True))
    return fragment


def render(page, lang):
    cs = lang == 'cs'
    path, title, description = PAGES[page][lang]
    nav = lambda keys: '\n'.join(link(url(k,lang), PAGES[k][lang][1],
                                      'nav-contact' if k=='contact' else '', page==k) for k in keys)
    schema = ''
    if page == 'home':
        org = {'@context':'https://schema.org', '@type':'Organization', 'name':'QuietBit Studio',
               'url': SITE+'/', 'email':'quietbitstudio@gmail.com', 'description':description,
               'logo': SITE+'/assets/quietbit-studio-google-1200.png'}
        schema = '<script type="application/ld+json">' + json.dumps(org, ensure_ascii=False).replace('<','\\u003c') + '</script>'
    document = BASE.substitute(
        lang=lang, locale='cs_CZ' if cs else 'en_US', site=SITE, schema=schema,
        guide_style='<link rel="stylesheet" href="/studio-guide.css?v=1">' if page == 'guide' else '',
        title=escape(title + ('' if page=='home' else ' | QuietBit Studio')),
        description=escape(description), canonical=SITE+path, url_cs=SITE+PAGES[page]['cs'][0],
        url_en=SITE+PAGES[page]['en'][0], skip='Přejít na obsah' if cs else 'Skip to content',
        home=url('home',lang), home_status=ACTIVE if page=='home' else '',
        navigation='Hlavní navigace' if cs else 'Main navigation', nav=nav(NAV),
        language='Jazyk' if cs else 'Language', cs=url(page,'cs'), en=url(page,'en'),
        cs_status=ACTIVE if cs else '', en_status='' if cs else ACTIVE,
        footer='Odkazy studia' if cs else 'Studio links', footer_nav=nav((*NAV,'legal')),
        body=body(page,lang,escape(title),escape(description)))
    return '\n'.join(line.rstrip() for line in document.splitlines()) + '\n'


def generate():
    destinations = {}
    if not PRODUCTS or len({p['id'] for p in PRODUCTS}) != len(PRODUCTS):
        raise ValueError('Katalog je prázdný nebo má duplicitní označení aplikace')
    urls = []
    for key, translations in PAGES.items():
        if set(translations) != set(LANGS):
            raise ValueError(key)
        for lang in LANGS:
            path = translations[lang][0]
            if not re.fullmatch(r'/(?:[a-z0-9-]+/)*',path) or path in urls:
                raise ValueError(path)
            urls.append(path)
            destinations[ROOT / path[1:] / 'index.html'] = render(key,lang)
    for app in PRODUCTS:
        if not re.fullmatch('[a-z0-9-]+',app['id']):
            raise ValueError(app['id'])
        for lang in LANGS:
            urls.append(urlsplit(app[lang]['url']).path)
        urls.extend([app['privacy'],app['terms']])
    gallery = json.loads((ROOT/'quietsafe/_source/gallery.json').read_text(encoding='utf-8'))
    urls.extend('/quietsafe/'+tag.split('-')[0]+'/' for tag in gallery if tag not in ('images','en-US'))
    urls.append('/support.html')
    sitemap = ['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    sitemap.extend(f'  <url><loc>{escape(SITE+path)}</loc></url>' for path in dict.fromkeys(urls))
    destinations[ROOT/'sitemap.xml'] = '\n'.join([*sitemap,'</urlset>',''])
    return destinations


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    check = parser.parse_args().check
    output = generate()
    for path, content in output.items():
        if check:
            if not path.is_file() or path.read_text(encoding='utf-8') != content:
                raise SystemExit(f'Neshoda souboru {path.name} v {path.parent}')
        else:
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_text(content, encoding='utf-8', newline='\n')
    print(f'{len(output)-1} HTML + sitemap.xml, {len(PRODUCTS)} aplikací')
