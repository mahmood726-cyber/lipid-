# Statin-Synth — Methodological Review

A single-file, **fully offline** dashboard that audits how the *relative-vs-absolute*
framing and the *trial-pooling strategy* change the apparent benefit of statins
(a Byrne-2022-style methodological review). Toggle composite MACE vs mortality,
relative (RRR) vs absolute (ARR), pooling with/without low-risk primary-prevention
trials, and the time horizon — and watch the pooled RRR stay flat while the pooled
ARR and NNT swing dramatically.

**Live app:** open `index.html` (or the GitHub Pages link). No build step, no
network, no external CDN.

## Layout

```
index.html   single-file UI (loads engine.js; canvas forest/dilution plots)
engine.js    pure statistical core — runs in Node and the browser
tests.js     Node test harness, 35 assertions
LICENSE      Apache-2.0
```

## Statistical core (`engine.js`)

| Function | What it does |
|---|---|
| `TRIALS` | the bundled trial table (4S, LIPID, HPS, WOSCOPS, AFCAPS, ASCOT, JUPITER, HOPE-3, ALLHAT, MEGA), standardised to 5-year risk |
| `filterTrials(trials, includeLowRisk)` | drops primary-prevention (`prim`) trials when low-risk pooling is turned off (the de-dilution that drives Byrne's argument) |
| `computePooled(trials, opts)` | the pooled-statistics core: √n-weighted average RRR, n-weighted average ARR with time-scaled baseline risk, and NNT; returns `null` for an empty active set; never mutates its input |
| `computeNNT(avgARR)` | `round(1/ARR)`, with a `">1000"` sentinel guard for non-positive ARR |

**Method note.** This is intentionally *not* a log-scale inverse-variance
random-effects meta-analysis. It is the CTT-style RRR/ARR illustration the app
was built to teach: pooled RRR is proportional and roughly constant across
baseline risk, while pooled ARR is risk- and composition-dependent — the very
gap the methodological review is about.

## Fixes applied during revival (2026-06-05)

- **Made fully offline**: removed the Google Fonts CDN `<link>` (`grep -nE 'https?://|@import' index.html` now returns nothing); the app loads no external resource (system mono/sans fonts fall back).
- **Extracted the statistical core** into a pure, side-effect-free `engine.js`
  (single source of truth). The original inline `calculateStats` **mutated the
  shared `TRIALS` objects** with `_vizX/_vizY` on every redraw; the extracted
  `computePooled` clones rows instead, so the data table can no longer be
  silently corrupted by a render. The inline `TRIALS` array and `calculateStats`
  duplicates were deleted; the page now `<script src="engine.js">`s the core.
- **Added `tests.js`** (35 assertions, all passing) with a hand-worked example
  and edge cases.
- Added Pages scaffold (`.nojekyll`, `.gitignore`, this README); renamed
  `lipid.html` → `index.html`.

No correctness bug was found in the pooling arithmetic itself — the √n-weighted
RRR, n-weighted ARR, and NNT were verified against independent hand computation
and left unchanged.

## Tests

```
node tests.js
# 35 passed, 0 failed
```

Hand-worked example (two trials, MACE, 5-year horizon): A (risk 0.10, RRR 0.20,
n 100) and B (risk 0.20, RRR 0.40, n 400) give pooled RRR = (0.20·10 +
0.40·20)/30 = **1/3**, pooled ARR = (0.020·100 + 0.080·400)/500 = **0.068**, and
NNT = round(1/0.068) = **15**. Edge cases cover k=1, two-identical trials, the
empty-active-set guard (`null`), duration scaling, the mortality path, the NNT
sentinel, and input-purity (no `_vizX` leak onto `TRIALS`).

## Caveats

The bundled trial parameters are standardised teaching values, not a re-extraction
of each trial's published numbers; treat the dashboard as a methodological
illustration of relative-vs-absolute framing and pooling dilution, **not** a
clinical decision aid. Apache-2.0 licensed.
