/*
 * Statin-Synth engine — pure statistical core for the "Statin-Synth:
 * Methodological Review" dashboard (a Byrne-2022-style audit of how the
 * relative-vs-absolute framing and the trial-pooling strategy change the
 * apparent benefit of statins).
 *
 * Extracted VERBATIM (arithmetic-faithful) from the dashboard's inline
 * <script> so the statistical core is a single source of truth, importable
 * under Node for testing. Browser: functions are plain globals. Node:
 * module.exports at the bottom.
 *
 * Methodology (unchanged from the shipped app — this is NOT a log-scale
 * inverse-variance random-effects meta-analysis; it is the CTT-style
 * RRR/ARR illustration the app was built to teach):
 *
 *   - Pooled RRR = sqrt(n)-weighted average of per-trial RRR (proportional,
 *     constant across baseline risk).
 *   - Per-trial time-scaled baseline risk  risk_t = baseRisk5y * (duration/5).
 *   - Per-trial ARR = risk_t * RRR.
 *   - Pooled ARR = n-weighted average of per-trial ARR (sensitive to which
 *     trials are pooled — the "dilution effect").
 *   - NNT = round(1 / pooledARR), guarded for ARR <= 0.
 *
 * No correctness bug was found in this arithmetic during the 2026-06 revival;
 * the only change was extracting it out of the DOM-coupled inline script into
 * a pure, side-effect-free function (the original mutated trial objects with
 * `_vizX/_vizY` for the canvas; the pure core returns those as fresh fields
 * on a cloned row array instead of mutating the input).
 */

// The validated trial table, standardised to 5-year risk. Exported so both the
// page and the tests share one source of truth.
const TRIALS = [
    { id: '4S', name: '4S', type: 'sec', mace_risk: 0.28, mort_risk: 0.12, rrr_mace: 0.30, rrr_mort: 0.30, n: 4444 },
    { id: 'LIPID', name: 'LIPID', type: 'sec', mace_risk: 0.15, mort_risk: 0.11, rrr_mace: 0.24, rrr_mort: 0.22, n: 9014 },
    { id: 'HPS', name: 'HPS', type: 'mix', mace_risk: 0.19, mort_risk: 0.13, rrr_mace: 0.24, rrr_mort: 0.13, n: 20536 },
    { id: 'WOSCOPS', name: 'WOSCOPS', type: 'prim', mace_risk: 0.079, mort_risk: 0.04, rrr_mace: 0.31, rrr_mort: 0.22, n: 6595 },
    { id: 'AFCAPS', name: 'AFCAPS', type: 'prim', mace_risk: 0.055, mort_risk: 0.03, rrr_mace: 0.37, rrr_mort: 0.01, n: 6605 },
    { id: 'ASCOT', name: 'ASCOT', type: 'prim', mace_risk: 0.050, mort_risk: 0.04, rrr_mace: 0.36, rrr_mort: 0.13, n: 10305 },
    { id: 'JUPITER', name: 'JUPITER', type: 'prim', mace_risk: 0.068, mort_risk: 0.035, rrr_mace: 0.44, rrr_mort: 0.20, n: 17802 },
    { id: 'HOPE3', name: 'HOPE-3', type: 'prim', mace_risk: 0.065, mort_risk: 0.05, rrr_mace: 0.24, rrr_mort: 0.07, n: 12705 },
    { id: 'ALLHAT', name: 'ALLHAT', type: 'mix', mace_risk: 0.14, mort_risk: 0.15, rrr_mace: 0.09, rrr_mort: 0.01, n: 10355 },
    { id: 'MEGA', name: 'MEGA', type: 'prim', mace_risk: 0.025, mort_risk: 0.015, rrr_mace: 0.33, rrr_mort: 0.01, n: 7832 }
];

// Filter the trial set by pooling strategy. When low-risk trials are excluded,
// primary-prevention ('prim') trials are dropped (the de-dilution that drives
// Byrne's argument).
function filterTrials(trials, includeLowRisk) {
    return trials.filter(t => {
        if (!includeLowRisk && t.type === 'prim') return false;
        return true;
    });
}

// Pure pooled-statistics core. opts = { includeLowRisk, metric, outcome,
// duration }. Returns { avgRRR, avgARR, nnt, activeTrials } where each row in
// activeTrials carries _vizX (time-scaled baseline risk), _vizY (RRR or ARR per
// the chosen metric) and _vizType. Returns null for an empty active set.
function computePooled(trials, opts) {
    const includeLowRisk = opts.includeLowRisk;
    const metric = opts.metric;            // 'RRR' or 'ARR'
    const outcome = opts.outcome;          // 'MACE' or 'MORT'
    const duration = opts.duration;

    const active = filterTrials(trials, includeLowRisk);
    if (active.length === 0) return null;

    let pooledRRR_num = 0, pooledRRR_den = 0;
    let pooledARR_sum = 0, totalN = 0;
    const rows = [];

    active.forEach(t => {
        const timeScale = duration / 5.0;

        const baseRisk5y = outcome === 'MACE' ? t.mace_risk : t.mort_risk;
        const rrr = outcome === 'MACE' ? t.rrr_mace : t.rrr_mort;

        const risk_t = baseRisk5y * timeScale;

        // sqrt(n)-weighted average RRR (proportional, risk-independent).
        const w = Math.sqrt(t.n);
        pooledRRR_num += rrr * w;
        pooledRRR_den += w;

        // n-weighted average ARR (absolute, risk-dependent -> dilution).
        const arr = risk_t * rrr;
        pooledARR_sum += arr * t.n;
        totalN += t.n;

        rows.push(Object.assign({}, t, {
            _vizX: risk_t,
            _vizY: metric === 'RRR' ? rrr : arr,
            _vizType: t.type
        }));
    });

    const avgRRR = pooledRRR_num / pooledRRR_den;
    const avgARR = pooledARR_sum / totalN;
    const nnt = computeNNT(avgARR);

    return { avgRRR, avgARR, nnt, activeTrials: rows };
}

// NNT = inverse of the pooled ARR, rounded. Guarded: a non-positive ARR (no
// absolute benefit) yields the ">1000" sentinel rather than Infinity / a sign
// flip — faithful to the shipped UI's display rule.
function computeNNT(avgARR) {
    return avgARR > 0 ? Math.round(1 / avgARR) : '>1000';
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TRIALS, filterTrials, computePooled, computeNNT };
}
