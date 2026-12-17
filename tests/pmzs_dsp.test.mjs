// Testy výpočetního jádra PMZS playgroundu proti nezávislé teorii.
// Spuštění: node --test tests/*.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const D = createRequire(import.meta.url)('../docs/shared/pmzs_dsp.js');
const TAU = 2 * Math.PI;
const near = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≠ ${b} (tolerance ${tol})`);
const at = (S, f) => { const i = S.f.findIndex((x) => Math.abs(x - f) < 1e-6); assert.ok(i >= 0, `čára ${f} Hz chybí`); return { mag: S.mag[i], ph: S.ph[i] }; };
const cos = (N, fs, f, A = 1, ph = 0) => Float64Array.from({ length: N }, (_, n) => A * Math.cos((TAU * f * n) / fs + ph));
// Besselova funkce z integrální definice
const J = (n, b) => { let s = 0; const K = 4000; for (let i = 0; i < K; i++) { const t = (Math.PI * (i + 0.5)) / K; s += Math.cos(n * t - b * Math.sin(t)); } return s / K; };
// Q(x) numerickou integrací (Craigův tvar)
const Q = (x) => { let s = 0; const K = 4000; for (let i = 0; i < K; i++) { const t = ((i + 0.5) / K) * (Math.PI / 2); s += Math.exp((-x * x) / (2 * Math.sin(t) ** 2)); } return s / (2 * K); };

test('DFT souhlasí s definicí pro mocniny dvou i obecná N', () => {
  for (const N of [1, 2, 8, 31, 96, 100, 256, 288, 1000]) {
    const r = D.gauss(N, 1), i = D.gauss(N, 2), X = D.dft(r, i);
    for (let k = 0; k < N; k += Math.max(1, N >> 4)) {
      let a = 0, b = 0;
      for (let n = 0; n < N; n++) { const p = (-TAU * ((k * n) % N)) / N, c = Math.cos(p), s = Math.sin(p); a += r[n] * c - i[n] * s; b += r[n] * s + i[n] * c; }
      near(X.re[k], a, 1e-9, `N=${N} k=${k}`); near(X.im[k], b, 1e-9, `N=${N} k=${k}`);
    }
    const y = D.idft(X.re, X.im); for (let n = 0; n < N; n++) { near(y.re[n], r[n], 1e-10); near(y.im[n], i[n], 1e-10); }
  }
});

test('příklad z otázky 8: 4cos(10πt+π), fs=50, N=20 → |W|=2, fáze ±π', () => {
  const S = D.spectrum(cos(20, 50, 5, 4, Math.PI), 50);
  near(at(S, 5).mag, 2, 1e-12); near(at(S, -5).mag, 2, 1e-12);
  near(at(S, 5).ph, Math.PI, 1e-9); near(at(S, -5).ph, -Math.PI, 1e-9);
  assert.equal(S.ph.filter((p) => p !== null).length, 2);
});

test('okna: střední hodnota 1 po korekci, parametry podle Harrise', () => {
  const ref = { // postranní lalok, scallop, ENBW, šířka hlavního laloku
    rect: [-13.3, -3.92, 1.0, 2], bartlett: [-26.5, -1.82, 1.33, 4], hann: [-31.5, -1.42, 1.5, 4], hamming: [-42.7, -1.75, 1.36, 4],
  };
  for (const [t, [sl, sc, en, ml]] of Object.entries(ref)) {
    const m = D.windowMetrics(D.makeWindow(1024, t).w);
    near(m.sideLobe, sl, 0.7, t); near(m.scallop, sc, 0.04, t); near(m.enbw, en, 0.01, t); near(m.mainLobe, ml, 0.1, t);
  }
  const f = D.windowMetrics(D.makeWindow(1024, 'flattop').w);
  assert.ok(Math.abs(f.scallop) < 0.03 && f.sideLobe < -65 && f.mainLobe > 8, JSON.stringify(f));
  for (const t of ['rect', 'bartlett', 'hann', 'hamming', 'flattop']) {
    const { w } = D.makeWindow(256, t, true); near(w.reduce((a, b) => a + b) / 256, 1, 1e-12, t);
    const x = cos(256, 256, 40, 1).map((v, n) => v * w[n]); near(at(D.spectrum(x, 256), 40).mag, 0.5, 0.002, t);
  }
  const { w } = D.makeWindow(256, 'hann', true); near(w[127], 2, 0.02, 'Hanning 1−cos ze skript');
});

test('Welch: průměrování zmenší rozptyl, střední úroveň šumu nechá', () => {
  const x = D.gauss(1 << 17, 5), w = D.makeWindow(256, 'rect', true).w;
  const st = (P) => { const a = Array.from(P).slice(5, 120), m = a.reduce((p, q) => p + q) / a.length; return { m, r: Math.sqrt(a.reduce((p, q) => p + (q - m) ** 2, 0) / a.length) / m }; };
  const one = st(D.welch(x.subarray(0, 256), w, 0).P), W = D.welch(x, w, 0), many = st(W.P);
  assert.equal(W.K, 512); near(many.m * 256, 1, 0.02); near(one.r, 1, 0.3); near(many.r, 1 / Math.sqrt(512), 0.015);
  for (const [o, K] of [[0, 8], [0.5, 15], [2 / 3, 22], [0.75, 29]]) assert.equal(D.welch(new Float64Array(2048), D.makeWindow(256, 'hann').w, o).K, K);
  // s korigovaným oknem drží čára výšku i po průměrování: |X|² = (A/2)²
  const c = D.welch(cos(2048, 256, 40, 2), D.makeWindow(256, 'hann', true).w, 0.5); near(c.P[40], 1, 0.01);
});

test('Hannovo okno začíná i končí nulou, obdélník je samá jednička', () => {
  const h = D.makeWindow(64, 'hann').w; near(h[0], 0, 1e-12); near(h[63], 0, 1e-12); near(h[31], h[32], 1e-12);
  assert.ok(D.makeWindow(64, 'rect').w.every((v) => v === 1)); near(D.makeWindow(64, 'hamming').w[0], 0.08, 1e-12);
});

test('spectrum: omezení fmax, dB a dBp', () => {
  const S = D.spectrum(cos(256, 256, 30), 256, { fmax: 40 }); assert.equal(S.f.length, 81); near(S.f[0], -40, 1e-12); near(S.f[80], 40, 1e-12);
  near(D.dB(0.1), -20, 1e-9); near(D.dBp(0.1), -10, 1e-9); near(D.dB(-1), 0, 1e-12); assert.equal(D.dB(0), -120); assert.equal(D.dBp(0, -60), -60);
});

test('oktávy: pásma navazují, A²/2, součet = výkon signálu', () => {
  const fs = 16384, N = 16384;
  for (const b of [1, 3]) {
    for (const f of [71, 89, 112, 141, 355, 710, 1000, 1414, 1415, 3000]) {
      const B = D.octaveBands(cos(N, fs, f, 2), fs, b), hit = B.filter((x) => x.P > 1e-6);
      assert.equal(hit.length, 1, `${f} Hz leží v ${hit.length} pásmech`); near(hit[0].P, 2, 1e-9);
      assert.ok(hit[0].lo <= f && f < hit[0].hi);
    }
    const B = D.octaveBands(cos(N, fs, 100), fs, b);
    for (let i = 1; i < B.length; i++) near(B[i].lo, B[i - 1].hi, 1e-6);
    near(B[0].hi / B[0].lo, 2 ** (1 / b), 1e-12);
    // popisek = normovaný střed: od přesného se liší nejvýš o 2 %
    for (const x of B) near(parseFloat(x.label.replace(',', '.')) / x.fm, 1, 0.02, x.label);
    for (const x of B) assert.equal(x.partial, x.hi > fs / 2, x.label);
    assert.ok(B.some((x) => x.partial) && B.every((x) => x.lo < fs / 2));
  }
});

test('oktávy ze spojitého signálu: stejné frekvence se sčítají fázorově, různé výkonově', () => {
  const t = (c) => D.toneLines(c), c = (A, f, phi) => ({ A, f, phi });
  near(t([c(1, 100, 0), c(1, 100, 0)]).power, 2, 1e-12); // amplituda 2 → +6 dB
  assert.equal(t([c(1, 100, 0), c(1, 100, 180)]).f.length, 0); // vyruší se
  near(t([c(1, 100, 0), c(1, 100, 90)]).power, 1, 1e-12);
  near(t([c(1, 100, 0), c(1, 110, 0)]).power, 1, 1e-12); // různé frekvence → +3 dB
  const comps = [c(1, 100, 0), c(0.7, 250, 45), c(0.4, 1000, 90), c(0.3, 1000, 10)], S = t(comps), fs = 8192;
  const x = Float64Array.from({ length: fs }, (_, n) => comps.reduce((s, q) => s + q.A * Math.cos((TAU * q.f * n) / fs + (q.phi * Math.PI) / 180), 0)), W = D.spectrum(x, fs);
  near(x.reduce((s, v) => s + v * v, 0) / fs, S.power, 1e-9);
  S.f.forEach((f, i) => { near(at(W, f).mag, S.mag[i], 1e-9); near(at(W, f).ph, S.ph[i], 1e-6); });
  for (const b of [1, 3]) { const a = D.octaveBands(x, fs, b), q = D.octaveBandsOfTones(S, fs, b); a.forEach((v, i) => near(v.P, q[i].P, 1e-9, v.label)); }
});

test('aliasing: předpověď = poloha špičky v DFT, fáze se při zrcadlení otočí', () => {
  for (const fs of [10, 60, 100, 200, 370]) for (const f of [1, 30, 77, 100, 150, 263, 300]) {
    const r = D.aliasOf(f, fs), S = D.spectrum(cos(fs, fs, f, 1, 0.7), fs);
    let i = 0; S.mag.forEach((m, k) => { if (S.f[k] >= 0 && m > S.mag[i] + 1e-9 || S.f[i] < 0) i = k; });
    if (Math.abs(r) === fs / 2) continue; // leží na hraně, DFT ho má jen na −fs/2
    near(S.f[i], Math.abs(r), 1e-6, `f=${f} fs=${fs}`);
    if (r !== 0) near(at(S, Math.abs(r)).ph, r > 0 ? 0.7 : -0.7, 1e-6);
  }
});

test('analogové modulace: čáry podle teorie', () => {
  const p = { Am: 2, fm: 5, Ac: 1.5, fc: 100, ka: 0.3, Dp: 1.2, kf: 12 };
  const S = (mod, q = {}) => D.spectrum(D.analogMod({ ...p, mod, ...q }).v, 4096);
  let s = S('AM'); near(at(s, 100).mag, 0.75, 1e-9); near(at(s, 105).mag, (1.5 * 0.6) / 4, 1e-9); near(at(s, 95).mag, (1.5 * 0.6) / 4, 1e-9);
  assert.equal(s.mag.filter((m) => m > 1e-9).length, 6); near(D.analogMod({ ...p, mod: 'AM' }).index, 0.6, 1e-12);
  s = S('DSB-SC'); near(at(s, 100).mag, 0, 1e-9); near(at(s, 105).mag, 0.75, 1e-9);
  s = S('USSB'); near(at(s, 105).mag, 1.5, 1e-9); near(at(s, 95).mag, 0, 1e-9);
  s = S('LSSB'); near(at(s, 95).mag, 1.5, 1e-9); near(at(s, 105).mag, 0, 1e-9);
  s = S('QM'); near(at(s, 100).mag, 0, 1e-9); near(at(s, 105).ph, 0, 1e-6); near(at(s, 110).ph, Math.PI / 2, 1e-6); near(at(s, 90).ph, Math.PI / 2, 1e-6);
  for (const [mod, beta] of [['PM', 2.4], ['FM', 4.8]]) {
    s = S(mod); const o = D.analogMod({ ...p, mod }); near(o.beta, beta, 1e-12); near(o.BT, 2 * (beta + 1) * 5, 1e-9);
    for (let n = -8; n <= 8; n++) near(at(s, 100 + 5 * n).mag, (1.5 * Math.abs(J(n, beta))) / 2, 1e-6, `${mod} n=${n}`);
    // podíl výkonu v Carsonově pásmu = součet J_n² přes čáry uvnitř pásma
    let inb = 0; for (let n = -20; n <= 20; n++) if (Math.abs(n * 5) <= o.BT / 2 + 1e-9) inb += J(n, beta) ** 2;
    near(D.powerInBand(o.v, 4096, 100, o.BT), inb, 1e-6); assert.ok(inb > 0.97); near(o.dev, mod === 'FM' ? 24 : 12, 1e-9); near(Math.max(...o.R), 1.5, 1e-9); near(Math.min(...o.R), 1.5, 1e-9);
  }
});

test('analogové modulace: v(t) podle vzorců i s počáteční fází zprávy', () => {
  const p = { Am: 1.3, fm: 7, phi: 35, Ac: 1.4, fc: 90, ka: 0.6, Dp: 2.1, kf: 15 }, f0 = (35 * Math.PI) / 180;
  const F = {
    AM: (t, a, c) => 1.4 * (1 + 0.6 * 1.3 * Math.cos(a)) * Math.cos(c), 'DSB-SC': (t, a, c) => 1.4 * 1.3 * Math.cos(a) * Math.cos(c),
    USSB: (t, a, c) => 1.4 * 1.3 * Math.cos(c + a), LSSB: (t, a, c) => 1.4 * 1.3 * Math.cos(c - a),
    QM: (t, a, c) => 1.4 * 1.3 * (Math.cos(a) * Math.cos(c) - 0.6 * Math.cos(2 * TAU * 7 * t) * Math.sin(c)),
    PM: (t, a, c) => 1.4 * Math.cos(c + 2.1 * 1.3 * Math.cos(a)), FM: (t, a, c) => 1.4 * Math.cos(c + ((15 * 1.3) / 7) * Math.sin(a)),
  }, BT = { AM: 14, 'DSB-SC': 14, USSB: 7, LSSB: 7, QM: 28, PM: 2 * (2.73 + 1) * 7, FM: 2 * (19.5 + 7) };
  for (const [mod, v] of Object.entries(F)) {
    const o = D.analogMod({ ...p, mod }); near(o.BT, BT[mod], 1e-9, mod);
    for (let n = 0; n < 4096; n += 13) { const t = n / 4096; near(o.v[n], v(t, TAU * 7 * t + f0, TAU * 90 * t), 1e-9, mod); }
  }
});

test('obálka R(t) je nezáporná i při přemodulaci', () => {
  const o = D.analogMod({ mod: 'AM', Am: 2, fm: 5, Ac: 1.5, fc: 100, ka: 1 });
  o.R.forEach((v, n) => near(v, Math.abs(1.5 * (1 + 2 * Math.cos((TAU * 5 * n) / 4096))), 1e-9));
  D.blockEnvelope({ Ac: 1, fc: 500, fm: 5, m: 1.5, RC: 0.02 }).ref.forEach((v, n) => near(v, Math.abs(1 + 1.5 * Math.cos((TAU * 5 * n) / 32768)), 1e-12));
});

test('omezovač: 30 % kolísání amplitudy zmizí, základní harmonická 4V/π', () => {
  const b = D.blockLimiter({ Ac: 1, fc: 200, fm: 5, dev: 20, am: 0.3, VL: 0.7 });
  near(b.rippleIn, 0.3, 0.01); assert.ok(b.rippleOut < 0.02, `zbytek ${b.rippleOut}`);
  const z = D.analytic(b.y); near(Math.hypot(z.re[5000], z.im[5000]), (4 * 0.7) / Math.PI, 0.02);
  const S = D.spectrum(D.blockLimiter({ Ac: 1, fc: 200, fm: 5, dev: 0, am: 0, VL: 1 }).pre, 32768);
  near(at(S, 200).mag, 2 / Math.PI, 0.005); near(at(S, 400).mag, 0, 0.01); near(at(S, 600).mag, 2 / (3 * Math.PI), 0.005);
  // fáze θ(t) = β·sin(ωm t) projde beze změny
  for (let n = 0; n < b.y.length; n += 101) { const s = n / 32768; near(b.y[n], ((4 * 0.7) / Math.PI) * Math.cos(TAU * 200 * s + 4 * Math.sin(TAU * 5 * s)), 0.03); }
});

test('směšovač: součet a rozdíl, filtr vybere jednu složku', () => {
  const q = { Ac: 2, fRF: 150, fm: 5, fLO: 110, ALO: 1 };
  let s = D.spectrum(D.blockMixer({ ...q, sel: 'none' }).y, 32768); near(at(s, 40).mag, 0.5, 1e-9); near(at(s, 260).mag, 0.5, 1e-9); near(at(s, 45).mag, 0.125, 1e-9);
  s = D.spectrum(D.blockMixer({ ...q, sel: 'dif' }).y, 32768); near(at(s, 40).mag, 0.5, 1e-9); near(at(s, 260).mag, 0, 1e-9);
  s = D.spectrum(D.blockMixer({ ...q, sel: 'sum' }).y, 32768); near(at(s, 40).mag, 0, 1e-9); near(at(s, 260).mag, 0.5, 1e-9);
  // oscilátor nad dvojnásobkem nosné: rozdíl 160 Hz leží nad fRF, přesto ho filtr musí pustit
  const h = { Ac: 2, fRF: 100, fm: 5, fLO: 260, ALO: 1 }; s = D.spectrum(D.blockMixer({ ...h, sel: 'dif' }).y, 32768); near(at(s, 160).mag, 0.5, 1e-9); near(at(s, 360).mag, 0, 1e-9);
  s = D.spectrum(D.blockMixer({ ...h, sel: 'sum' }).y, 32768); near(at(s, 160).mag, 0, 1e-9); near(at(s, 360).mag, 0.5, 1e-9);
});

test('detektor obálky sleduje obálku jen pro Tc ≪ RC ≪ Tm', () => {
  const e = (RC) => { const b = D.blockEnvelope({ Ac: 1, fc: 1000, fm: 4, m: 0.5, RC }); let s = 0; b.y.forEach((v, n) => (s += (v - b.ref[n]) ** 2)); return Math.sqrt(s / b.y.length); };
  const good = e(0.02); assert.ok(good < 0.04, `RC ok: ${good}`); assert.ok(e(0.0005) > 5 * good); assert.ok(e(0.4) > 5 * good);
  const b = D.blockEnvelope({ Ac: 2, fc: 500, fm: 5, m: 0.5, RC: 0.02 }); near(b.RCmax, Math.sqrt(0.75) / (0.5 * TAU * 5), 1e-12);
  b.ref.forEach((v, n) => near(v, 2 * (1 + 0.5 * Math.cos((TAU * 5 * n) / 32768)), 1e-12));
});

test('FM detektor a multiplikativní detektor obnoví m(t)', () => {
  const b = D.blockFmDet({ Ac: 1.3, fc: 300, fm: 5, Am: 1.5, kf: 30 }); b.y.forEach((v, n) => near(v, b.ref[n], 2e-3));
  near(b.dev, 45, 1e-12); b.ref.forEach((v, n) => near(v, 1.5 * Math.cos((TAU * 5 * n) / 32768), 1e-12));
  b.x.forEach((v, n) => near(v, 1.3 * Math.cos((TAU * 300 * n) / 32768 + 9 * Math.sin((TAU * 5 * n) / 32768)), 1e-9));
  const q = D.blockProduct({ Am: 1.2, fc: 100, fm: 5, phase: 60 });
  for (let n = 0; n < q.x.length; n += 17) { const m = 1.2 * Math.cos((TAU * 5 * n) / 32768), c = (TAU * 100 * n) / 32768; near(q.ref[n], m, 1e-12); near(q.x[n], m * Math.cos(c), 1e-9); near(q.pre[n], 2 * m * Math.cos(c) * Math.cos(c + Math.PI / 3), 1e-9); }
  for (const ph of [0, 45, 60, 90, 180]) { const m = D.blockProduct({ Am: 1.2, fc: 100, fm: 5, phase: ph }), c = Math.cos((ph * Math.PI) / 180); for (let n = 0; n < m.y.length; n += 37) near(m.y[n], c * m.ref[n], 1e-9, `φ=${ph}`); }
});

test('kvantizér: 2^n hladin, chyba ≤ q/2, SNR ≈ 6,02n+1,76+20log(Am)', () => {
  for (let n = 1; n <= 10; n++) {
    const L = new Set(); let mx = 0, q;
    for (let v = -1; v <= 1 + 1e-12; v += 1e-4) { const r = D.quantize(v, n); L.add(r.i); mx = Math.max(mx, Math.abs(v - r.y)); q = r.q; }
    assert.equal(L.size, 2 ** n); assert.ok(mx <= q / 2 + 1e-9);
  }
  for (const n of [4, 6, 8, 10]) near(D.quantSNR(1, n), 6.02 * n + 1.76, 0.6, `n=${n}`);
  near(D.quantSNR(0.5, 10), 6.02 * 10 + 1.76 - 6.02, 0.5);
  for (const n of [1, 3, 8]) { assert.equal(D.quantize(1, n).i, 2 ** n - 1); assert.equal(D.quantize(-1, n).i, 0); }
});

test('Grayův kód: tabulka ze skript a změna jediného bitu', () => {
  assert.deepEqual([7, 6, 5, 4, 3, 2, 1, 0].map((i) => D.grayCode(i, 3)), ['110', '111', '101', '100', '000', '001', '011', '010']);
  for (let n = 1; n <= 8; n++) { const c = Array.from({ length: 2 ** n }, (_, i) => D.grayCode(i, n)); assert.equal(new Set(c).size, 2 ** n); for (let i = 1; i < c.length; i++) assert.equal([...c[i]].filter((b, k) => b !== c[i - 1][k]).length, 1); }
});

test('PAM/PWM/PPM/PNM: informaci nese správný parametr, výška pulzu se nemění', () => {
  for (const fp of [10, 35, 100]) for (const method of ['PCM', 'PAM', 'PWM', 'PPM', 'PNM']) {
    const c = D.convert({ method, Am: 0.8, fm: 3, fp, bits: 4 }), P = 256;
    for (let k = 0; k < fp; k++) {
      const seg = c.s.slice(k * P, (k + 1) * P), w = Math.round(0.8 * Math.cos((TAU * 3 * k) / fp) * 1e12) / 1e12, u = (w + 1) / 2, on = seg.reduce((a, v) => a + (v !== 0), 0);
      if (method === 'PCM') near(seg[100], w, c.q / 2 + 1e-9);
      if (method === 'PAM') { near(seg[0], w, 1e-12); if (Math.abs(w) > 1e-9) assert.equal(on, 64); }
      if (method === 'PWM') near(on / P, 0.05 + 0.9 * u, 1 / P);
      if (method === 'PPM') { assert.equal(on, 26); near(seg.findIndex((v) => v !== 0), u * 230, 0.51); }
      if (method === 'PNM') { let r = 0; for (let i = 0; i < P; i++) if (seg[i] && !(i && seg[i - 1])) r++; assert.equal(r, Math.round(7 * u)); }
      if (['PWM', 'PPM', 'PNM'].includes(method)) assert.ok(seg.every((v) => v === 0 || v === 1));
    }
  }
  const pc = D.convert({ method: 'PCM', Am: 0.9, fm: 3, fp: 40, bits: 3 }); pc.err.forEach((e, k) => near(e, pc.wk[k] - pc.info[k], 1e-12)); assert.equal(pc.err.length, 40);
  // periodická zpráva dává periodicky stejné impulsy (zaokrouhlování je nesmí rozhodit)
  for (const method of ['PCM', 'PWM', 'PPM', 'PNM']) { const c = D.convert({ method, Am: 1, fm: 5, fp: 20, bits: 3 }); for (let n = 0; n + 4 * 256 < c.s.length; n++) assert.equal(c.s[n], c.s[n + 4 * 256], method); }
  // schody PCM: |S(fm)| = Am/2·sinc(fm/fp), fáze −π·fm/fp
  const c = D.convert({ method: 'PCM', Am: 1, fm: 2, fp: 20, bits: 12 }), s = at(D.spectrum(c.s, c.fs), 2), x = (Math.PI * 2) / 20;
  near(s.mag, (0.5 * Math.sin(x)) / x, 2e-3); near(s.ph, -x, 0.02);
});

test('konstelace: M různých bodů, Es = 1, známé minimální vzdálenosti', () => {
  const dmin = (C) => { let d = 9; C.forEach((a, i) => C.forEach((b, j) => { if (i < j) d = Math.min(d, Math.hypot(a[0] - b[0], a[1] - b[1])); })); return d; };
  for (const [mod, Ms] of Object.entries(D.ORDERS)) if (mod !== 'FSK') for (const M of Ms) {
    const C = D.constellation(mod, M); assert.equal(C.length, M); assert.ok(dmin(C) > 0.1);
    near(C.reduce((a, [x, y]) => a + x * x + y * y, 0) / M, 1, 1e-12);
    if (mod === 'QAM') near(dmin(C), Math.sqrt(6 / (M - 1)), 1e-12); if (mod === 'PSK') near(dmin(C), 2 * Math.sin(Math.PI / M), 1e-12); if (mod === 'ASK') near(dmin(C), Math.sqrt(12 / (M * M - 1)), 1e-12);
    if (mod === 'APSK') near(dmin(C), { 8: 0.9194, 16: 0.5832, 32: 0.3817 }[M], 1e-3, `${M}-APSK`);
    if (mod === 'APSK' && M > 8) { const R = Math.max(...C.map((c) => Math.hypot(...c))), a = C.filter((c) => Math.hypot(...c) > 0.5 * R && Math.hypot(...c) < (M === 16 ? 2 : 0.8) * R).map((c) => ((Math.atan2(c[1], c[0]) * 180) / Math.PI + 360) % 30); assert.equal(a.length, 12); a.forEach((v) => near(v, 15, 1e-9, 'prstenec 12 bodů začíná na 15°')); }
  }
});

test('raised cosine: RRC*RRC = RC, nulová ISI, jednotková energie', () => {
  for (const r of [0, 0.25, 0.35, 0.5, 1]) {
    for (let k = -5; k <= 5; k++) near(D.rc(k, r), k === 0 ? 1 : 0, 1e-9, `r=${r} k=${k}`);
    if (r < 0.2) continue;
    for (const x of [0, 0.3, 1, 1.7]) { let s = 0; const h = 1 / 64; for (let t = -60; t <= 60; t += h) s += D.rrc(t, r) * D.rrc(x - t, r) * h; near(s, D.rc(x, r), 2e-3, `r=${r} x=${x}`); }
  }
});

test('digitální modulace: chybovost odpovídá teorii', () => {
  const ser = (mod, M, EsN0, n = 64000) => D.digital({ mod, M, EsN0, D: 10, fc: 20, nSym: n, sps: 2, seed: 7 }).errors / n;
  const g = (dB) => 10 ** (dB / 10), rel = (a, b, m) => near(a, b, Math.max(0.1 * b, 4 * Math.sqrt(b / 64000)), m);
  const qam = (M, s) => { const p = 2 * (1 - 1 / Math.sqrt(M)) * Q(Math.sqrt((3 * s) / (M - 1))); return 1 - (1 - p) ** 2; };
  rel(ser('OOK', 2, 8), Q(Math.sqrt(g(8))), 'OOK'); rel(ser('PSK', 2, 5), Q(Math.sqrt(2 * g(5))), 'BPSK');
  rel(ser('ASK', 4, 12), 1.5 * Q(Math.sqrt((6 * g(12)) / 15)), '4-ASK');
  rel(ser('QAM', 4, 8), qam(4, g(8)), '4-QAM'); rel(ser('QAM', 16, 15), qam(16, g(15)), '16-QAM'); rel(ser('QAM', 64, 20), qam(64, g(20)), '64-QAM');
  rel(ser('PSK', 8, 14), 2 * Q(Math.sqrt(2 * g(14)) * Math.sin(Math.PI / 8)), '8-PSK'); rel(ser('OFDM', 16, 15), qam(16, g(15)), 'OFDM = 16-QAM na subnosných');
  const C = (n, k) => (k ? (C(n - 1, k - 1) * n) / k : 1); // nekoherentní ortogonální M-FSK
  for (const M of [2, 4, 8, 16]) { let s = 0; for (let k = 1; k < M; k++) s += ((-1) ** (k + 1) / (k + 1)) * C(M - 1, k) * Math.exp((-k * g(8)) / (k + 1)); rel(ser('FSK', M, 8), s, `${M}-FSK`); }
});

test('digitální modulace: průběh nese data, výkon, spojitá fáze FSK, ortogonalita OFDM', () => {
  const q = { EsN0: 100, D: 10, fc: 100, nSym: 512 };
  for (const [mod, M, shape] of [['PSK', 4, 'rect'], ['QAM', 16, 'rc'], ['APSK', 16, 'rect'], ['FSK', 4, 'rect'], ['OFDM', 16, 'rect']]) {
    const a = D.digital({ ...q, mod, M, shape, seed: 1 }), b = D.digital({ ...q, mod, M, shape, seed: 2 });
    assert.ok(a.v.some((v, n) => Math.abs(v - b.v[n]) > 0.1), `${mod} nenese data`); assert.equal(a.errors, 0);
    near(a.v.reduce((s, v) => s + v * v, 0) / a.v.length, 0.5, 0.05, `${mod} výkon`);
    if (a.rx.length) a.rx.forEach(([x, y], k) => { near(x, a.C[a.sym[k]][0], 1e-3); near(y, a.C[a.sym[k]][1], 1e-3); });
  }
  const f = D.digital({ ...q, mod: 'FSK', M: 4 }); for (let n = 1; n < f.gI.length; n++) assert.ok(Math.hypot(f.gI[n] - f.gI[n - 1], f.gQ[n] - f.gQ[n - 1]) < 0.16);
});

test('demodulace v(t): z pásmového signálu se vrátí komplexní obálka i data', () => {
  for (const [mod, M, shape] of [['PSK', 8, 'rect'], ['QAM', 16, 'rect'], ['APSK', 32, 'rect'], ['ASK', 4, 'rect']]) {
    const o = D.digital({ mod, M, EsN0: 100, D: 10, fc: 100, nSym: 64, shape, seed: 3 });
    for (let k = 0; k < 64; k++) { let a = 0, b = 0; for (let i = 0; i < 64; i++) { const n = k * 64 + i, c = (TAU * 100 * n) / o.fs; a += (2 * o.v[n] * Math.cos(c)) / 64; b -= (2 * o.v[n] * Math.sin(c)) / 64; } assert.equal(D.nearest(o.C, a, b), o.sym[k], mod); }
  }
});

test('jemnější krok v grafu dává stejná data i stejný průběh', () => {
  for (const q of [{ mod: 'FSK', M: 16 }, { mod: 'QAM', M: 16, shape: 'rect' }, { mod: 'PSK', M: 8, shape: 'rc' }, { mod: 'OFDM', M: 16, nSub: 16 }]) {
    const p = { EsN0: 20, D: 10, fc: 100, seed: 4, ...q }, a = D.digital({ ...p, nSym: 64 }), b = D.digital({ ...p, nSym: 32, sps: 256 });
    for (let k = 0; k < 16; k++) assert.equal(a.sym[k], b.sym[k]);
    for (let n = 0; n < 16 * 64; n++) near(a.v[n], b.v[4 * n], 1e-6, q.mod);
  }
});

test('FSK: vyšší symbol = vyšší frekvence; vysílač tvaruje odmocninou RC', () => {
  const o = D.digital({ mod: 'FSK', M: 4, EsN0: 100, D: 10, fc: 100, nSym: 64, seed: 5 }), z = D.analytic(o.v), sps = o.fs / 10;
  for (let k = 1; k < 63; k++) { const n = Math.round((k + 0.25) * sps), d = Math.round(sps / 2); let s = 0; for (let i = n; i < n + d; i++) s += Math.atan2(z.im[i + 1] * z.re[i] - z.re[i + 1] * z.im[i], z.re[i + 1] * z.re[i] + z.im[i + 1] * z.im[i]); near(((s / d) * o.fs) / TAU, 100 + (o.sym[k] - 1.5) * 10, 1.5, `symbol ${k}`); }
  // výkonové spektrum RRC je RC: na fc ± D/2 klesne o 3 dB (RC ve vysílači by dal 6 dB), za (1+r)D/2 už nic není
  const q = D.digital({ mod: 'QAM', M: 16, EsN0: 100, D: 10, fc: 100, nSym: 4096, shape: 'rc', r: 0.35, seed: 5 }), p = D.psd(q.v, q.fs);
  const lv = (a, b) => { let s = 0, n = 0; p.f.forEach((f, i) => { const x = Math.abs(f - 100); if (x >= a && x <= b) { s += 10 ** (p.L[i] / 10); n++; } }); return 10 * Math.log10(s / n); };
  near(lv(4.7, 5.3) - lv(0, 2.5), -3, 0.8); assert.ok(lv(7.5, 9) < -35, `mimo pásmo ${lv(7.5, 9)}`);
});

test('šířka pásma a spektrum digitálních modulací', () => {
  const B = (q) => D.bandwidth({ D: 10, shape: 'rect', r: 0.35, nSub: 16, ...q });
  near(B({ mod: 'QAM', M: 16 }).B, 20, 1e-12); near(B({ mod: 'QAM', M: 16, shape: 'rc' }).B, 13.5, 1e-12); near(B({ mod: 'OFDM', M: 4 }).B, 170 / 16, 1e-12);
  [[2, 1 / 3], [4, 0.4], [8, 1 / 3], [16, 4 / 17]].forEach(([M, e]) => near(B({ mod: 'FSK', M }).eta, e, 1e-12)); near(B({ mod: 'QAM', M: 64 }).eta, 3, 1e-12);
  const top = (q) => { const o = D.digital({ EsN0: 100, D: 10, fc: 100, nSym: 512, ...q }); return D.psd(o.v, o.fs); }, lv = (p, f, h = 0.5) => { let s = 0, n = 0; p.f.forEach((v, i) => { if (Math.abs(v - f) <= h) { s += 10 ** (p.L[i] / 10); n++; } }); return 10 * Math.log10(s / n); }; // průměr přes ±h Hz
  const q = top({ mod: 'PSK', M: 4 }); for (const s of [-1, 1]) { near(lv(q, 100 + 5 * s, 1) - lv(q, 100, 1), 20 * Math.log10(2 / Math.PI), 2.5, 'sinc² v polovině laloku'); assert.ok(lv(q, 100 + 10 * s) < lv(q, 100, 1) - 18, 'nula sinc² na fc ± D'); }
  const f = top({ mod: 'FSK', M: 4 }); for (const t of [85, 95, 105, 115]) assert.ok(lv(f, t, 0.1) > lv(f, t + 5) + 6, `tón FSK ${t} Hz`);
  const o = top({ mod: 'OFDM', M: 4 }); assert.ok(lv(o, 95.4) > -8 && lv(o, 104) > -8 && lv(o, 110) < -12); // −N/2 … N/2−1: střed pásma je o Δf/2 níž
});

test('eye diagram: bez šumu otevřené ve středu symbolu, šum ho zavírá', () => {
  for (const shape of ['rect', 'rc']) {
    const spread = (EsN0) => { const e = D.eyeSignal({ mod: 'PSK', M: 2, EsN0, shape, r: 0.5, nSym: 2000 }); let s = 0, c = 0; for (let k = e.skip; k < e.a.length - e.skip; k++, c++) s += (e.y[k * e.sps + e.sps / 2] - e.a[k]) ** 2; return Math.sqrt(s / c); };
    assert.ok(spread(200) < 2e-3); near(spread(10), D.sigmaOf(10), 0.012, shape); near(spread(0), D.sigmaOf(0), 0.04, shape);
  }
});
