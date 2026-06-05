# E156-PROTOCOL — Statin-Synth (Methodological Review)

- **Project:** lipid- (GitHub repo `lipid-`, user `mahmood726-cyber`)
- **Revived:** 2026-06-05 (from a single-file `lipid.html` dump)
- **Type:** single-file offline browser tool + Node-testable engine
- **Dashboard:** GitHub Pages (`index.html`)

## What changed in the revival

- Made **fully offline**: removed the Google Fonts CDN `<link>`; the app now
  loads no external resource (system fonts fall back). `grep -nE 'https?://|@import'`
  returns nothing.
- Extracted the pooled-statistics core into a pure `engine.js` (single source of
  truth). The original inline `calculateStats` **mutated the shared `TRIALS`
  objects** (`_vizX/_vizY`) on every redraw; the pure `computePooled` clones rows
  instead. Inline `TRIALS` + `calculateStats` duplicates were removed and the page
  now loads `engine.js`.
- Added `tests.js` (35 assertions, all passing).
- No correctness bug found in the arithmetic (√n-weighted RRR, n-weighted ARR,
  NNT) — verified against independent hand computation and left unchanged.
- Added Pages scaffold (`.nojekyll`, `.gitignore`, README); renamed
  `lipid.html` → `index.html`.

## Body (E156 draft — CURRENT BODY)

How much does relative-versus-absolute framing, and the choice to pool low-risk
primary-prevention trials, change the apparent benefit of statins? This dashboard
bundles ten standardised statin trials (4S, LIPID, HPS, WOSCOPS, AFCAPS, ASCOT,
JUPITER, HOPE-3, ALLHAT, MEGA) with five-year baseline risks and relative
reductions for MACE and mortality. It pools a square-root-of-n weighted relative
reduction and an n-weighted absolute reduction over time-scaled baseline risk,
deriving NNT as its inverse. Across the set the pooled relative reduction stays
near a quarter, while absolute reduction and NNT swing sharply as low-risk trials
enter or leave and the horizon shortens. A revival audit found the arithmetic
correct but extracted it from a render path that silently mutated the shared trial
table, locking the core behind a 35-assertion suite. The honest
reading is that framing and pooling composition, not new data, drive most
disagreement about statin benefit. The tool is a teaching aid for that problem,
not a clinical decision rule.

SUBMITTED: [ ]
