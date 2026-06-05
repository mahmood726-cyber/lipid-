/*
 * Node tests for the Statin-Synth engine. Run: node tests.js
 *
 * Every expected value is hand-derived INDEPENDENTLY of the engine (worked out
 * on paper / by a separate closed-form, not by calling computePooled and
 * snapshotting its output).
 */
const { TRIALS, filterTrials, computePooled, computeNNT } = require('./engine.js');

let pass = 0, fail = 0;
function ok(name, cond, detail) {
    if (cond) { pass++; console.log('  ok  ' + name); }
    else { fail++; console.log(' FAIL ' + name + (detail ? '  -> ' + detail : '')); }
}
function close(a, b, tol) { return Math.abs(a - b) < (tol || 1e-9); }

// ---------------------------------------------------------------------------
// HAND-WORKED EXAMPLE (two trials, outcome=MACE, duration=5 => timeScale=1)
//
//   A: mace_risk=0.10, rrr_mace=0.20, n=100  -> sqrt(n)=10, ARR = 0.10*0.20 = 0.020
//   B: mace_risk=0.20, rrr_mace=0.40, n=400  -> sqrt(n)=20, ARR = 0.20*0.40 = 0.080
//
//   pooled RRR = (0.20*10 + 0.40*20) / (10 + 20)
//              = (2 + 8) / 30 = 10/30 = 0.333333...
//   pooled ARR = (0.020*100 + 0.080*400) / (100 + 400)
//              = (2 + 32) / 500 = 34/500 = 0.068
//   NNT        = round(1 / 0.068) = round(14.7058...) = 15
// ---------------------------------------------------------------------------
const handTrials = [
    { id: 'A', type: 'sec', mace_risk: 0.10, mort_risk: 0.05, rrr_mace: 0.20, rrr_mort: 0.10, n: 100 },
    { id: 'B', type: 'sec', mace_risk: 0.20, mort_risk: 0.10, rrr_mace: 0.40, rrr_mort: 0.20, n: 400 }
];
const hand = computePooled(handTrials, { includeLowRisk: true, metric: 'RRR', outcome: 'MACE', duration: 5.0 });
ok('hand: avgRRR == 1/3', close(hand.avgRRR, 1 / 3), 'got ' + hand.avgRRR);
ok('hand: avgARR == 0.068', close(hand.avgARR, 0.068), 'got ' + hand.avgARR);
ok('hand: NNT == 15', hand.nnt === 15, 'got ' + hand.nnt);
ok('hand: 2 active trials', hand.activeTrials.length === 2);
ok('hand: _vizX == risk_t (B = 0.20)', close(hand.activeTrials[1]._vizX, 0.20));
ok('hand: _vizY == rrr in RRR mode (B = 0.40)', close(hand.activeTrials[1]._vizY, 0.40));

// Duration scaling: duration=10 doubles every risk_t -> ARR doubles, RRR unchanged.
//   avgARR = 0.136, NNT = round(1/0.136) = round(7.3529) = 7; avgRRR still 1/3.
const handDur10 = computePooled(handTrials, { includeLowRisk: true, metric: 'ARR', outcome: 'MACE', duration: 10.0 });
ok('dur10: avgRRR unchanged == 1/3', close(handDur10.avgRRR, 1 / 3), 'got ' + handDur10.avgRRR);
ok('dur10: avgARR doubled == 0.136', close(handDur10.avgARR, 0.136), 'got ' + handDur10.avgARR);
ok('dur10: NNT == 7', handDur10.nnt === 7, 'got ' + handDur10.nnt);
ok('dur10: _vizY == arr in ARR mode (B = 0.08*2 = 0.16)', close(handDur10.activeTrials[1]._vizY, 0.16));

// Mortality outcome path: uses mort_risk / rrr_mort instead.
//   A: 0.05,0.10,n=100 ARR=0.005 ; B: 0.10,0.20,n=400 ARR=0.020
//   avgRRR = (0.10*10 + 0.20*20)/30 = (1+4)/30 = 5/30 = 0.16666...
//   avgARR = (0.005*100 + 0.020*400)/500 = (0.5 + 8)/500 = 8.5/500 = 0.017
const handMort = computePooled(handTrials, { includeLowRisk: true, metric: 'RRR', outcome: 'MORT', duration: 5.0 });
ok('mort: avgRRR == 1/6', close(handMort.avgRRR, 1 / 6), 'got ' + handMort.avgRRR);
ok('mort: avgARR == 0.017', close(handMort.avgARR, 0.017), 'got ' + handMort.avgARR);

// ---------------------------------------------------------------------------
// k=1: single trial pools to itself (no NaN).
//   risk=0.10,rrr=0.20,n=100 -> avgRRR=0.20, avgARR=0.10*0.20=0.020, NNT=50
// ---------------------------------------------------------------------------
const one = computePooled([handTrials[0]], { includeLowRisk: true, metric: 'RRR', outcome: 'MACE', duration: 5.0 });
ok('k=1: avgRRR == 0.20 (not NaN)', !Number.isNaN(one.avgRRR) && close(one.avgRRR, 0.20), 'got ' + one.avgRRR);
ok('k=1: avgARR == 0.020', close(one.avgARR, 0.020), 'got ' + one.avgARR);
ok('k=1: NNT == 50', one.nnt === 50, 'got ' + one.nnt);

// ---------------------------------------------------------------------------
// Two identical trials: pooled == the single trial; weights cancel.
//   avgRRR = 0.20, avgARR = 0.020, NNT = 50, totalN irrelevant to averages.
// ---------------------------------------------------------------------------
const twin = computePooled([{ ...handTrials[0] }, { ...handTrials[0] }], { includeLowRisk: true, metric: 'RRR', outcome: 'MACE', duration: 5.0 });
ok('twin: avgRRR == 0.20', close(twin.avgRRR, 0.20), 'got ' + twin.avgRRR);
ok('twin: avgARR == 0.020', close(twin.avgARR, 0.020), 'got ' + twin.avgARR);
ok('twin: NNT == 50', twin.nnt === 50);

// ---------------------------------------------------------------------------
// Empty guard: when the active set is empty, returns null (no divide-by-zero).
//   All-'prim' list with includeLowRisk=false drops everything.
// ---------------------------------------------------------------------------
const allPrim = [
    { id: 'P1', type: 'prim', mace_risk: 0.05, mort_risk: 0.02, rrr_mace: 0.3, rrr_mort: 0.1, n: 100 },
    { id: 'P2', type: 'prim', mace_risk: 0.06, mort_risk: 0.03, rrr_mace: 0.3, rrr_mort: 0.1, n: 100 }
];
ok('empty (all prim, exclude low risk) -> null', computePooled(allPrim, { includeLowRisk: false, metric: 'RRR', outcome: 'MACE', duration: 5.0 }) === null);
ok('truly empty trial list -> null', computePooled([], { includeLowRisk: true, metric: 'RRR', outcome: 'MACE', duration: 5.0 }) === null);

// ---------------------------------------------------------------------------
// filterTrials: dilution / de-dilution.
// ---------------------------------------------------------------------------
ok('filter: includeLowRisk keeps all 10', filterTrials(TRIALS, true).length === 10);
ok('filter: exclude drops all 6 prim -> 4 left (sec+mix)', filterTrials(TRIALS, false).length === 4);
ok('filter: no prim remain when excluded', filterTrials(TRIALS, false).every(t => t.type !== 'prim'));

// ---------------------------------------------------------------------------
// computeNNT guard: non-positive ARR -> ">1000" sentinel, not Infinity.
// ---------------------------------------------------------------------------
ok('NNT(0.020) == 50', computeNNT(0.020) === 50);
ok('NNT(0) == ">1000"', computeNNT(0) === '>1000');
ok('NNT(-0.01) == ">1000"', computeNNT(-0.01) === '>1000');

// ---------------------------------------------------------------------------
// FULL bundled dataset, default state (MACE, duration=5, all trials).
// Independently recomputed by the closed-form sums (see derivation script):
//   avgRRR ~ 0.29154382, avgARR ~ 0.02864196, NNT = 35, totalN = 106193
// ---------------------------------------------------------------------------
const full = computePooled(TRIALS, { includeLowRisk: true, metric: 'RRR', outcome: 'MACE', duration: 5.0 });
ok('full: avgRRR ~ 0.2915438', close(full.avgRRR, 0.29154382, 1e-6), 'got ' + full.avgRRR);
ok('full: avgARR ~ 0.0286420', close(full.avgARR, 0.02864196, 1e-6), 'got ' + full.avgARR);
ok('full: NNT == 35', full.nnt === 35, 'got ' + full.nnt);
ok('full: 10 active trials', full.activeTrials.length === 10);

// De-diluted (exclude low risk): higher avgARR, lower avgRRR.
//   avgRRR ~ 0.21230147, avgARR ~ 0.03979153, NNT = 25
const dedil = computePooled(TRIALS, { includeLowRisk: false, metric: 'RRR', outcome: 'MACE', duration: 5.0 });
ok('dedil: avgRRR ~ 0.2123015', close(dedil.avgRRR, 0.21230147, 1e-6), 'got ' + dedil.avgRRR);
ok('dedil: avgARR ~ 0.0397915', close(dedil.avgARR, 0.03979153, 1e-6), 'got ' + dedil.avgARR);
ok('dedil: NNT == 25', dedil.nnt === 25, 'got ' + dedil.nnt);
ok('dedil: 4 active trials', dedil.activeTrials.length === 4);

// Purity: computePooled must NOT mutate the input trial objects (_vizX etc.).
ok('purity: input rows untouched (no _vizX leak)', TRIALS.every(t => !('_vizX' in t)));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail === 0 ? 0 : 1);
