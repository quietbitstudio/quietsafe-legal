# Web QuietBit Studio

Statický web pro doménu `quietbitstudio.cz`. Zdrojové soubory v adresářích s podtržítkem slouží k sestavení. Na běžný webhosting se nahrává veřejná část se zachováním adresářů a výchozích souborů index.html. Nepřenášejte interní složky, konfiguraci služeb ani rozpracované návrhy.

## Postup úprav

Stránky studia mají českou a anglickou verzi. V `pages.json` má každá stránka cestu, název a popis. Soubory `<klíč>-cs.html` a `<klíč>-en.html` obsahují texty jednotlivých stránek. Hlavičku a patičku spravuje `base.html`. Katalog, podporu a právní rozcestník generuje `build.py` podle `products.json`. První aplikace v seznamu je na úvodní stránce. Nezveřejňujte fiktivní produkty.

Při přidání aplikace vytvořte produktovou stránku se sekcí `#galerie`, příručku se sekcemi `#faq`, `#updates` a `#backup` a připravte schválené právní dokumenty. Pro příručku doplňte vlastní klíč do pages.json, obě jazykové šablony a dvojici URL pro kontrolu v test_site.py. V katalogu přidejte záznam s jedinečným id, názvem, ikonou, snímkem, adresou obchodu bez parametrů, adresami dokumentů, klíčem příručky a oběma sadami popisků a URL. Další jazykové stránky produktu zahrňte i do mapy webu. Ověřte propojení oběma směry.

Z kořene webu spusťte v Pythonu 3.10 nebo novějším následující příkazy. První generátor vytváří 13 variant prezentace QuietSafe, druhý stránky studia a mapu webu. Parametr `--check` jen porovnává. Závěrečný test kontroluje odkazy, kotvy, jazyky a mapu webu.

```powershell
python -B quietsafe/_source/build.py
python -B _studio/build.py
python -B quietsafe/_source/build.py --check
python -B _studio/build.py --check
python -B _studio/test_site.py
```

Při změně verze QuietSafe ověřte galerii i informace v obou příručkách. Veřejné odkazy `/support.html`, `/terms.html`, `/privacy-policy.html`, historické dokumenty a produktové URL zůstávají na stejných adresách. Stránky `/podpora/` a `/pravni/` sdružují informace o produktech. Texty měření, souhlas a reklamní značky kontrolujte při úpravách záhlaví.

## Budoucí přesun hostingu

Zachovejte hlavní adresu HTTPS na quietbitstudio.cz. Připravte testovací kopii a ověřte všechny cesty včetně ověření vlastnictví domény, sitemap, podmínek a právních archivů. Zkontrolujte poštovní DNS a oprávnění služby pro měření. Před změnou DNS zajistěte funkční certifikáty i pro alternativní adresy. Doporučené budoucí přesměrování z qbstudio.cz a variant www je HTTP 301 na tutéž cestu a parametry pod https://quietbitstudio.cz. Samotné přidání doménového aliasu nezaručuje přesměrování. Změny hostingu a DNS jsou samostatná operace.
