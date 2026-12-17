# Instrukce pro AI asistenta — Státnicové otázky VSB NRID PaISR

Tento soubor slouží jako kontext pro Copilot / Claude / jiný AI asistent. Přečti ho celý před jakoukoli prací na projektu.

Web je statický (GitHub Pages ze složky `docs/`), nic se nesestavuje. Vzhled a chování jsou na jednom místě v `docs/shared/`, stránky s otázkami obsahují jen obsah.

## Struktura projektu

```
docs/
├── index.html              ← hlavní stránka s přehledem otázek
├── pmzs_demo.html          ← interaktivní demonstrátor k otázkám 8–14 (#ot8 … #ot14 otevře danou otázku)
├── COPILOT_INSTRUCTIONS.md ← tento soubor
├── RS/  PMZS/  MS/  PaISR/ ← stránky s otázkami (1–7, 8–14, 15–20, bez čísla)
├── podcast/                ← zvukové soubory
└── shared/
    ├── site.css            ← celý vzhled (barvy, písmo, boxy, tabulky, tisk, mobil)
    ├── site.js             ← menu (seznam NAV), obsah, přehrávač, zvětšení obrázků, předchozí/další, vzorce
    ├── pmzs_dsp.js         ← výpočty demonstrátoru
    ├── katex/  fonts/      ← sazba vzorců a písma, uložené lokálně
    └── favicon.svg
tests/pmzs_dsp.test.mjs     ← testy výpočtů: node --test tests/*.mjs
```

## Jak přidat novou otázku

1. Ulož soubor `{číslo}_{slug}.html` (PaISR jen `{slug}.html`) do složky předmětu a použij šablonu níže.
2. Přidej jeden řádek do `NAV` na začátku `docs/shared/site.js`. Z něj se skládá menu i odkazy předchozí/další na všech stránkách.
3. Přidej jeden řádek do příslušného seznamu v `docs/index.html` (zkopíruj sousední položku).

## Šablona stránky

`data-subject` (`rs`, `pmzs`, `ms`, `paisr`) určuje barvu a ikonu předmětu.

```html
<!DOCTYPE html>
<html lang="cs" data-subject="pmzs">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Otázka {ČÍSLO} – {NÁZEV}</title>
<link rel="icon" href="../shared/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../shared/katex/katex.min.css">
<link rel="stylesheet" href="../shared/site.css">
<script defer src="../shared/katex/katex.min.js"></script>
<script defer src="../shared/katex/auto-render.min.js"></script>
</head>
<body>
<header class="topbar" id="topbar">
  <div class="topbar-inner">
    <a class="brand" href="../index.html" aria-label="Hlavní stránka">
      <strong>Státnicové otázky</strong>
      <span>README a přehled vypracovaných HTML otázek</span>
    </a>
  </div>
</header>
<div class="page">

<h1>Otázka {ČÍSLO} – {NÁZEV}</h1>
<p class="subtitle">Stručný popis · NMgr. Řídicí a informační systémy 2026 · Podklady: {PŘEDMĚT}</p>

<!-- volitelně -->
<div class="podcast"><span class="podcast-label">Podcast</span><audio controls preload="none" src="../podcast/{SOUBOR}.m4a"></audio></div>

<h2 id="s1">1. Sekce</h2>
<p>Text se vzorcem \(f_s > 2f_{max}\) v řádku.</p>
<div class="def">Definice nebo klíčový pojem.</div>
<div class="formula">\[ W_k = \sum_{n=0}^{N-1} w[n]\, e^{-j2\pi kn/N} \]</div>
<div class="note">Poznámka nebo tip k zapamatování.</div>

</div>
<script defer src="../shared/site.js"></script>
</body>
</html>
```

Obsah v levém sloupci vznikne sám z nadpisů `h2`. Vlastní `<div class="toc">` (nadpis `h3` a seznam odkazů) piš jen tehdy, když má mít jiné popisky.

## Třídy, které umí site.css

| Třída | K čemu |
|-------|--------|
| `.def` | definice |
| `.note` | poznámka, tip |
| `.danger`, `.trap` | častá chyba, past |
| `.ok` | správně |
| `.formula` | samostatný vzorec |
| `.grid2` + `.card` | dva sloupce s kartami |
| `.fig` | obrázek nebo SVG schéma s popiskem |

## Pravidla

- **Vzorce vždy v LaTeXu:** v textu `\( … \)`, samostatně `\[ … \]`. Nepiš je jako běžný text ani pomocí `<sub>`/`<sup>`.
- **Žádné `<style>` s barvami a písmem ve stránce.** Když něco chybí, doplň to do `site.css`, ať to platí všude.
- **Barvy ber z proměnných** (`--c` barva předmětu, `--ink` text, `--soft` podklad, `--line` linky), nepiš je natvrdo.
- **Obrázky** ulož do repozitáře a odkazuj relativně. Cesta `file:///C:/…` funguje jen na jednom počítači.
- **Velikost obrázku** se píše přímo k němu: `<img src="…" alt="…" style="--w:600px">` (stejně u `<svg>`). Zvol šířku, při které má písmo v obrázku zhruba velikost popisku pod ním. Sloupec má 860 px, obrázek ho nemusí vyplnit. Po kliknutí se obrázek zvětší.
- **Výřez ze skenu** (schování okrajů a uříznutých řádků): `<span class="crop" style="--w:600px;--ar:ŠÍŘKA/VÝŠKA"><img … style="width:…%;margin:-…% 0 0 -…%"></span>`; procenta se počítají z šířky výřezu. Kliknutím se otevře celý sken.
- **Dva obrázky vedle sebe**: `<div class="img-row"><div style="--w:400px"><img …><p class="figcap">…</p></div>…</div>`; když se nevejdou, zalomí se pod sebe.
- **Vzorec nedávej jako obrázek**, když je na stránce i vysázený.
- **SVG schémata** potřebují `viewBox`. Text v nich nesmí přesahovat čáry ani jiný text.
- Po úpravě zkontroluj stránku na šířku 390 px a 1300 px.

## Demonstrátor PMZS

- Výpočty patří do `shared/pmzs_dsp.js`, stránka je jen kreslí. Po každé změně spusť `node --test tests/*.mjs` a k nové funkci přidej test.
- V popiscích i grafech je vzorec mezi `$…$`, např. `label="Frekvence $f_m$ [Hz]"`.
