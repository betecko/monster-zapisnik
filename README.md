# Monster zápisník

Osobní zápisník vypitých energeťáků do mobilu. Klepneš na plus, vybereš plechovku z lednice a appka si pohlídá kalendář, útratu i statistiky.

**[Otevřít appku](https://betecko.github.io/monster-zapisnik/)** · **[Stáhnout APK pro Android](https://github.com/betecko/monster-zapisnik/releases/latest/download/monster-zapisnik.apk)** · **[Co je nového](CHANGELOG.md)**

![Kalendář, lednice, přehled měsíce, víčka a Wrapped](docs/nahled.png)

*Na obrázku jsou ukázková data.*

## Co umí

- **Zápis na pár klepnutí.** Datum se doplní samo, cena je nepovinná.
- **Lednice se 70 Monstery**, včetně starších a těch, které se v Česku neprodávají. Vlastní příchuť si přidáš i s fotkou.
- **Red Bull navíc.** V Nastavení se dá zapnout a do lednice přibude dalších 10 plechovek.
- **Kalendář a přehled** po měsících i za celý rok: kolik kusů, kolik peněz a co se pilo nejvíc.
- **Postup:** levely, měsíční výzvy, sbírka příchutí a víčka, i tajná. Body jsou hlavně za ochutnávání, zapisování a pauzy, ne za množství.
- **Wrapped** od Silvestra do 7. ledna: celý rok v plechovkách.
- **Funguje i bez internetu**, když ji jednou otevřeš online.

## Instalace

**iPhone:** otevři [appku](https://betecko.github.io/monster-zapisnik/) v Safari, klepni na Sdílet a pak na Přidat na plochu.

**Android:** buď ji otevři v Chromu a v nabídce vyber Přidat na plochu, nebo si stáhni [APK](https://github.com/betecko/monster-zapisnik/releases/latest). APK potřebuje Android 7 nebo novější a Android se při instalaci zeptá na povolení neznámého zdroje.

**Počítač:** stačí prohlížeč. Appka je ale dělaná hlavně na mobil.

## Kde jsou zápisky

Jen v tvém zařízení. Nikam se neposílají, není tu žádný účet ani server.

Když smažeš data prohlížeče, zmizí i zápisky. Zapni si proto v **Nastavení** automatickou zálohu. Hned ti uloží soubor se vším a každý den ve 3 ráno (nebo při prvním otevření potom) udělá nový. Na iPhonu jeho uložení potvrdíš klepnutím. Když o zápisky přijdeš nebo měníš telefon, soubor v Nastavení načti a pokračuješ tam, kde jsi skončil/a.

## Pro zvědavé

Čisté HTML, CSS a JavaScript bez knihoven a bez sestavování. Stačí stáhnout repozitář a otevřít `index.html`. Zápisky se ukládají do IndexedDB.

| Soubor | Co v něm je |
| --- | --- |
| `js/app.js` | kalendář, lednice, přehled a nastavení |
| `js/flavors.js` | seznam příchutí, novou přidáš jedním řádkem |
| `js/progress.js` | XP, levely, výzvy a víčka |
| `js/wrapped.js`, `js/morph.js` | Wrapped a proměny mezi obrazovkami |
| `js/quips.js` | hlášky do Wrappedu |
| `js/db.js` | ukládání dat |
| `js/backup.js` | automatická záloha |
| `sw.js` | běh bez internetu |

Ikony ve spodní liště jsou z [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons) od Microsoftu. Licence MIT je v `icons/LICENSE-fluent.txt`.

## Ochranné známky

Soukromý fanouškovský projekt, který nemá nic společného s Monster Energy ani Red Bullem. Názvy, loga a obrázky plechovek patří jejich vlastníkům.
