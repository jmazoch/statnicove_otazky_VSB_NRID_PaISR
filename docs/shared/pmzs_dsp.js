/*
 * Výpočetní jádro PMZS playgroundu (docs/pmzs_demo.html).
 * Čisté funkce bez DOM — stejný kód používá stránka i testy (tests/pmzs_dsp.test.mjs).
 *
 * Konvence (shodné s vypracovanými otázkami 8–14):
 *   - oboustranné spektrum X_k = DFT{x}/N, tj. harmonická složka A·cos má na ±f výšku A/2
 *   - pásmový signál v(t) = Re{g(t)·e^{jωc t}} = x(t)·cos ωc t − y(t)·sin ωc t
 *   - délka záznamu 1 s a celočíselné frekvence ⇒ záznam je přesně periodický, spektrum bez úniku
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PMZS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = 2 * Math.PI;
  const rad = (deg) => (deg * Math.PI) / 180;
  const isPow2 = (n) => n > 0 && (n & (n - 1)) === 0;

  // DFT pro libovolné N
  function fftPow2(re, im) {
    const n = re.length;
    if (!isPow2(n)) throw new Error('fftPow2: N musí být mocnina dvou, je ' + n);
    for (let i = 1, j = 0; i < n; i++) {
      let b = n >> 1;
      for (; j & b; b >>= 1) j ^= b;
      j ^= b;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    const h = n >> 1, c = new Float64Array(h), s = new Float64Array(h);
    for (let k = 0; k < h; k++) { c[k] = Math.cos((TAU * k) / n); s[k] = -Math.sin((TAU * k) / n); }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len)
        for (let j = i, k = 0; k < half; j++, k++) {
          const wr = c[k * step], wi = s[k * step], q = j + half;
          const tr = re[q] * wr - im[q] * wi, ti = re[q] * wi + im[q] * wr;
          re[q] = re[j] - tr; im[q] = im[j] - ti; re[j] += tr; im[j] += ti;
        }
    }
  }

  // X[k] = Σ x[n]·e^{−j2πkn/N}; N mimo mocniny dvou přes Bluesteinův algoritmus
  function dft(xr, xi) {
    const N = xr.length;
    const re = Float64Array.from(xr), im = xi ? Float64Array.from(xi) : new Float64Array(N);
    if (isPow2(N)) { fftPow2(re, im); return { re, im }; }
    let M = 1; while (M < 2 * N - 1) M <<= 1;
    const c = new Float64Array(N), s = new Float64Array(N);
    for (let n = 0; n < N; n++) { const a = (Math.PI * ((n * n) % (2 * N))) / N; c[n] = Math.cos(a); s[n] = Math.sin(a); }
    const ar = new Float64Array(M), ai = new Float64Array(M), br = new Float64Array(M), bi = new Float64Array(M);
    for (let n = 0; n < N; n++) { ar[n] = re[n] * c[n] + im[n] * s[n]; ai[n] = im[n] * c[n] - re[n] * s[n]; }
    br[0] = c[0]; bi[0] = s[0];
    for (let n = 1; n < N; n++) { br[n] = br[M - n] = c[n]; bi[n] = bi[M - n] = s[n]; }
    fftPow2(ar, ai); fftPow2(br, bi);
    for (let k = 0; k < M; k++) { // součin, rovnou komplexně sdružený kvůli zpětné FFT
      const r = ar[k] * br[k] - ai[k] * bi[k], i = ar[k] * bi[k] + ai[k] * br[k];
      ar[k] = r; ai[k] = -i;
    }
    fftPow2(ar, ai);
    for (let k = 0; k < N; k++) {
      const r = ar[k] / M, i = -ai[k] / M;
      re[k] = r * c[k] + i * s[k]; im[k] = i * c[k] - r * s[k];
    }
    return { re, im };
  }

  function idft(Xr, Xi) {
    const N = Xr.length, neg = new Float64Array(N);
    for (let k = 0; k < N; k++) neg[k] = -Xi[k];
    const y = dft(Xr, neg);
    for (let n = 0; n < N; n++) { y.re[n] /= N; y.im[n] /= -N; }
    return y;
  }

  // Oboustranné spektrum seřazené od −fs/2. Fáze je null tam, kde je |X| pod prahem
  // (fáze numerického nuly nebo šumu nemá význam).
  function spectrum(x, fs, opt) {
    const { relTol = 0.01, fmax = Infinity } = opt || {};
    const N = x.length, { re, im } = dft(x), k0 = -Math.floor(N / 2);
    let mx = 0;
    for (let k = 0; k < N; k++) mx = Math.max(mx, Math.hypot(re[k], im[k]) / N);
    const thr = Math.max(1e-9, relTol * mx), f = [], mag = [], ph = [];
    for (let i = 0; i < N; i++) {
      const k = k0 + i, fk = (k * fs) / N;
      if (Math.abs(fk) > fmax + 1e-9) continue;
      const q = (k + N) % N, m = Math.hypot(re[q], im[q]) / N;
      f.push(fk); mag.push(m); ph.push(m >= thr ? cleanPhase(Math.atan2(im[q], re[q]), fk) : null);
    }
    return { f, mag, ph };
  }
  // ±π je tatáž fáze; zobrazujeme +π pro f ≥ 0 a −π pro f < 0 (lichá funkce)
  function cleanPhase(p, f) {
    if (Math.abs(p) > Math.PI - 1e-6) return f < 0 ? -Math.PI : Math.PI;
    return Math.abs(p) < 1e-9 ? 0 : p;
  }
  const dB = (ampl, floor = -120) => Math.max(floor, 20 * Math.log10(Math.max(Math.abs(ampl), 1e-300)));
  const dBp = (pow, floor = -120) => Math.max(floor, 10 * Math.log10(Math.max(pow, 1e-300)));

  // Ideální filtr (bez fázového posunu) pro přesně periodický záznam: propustí lo ≤ |f| ≤ hi
  function bandFilter(x, fs, lo, hi) {
    const N = x.length, X = dft(x);
    for (let k = 0; k < N; k++) {
      const f = (Math.min(k, N - k) * fs) / N;
      if (f < lo || f > hi) { X.re[k] = 0; X.im[k] = 0; }
    }
    return idft(X.re, X.im).re;
  }
  // Analytický signál z = x + j·x̂ (Hilbertova transformace)
  function analytic(x) {
    const N = x.length, X = dft(x);
    for (let k = 1; k < N; k++) {
      const g = k < N / 2 ? 2 : k === N / 2 ? 1 : 0;
      X.re[k] *= g; X.im[k] *= g;
    }
    return idft(X.re, X.im);
  }

  // Náhodná čísla (opakovatelná)
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Gaussovský šum N(0,1) — Boxova–Mullerova transformace
  function gauss(n, seed) {
    const u = rng(seed), out = new Float64Array(n);
    for (let i = 0; i < n; i += 2) {
      const r = Math.sqrt(-2 * Math.log(1 - u())), a = TAU * u();
      out[i] = r * Math.cos(a);
      if (i + 1 < n) out[i + 1] = r * Math.sin(a);
    }
    return out;
  }

  // Ot. 8: okenní funkce
  // Symetrický tvar se jmenovatelem N−1 jako ve skriptech.
  const FLAT = [1, 1.93, 1.29, 0.388, 0.0322]; // Flat Top (součet se střídavými znaménky na okraji ≈ 0)
  const FLAT_PEAK = FLAT.reduce((a, b) => a + b, 0);
  function windowRaw(N, type) {
    const w = new Float64Array(N);
    for (let n = 0; n < N; n++) {
      const z = (TAU * n) / (N - 1);
      switch (type) {
        case 'rect': w[n] = 1; break;
        case 'bartlett': w[n] = 1 - Math.abs((2 * n) / (N - 1) - 1); break;
        case 'hann': w[n] = 0.5 - 0.5 * Math.cos(z); break;
        case 'hamming': w[n] = 0.54 - 0.46 * Math.cos(z); break;
        case 'flattop':
          w[n] = (FLAT[0] - FLAT[1] * Math.cos(z) + FLAT[2] * Math.cos(2 * z) - FLAT[3] * Math.cos(3 * z) + FLAT[4] * Math.cos(4 * z)) / FLAT_PEAK;
          break;
        default: throw new Error('neznámé okno ' + type);
      }
    }
    return w;
  }
  // norm = true: okno se vydělí koherentním ziskem CG = Σw/N, takže střední hodnota je 1
  // a spektrální čára si zachová výšku (Hann → 1 − cos ze skript).
  function makeWindow(N, type, norm) {
    const w = windowRaw(N, type);
    let cg = 0; for (const v of w) cg += v; cg /= N;
    if (norm) for (let n = 0; n < N; n++) w[n] /= cg;
    return { w, cg };
  }
  // Spektrum samotného okna W(f)/W(0) v násobcích Δf (zero-padding)
  function windowSpectrum(w, pad, maxBin) {
    const N = w.length, L = N * pad, x = new Float64Array(L); x.set(w);
    const X = dft(x), W0 = Math.hypot(X.re[0], X.im[0]), bin = [], mag = [];
    for (let i = -maxBin * pad; i <= maxBin * pad; i++) {
      const k = (i + L) % L; bin.push(i / pad); mag.push(Math.hypot(X.re[k], X.im[k]) / W0);
    }
    return { bin, mag };
  }
  function windowMetrics(w) {
    const N = w.length, pad = 64, { mag } = windowSpectrum(w, pad, Math.min(40, N / 2 - 1)), c = (mag.length - 1) / 2;
    let i = c; while (mag[i] > 0.5) i++; // vrchol Flat Top je zvlněný, minimum hledáme až pod −6 dB
    while (i + 1 < mag.length && mag[i + 1] < mag[i]) i++;
    let side = 0; for (let j = i; j < mag.length; j++) side = Math.max(side, mag[j]);
    let s1 = 0, s2 = 0; for (const v of w) { s1 += v; s2 += v * v; }
    return {
      mainLobe: (2 * (i - c)) / pad,        // šířka hlavního laloku mezi prvními minimy [Δf]
      sideLobe: dB(side),                   // nejvyšší postranní lalok [dB]
      scallop: dB(mag[c + pad / 2]),        // největší chyba amplitudy (složka uprostřed mezi čarami) [dB]
      enbw: (N * s2) / (s1 * s1),           // ekvivalentní šumová šířka pásma [Δf]
    };
  }
  // Průměrování výkonových spekter s překryvem (Welch)
  function welch(x, w, overlap) {
    const N = w.length, hop = Math.max(1, Math.round(N * (1 - overlap))), P = new Float64Array(N), seg = new Float64Array(N);
    let K = 0;
    for (let s = 0; s + N <= x.length; s += hop, K++) {
      for (let n = 0; n < N; n++) seg[n] = x[s + n] * w[n];
      const X = dft(seg);
      for (let k = 0; k < N; k++) P[k] += (X.re[k] * X.re[k] + X.im[k] * X.im[k]) / (N * N);
    }
    for (let k = 0; k < N; k++) P[k] /= K;
    return { P, K };
  }

  // Ot. 9: oktávová analýza
  // Přesné oboustranné spektrum spojitého součtu kosinusovek. Složky stejné frekvence se sčítají
  // jako komplexní čísla (záleží na fázi), jejich výkony se tedy sčítat nesmějí.
  function toneLines(comps) {
    const acc = new Map();
    for (const { A, f, phi } of comps) {
      const z = acc.get(f) || [0, 0];
      acc.set(f, [z[0] + (A / 2) * Math.cos(rad(phi)), z[1] + (A / 2) * Math.sin(rad(phi))]);
    }
    const pos = [...acc].map(([f, [a, b]]) => ({ f, mag: Math.hypot(a, b), p: Math.atan2(b, a) })).filter((l) => l.mag > 1e-9).sort((a, b) => a.f - b.f);
    const all = [...pos.map((l) => ({ ...l, f: -l.f, p: -l.p })).reverse(), ...pos];
    return { f: all.map((l) => l.f), mag: all.map((l) => l.mag), ph: all.map((l) => cleanPhase(l.p, l.f)), power: all.reduce((s, l) => s + l.mag * l.mag, 0) };
  }
  const NOMINAL = {
    1: { n0: -5, labels: ['31,5', '63', '125', '250', '500', '1000', '2000', '4000', '8000', '16000'] },
    3: { n0: -16, labels: ['25', '31,5', '40', '50', '63', '80', '100', '125', '160', '200', '250', '315', '400', '500', '630', '800', '1000', '1250', '1600', '2000', '2500', '3150', '4000', '5000', '6300', '8000', '10000', '12500', '16000'] },
  };
  // Výkon (střední kvadrát) jednotlivých čar jednostranného spektra; čára A·cos má A²/2
  function linePower(x, fs) {
    const N = x.length, X = dft(x), f = [], P = [];
    for (let k = 0; k <= N / 2; k++) {
      const p = (X.re[k] * X.re[k] + X.im[k] * X.im[k]) / (N * N);
      f.push((k * fs) / N); P.push(k === 0 || k === N / 2 ? p : 2 * p);
    }
    return { f, P };
  }
  // Přesné středy fm = 1000·2^(i/b) a meze fm·2^(∓1/2b) na sebe navazují bez mezer i překryvů.
  function octaveBands(x, fs, b) { return bandsOf(linePower(x, fs), fs, b); }
  function octaveBandsOfTones(S, fs, b) { // totéž z přesných čar spojitého signálu
    const f = [0], P = [0];
    S.f.forEach((v, i) => { if (v > 0) { f.push(v); P.push(2 * S.mag[i] * S.mag[i]); } });
    return bandsOf({ f, P }, fs, b);
  }
  function bandsOf({ f, P }, fs, b) {
    const { n0, labels } = NOMINAL[b], out = [];
    labels.forEach((label, i) => {
      const fm = 1000 * Math.pow(2, (n0 + i) / b), lo = fm * Math.pow(2, -1 / (2 * b)), hi = fm * Math.pow(2, 1 / (2 * b));
      if (lo >= fs / 2) return;
      let p = 0, lines = 0;
      for (let k = 1; k < f.length; k++) if (f[k] >= lo && f[k] < hi) { p += P[k]; lines++; }
      out.push({ label, fm, lo, hi, P: p, lines, partial: hi > fs / 2 });
    });
    return out;
  }

  // Ot. 10: vzorkování
  // Složka f se po vzorkování jeví jako f − fs·round(f/fs); záporná hodnota = otočená fáze.
  const aliasOf = (f, fs) => { const r = f - fs * Math.round(f / fs); return Math.abs(r) < 1e-12 ? 0 : r; };

  // Ot. 11: analogové modulace přes komplexní obálku g = I + jQ
  function analogMod(p) {
    const { mod, Am, fm, phi = 0, Ac, fc, ka = 0.5, Dp = 1, kf = 10, fs = 4096, T = 1 } = p;
    const N = fs * T, z = () => new Float64Array(N), o = { fs, t: z(), m: z(), m2: z(), I: z(), Q: z(), v: z(), R: z() };
    const beta = mod === 'PM' ? Dp * Am : mod === 'FM' ? (kf * Am) / fm : null;
    for (let n = 0; n < N; n++) {
      const t = n / fs, a = TAU * fm * t + rad(phi), m = Am * Math.cos(a), mh = Am * Math.sin(a);
      const m2 = 0.6 * Am * Math.cos(TAU * 2 * fm * t);
      let I, Q = 0;
      switch (mod) {
        case 'AM': I = Ac * (1 + ka * m); break;
        case 'DSB-SC': I = Ac * m; break;
        case 'USSB': I = Ac * m; Q = Ac * mh; break;
        case 'LSSB': I = Ac * m; Q = -Ac * mh; break;
        case 'QM': I = Ac * m; Q = Ac * m2; break;
        // FM: θ = 2π·kf·∫m dt = β·sin(ωm t + φ) (ustálený stav, bez integrační konstanty)
        case 'PM': case 'FM': { const th = mod === 'PM' ? Dp * m : beta * Math.sin(a); I = Ac * Math.cos(th); Q = Ac * Math.sin(th); break; }
        default: throw new Error('neznámá modulace ' + mod);
      }
      const c = TAU * fc * t;
      o.t[n] = t; o.m[n] = m; o.m2[n] = m2; o.I[n] = I; o.Q[n] = Q;
      o.v[n] = I * Math.cos(c) - Q * Math.sin(c); o.R[n] = Math.hypot(I, Q);
    }
    o.beta = beta;
    o.index = mod === 'AM' ? ka * Am : beta;
    o.dev = beta === null ? null : beta * fm; // zdvih frekvence Δf
    o.BT = { AM: 2 * fm, 'DSB-SC': 2 * fm, USSB: fm, LSSB: fm, QM: 4 * fm, PM: 2 * (beta + 1) * fm, FM: 2 * (beta + 1) * fm }[mod];
    return o;
  }
  // Podíl výkonu v pásmu fc ± BT/2
  function powerInBand(x, fs, fc, BT) {
    const { f, P } = linePower(x, fs);
    let a = 0, b = 0;
    for (let k = 0; k < f.length; k++) { b += P[k]; if (Math.abs(f[k] - fc) <= BT / 2 + 1e-9) a += P[k]; }
    return a / b;
  }

  // Ot. 12: bloky pro zpracování signálu
  const BFS = 32768; // vzorkování simulace; záznam 1 s
  const gen = (fn) => { const x = new Float64Array(BFS); for (let n = 0; n < BFS; n++) x[n] = fn(n / BFS); return x; };
  const ripple = (x) => { const z = analytic(x); let a = Infinity, b = 0; for (let n = 0; n < z.re.length; n++) { const r = Math.hypot(z.re[n], z.im[n]); a = Math.min(a, r); b = Math.max(b, r); } return (b - a) / (b + a); };

  // Pásmový omezovač: y = V_L·sgn(x), potom pásmová propust kolem fc
  function blockLimiter({ Ac, fc, fm, dev, am, VL }) {
    const beta = dev / fm;
    const x = gen((t) => Ac * (1 + am * Math.cos(TAU * 3 * t)) * Math.cos(TAU * fc * t + beta * Math.sin(TAU * fm * t)));
    const pre = x.map((v) => VL * Math.sign(v));
    const y = bandFilter(pre, BFS, fc * 0.5, fc * 1.5);
    return { fs: BFS, x, pre, y, rippleIn: ripple(x), rippleOut: ripple(y) };
  }
  // Směšovač: násobení lokálním oscilátorem + výběr rozdílové / součtové složky
  function blockMixer({ Ac, fRF, fm, fLO, ALO, sel }) {
    const x = gen((t) => Ac * (1 + 0.5 * Math.cos(TAU * fm * t)) * Math.cos(TAU * fRF * t));
    const pre = x.map((v, n) => v * ALO * Math.cos((TAU * fLO * n) / BFS));
    const split = Math.max(fRF, fLO); // leží přesně uprostřed mezi |fRF−fLO| a fRF+fLO
    const y = sel === 'dif' ? bandFilter(pre, BFS, 0, split) : sel === 'sum' ? bandFilter(pre, BFS, split, BFS / 2) : pre;
    return { fs: BFS, x, pre, y };
  }
  // Diodový detektor obálky s ideální diodou; druhý průchod = ustálený stav
  function envelopeDetector(x, fs, RC) {
    const a = Math.exp(-1 / (RC * fs)), y = new Float64Array(x.length);
    let u = 0;
    for (let pass = 0; pass < 2; pass++) for (let n = 0; n < x.length; n++) { u = Math.max(x[n], a * u); y[n] = u; }
    return y;
  }
  function blockEnvelope({ Ac, fc, fm, m, RC }) {
    const R = gen((t) => Ac * (1 + m * Math.cos(TAU * fm * t)));
    const x = R.map((r, n) => r * Math.cos((TAU * fc * n) / BFS));
    return { fs: BFS, x, y: envelopeDetector(x, BFS, RC), ref: R.map(Math.abs), Tc: 1 / fc, Tm: 1 / fm, RCmax: m < 1 ? Math.sqrt(1 - m * m) / (m * TAU * fm) : 0 };
  }
  // FM diskriminátor: okamžitá frekvence = derivace fáze analytického signálu
  function blockFmDet({ Ac, fc, fm, Am, kf }) {
    const beta = (kf * Am) / fm;
    const ref = gen((t) => Am * Math.cos(TAU * fm * t));
    const x = gen((t) => Ac * Math.cos(TAU * fc * t + beta * Math.sin(TAU * fm * t)));
    const z = analytic(x), N = x.length, y = new Float64Array(N);
    for (let n = 0; n < N; n++) {
      const a = (n + 1) % N, b = (n + N - 1) % N; // centrální diference přes 2 vzorky
      const d = Math.atan2(z.im[a] * z.re[b] - z.re[a] * z.im[b], z.re[a] * z.re[b] + z.im[a] * z.im[b]);
      y[n] = ((d * BFS) / (2 * TAU) - fc) / kf;
    }
    return { fs: BFS, x, y, ref, dev: kf * Am };
  }
  // Multiplikativní (synchronní) detektor: 2·x·cos(ωc t + φ) a dolní propust
  function blockProduct({ Am, fc, fm, phase }) {
    const ref = gen((t) => Am * Math.cos(TAU * fm * t));
    const x = ref.map((m, n) => m * Math.cos((TAU * fc * n) / BFS));
    const pre = x.map((v, n) => 2 * v * Math.cos((TAU * fc * n) / BFS + rad(phase)));
    return { fs: BFS, x, pre, y: bandFilter(pre, BFS, 0, fc), ref };
  }

  // Ot. 13: převodové metody (rozsah převodníku ±1)
  const FSR = 1;
  function quantize(v, n) {
    const L = 2 ** n, q = (2 * FSR) / L, i = Math.max(0, Math.min(L - 1, Math.floor((v + FSR) / q)));
    return { i, y: (i + 0.5) * q - FSR, q };
  }
  // Grayův kód podle tabulky ve skriptech (+7→110 … −7→010): první bit znaménko, zbytek Gray velikosti
  function grayCode(i, n) {
    const h = 2 ** (n - 1), s = i >= h ? 1 : 0, mag = s ? i - h : h - 1 - i;
    return String(s) + (n > 1 ? (mag ^ (mag >> 1)).toString(2).padStart(n - 1, '0') : '');
  }
  // SNR kvantování sinusovky změřené přes celou periodu
  function quantSNR(Am, n) {
    let s = 0, e = 0; const K = 20011;
    for (let k = 0; k < K; k++) { const v = Am * Math.cos((TAU * k) / K), d = v - quantize(v, n).y; s += v * v; e += d * d; }
    return 10 * Math.log10(s / e);
  }
  const PNM_MAX = 7;
  function convert({ method, Am, fm, phi = 0, fp, bits = 4 }) {
    const P = 256, N = P * fp, fs = N, t = new Float64Array(N), m = new Float64Array(N), s = new Float64Array(N);
    const msg = (tt) => Am * Math.cos(TAU * fm * tt + rad(phi)), tk = [], wk = [], info = [], codes = [], err = [];
    for (let k = 0; k < fp; k++) {
      const w = Math.round(msg(k / fp) * 1e12) / 1e12, u = Math.min(1, Math.max(0, (w + FSR) / (2 * FSR))); // u ∈ ⟨0;1⟩
      tk.push(k / fp); wk.push(w);
      let from = 0, to = P, val = 0, par;
      if (method === 'PCM') { const q = quantize(w, bits); val = q.y; par = q.y; codes.push(grayCode(q.i, bits)); err.push(w - q.y); }
      else if (method === 'PAM') { to = P / 4; val = w; par = w; }
      else if (method === 'PWM') { par = 0.05 + 0.9 * u; to = Math.round(par * P); val = 1; }
      else if (method === 'PPM') { const wd = Math.round(P * 0.1); from = Math.round(u * (P - wd)); to = from + wd; val = 1; par = from / P; }
      else if (method === 'PNM') { par = Math.round(u * PNM_MAX); val = 1; }
      info.push(par);
      for (let i = 0; i < P; i++) {
        const on = method === 'PNM' ? Math.floor((i * PNM_MAX) / P) < par && ((i * PNM_MAX) / P) % 1 < 0.5 : i >= from && i < to;
        s[k * P + i] = on ? val : 0;
      }
    }
    for (let n = 0; n < N; n++) { t[n] = n / fs; m[n] = msg(t[n]); }
    return { fs, t, m, s, tk, wk, info, codes, err, q: (2 * FSR) / 2 ** bits };
  }

  // Ot. 14: digitální modulace
  const ORDERS = { OOK: [2], ASK: [2, 4, 8], PSK: [2, 4, 8, 16], FSK: [2, 4, 8, 16], QAM: [4, 16, 64], APSK: [8, 16, 32], OFDM: [4, 16, 64] };
  const RINGS = { // poloměry 16/32-APSK podle DVB-S2, 8-APSK = kruhová 4+4
    8: [[4, 1, Math.PI / 4], [4, (1 + Math.sqrt(3)) / Math.SQRT2, 0]],
    16: [[4, 1, Math.PI / 4], [12, 2.57, Math.PI / 12]],
    32: [[4, 1, Math.PI / 4], [12, 2.53, Math.PI / 12], [16, 4.3, 0]],
  };
  // Konstelace normovaná na střední energii symbolu Es = 1
  function constellation(mod, M) {
    let pts = [];
    if (mod === 'OOK') pts = [[0, 0], [1, 0]];
    else if (mod === 'ASK') for (let i = 0; i < M; i++) pts.push([2 * i - (M - 1), 0]);
    else if (mod === 'PSK') for (let i = 0; i < M; i++) pts.push([Math.cos((TAU * i) / M), Math.sin((TAU * i) / M)]);
    else if (mod === 'QAM' || mod === 'OFDM') { const L = Math.sqrt(M); for (let i = 0; i < M; i++) pts.push([2 * (i % L) - (L - 1), 2 * Math.floor(i / L) - (L - 1)]); }
    else if (mod === 'APSK') for (const [n, r, a] of RINGS[M]) for (let i = 0; i < n; i++) pts.push([r * Math.cos((TAU * i) / n + a), r * Math.sin((TAU * i) / n + a)]);
    else throw new Error('konstelace není definována pro ' + mod);
    const E = pts.reduce((a, [x, y]) => a + x * x + y * y, 0) / pts.length, g = 1 / Math.sqrt(E);
    return pts.map(([x, y]) => [x * g, y * g]);
  }
  const nearest = (C, x, y) => { let b = 0, d = Infinity; for (let i = 0; i < C.length; i++) { const e = (C[i][0] - x) ** 2 + (C[i][1] - y) ** 2; if (e < d) { d = e; b = i; } } return b; };
  const sigmaOf = (EsN0dB) => Math.sqrt(0.5 * Math.pow(10, -EsN0dB / 10)); // směrodatná odchylka šumu v každé ose

  // Odmocninový raised cosine (RRC), x = t/Ts, ∫h² dx = 1 — stejná energie jako obdélník
  function rrc(x, r) {
    if (Math.abs(x) < 1e-9) return 1 - r + (4 * r) / Math.PI;
    if (r > 0 && Math.abs(Math.abs(4 * r * x) - 1) < 1e-7)
      return (r / Math.SQRT2) * ((1 + 2 / Math.PI) * Math.sin(Math.PI / (4 * r)) + (1 - 2 / Math.PI) * Math.cos(Math.PI / (4 * r)));
    return (Math.sin(Math.PI * x * (1 - r)) + 4 * r * x * Math.cos(Math.PI * x * (1 + r))) / (Math.PI * x * (1 - (4 * r * x) ** 2));
  }
  // Raised cosine — odezva celého řetězce RRC (vysílač) * RRC (přijímač)
  function rc(x, r) {
    const sinc = Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    if (r > 0 && Math.abs(Math.abs(2 * r * x) - 1) < 1e-7) return (Math.PI / 4) * (Math.sin(Math.PI / (2 * r)) / (Math.PI / (2 * r)));
    return (sinc * Math.cos(Math.PI * r * x)) / (1 - (2 * r * x) ** 2);
  }
  const SPAN = 12; // dosah RRC/RC pulzu v symbolech na každou stranu
  function shapeSum(a, pulse, sps, span) {
    const n = a.length * sps, y = new Float64Array(n), tab = [];
    for (let i = -span * sps; i <= span * sps; i++) tab.push(pulse(i / sps));
    a.forEach((v, k) => {
      if (v === 0) return;
      const c = k * sps + sps / 2; // střed symbolu
      for (let i = -span * sps; i <= span * sps; i++) { const q = c + i; if (q >= 0 && q < n) y[q] += v * tab[i + span * sps]; }
    });
    return y;
  }

  // Vysílaný signál i přijaté symboly. D = symbolová rychlost [Bd], fc = nosná [Hz].
  function digital({ mod, M, EsN0, D, fc, shape = 'rect', r = 0.35, nSym = 512, sps = 64, nSub = 16, seed = 1 }) {
    const u = rng(seed), sym = Array.from({ length: nSym }, () => Math.floor(u() * M));
    const sg = sigmaOf(EsN0), w = gauss(2 * nSym, seed + 1), fs = sps * D, N = nSym * sps;
    let gI = new Float64Array(N), gQ = new Float64Array(N), rx = [], errors = 0, C = null;
    if (mod === 'FSK') {
      // CPFSK s odstupem tónů Δf = D = 1/Ts (tóny jsou za dobu symbolu ortogonální)
      let th = 0;
      for (let k = 0; k < nSym; k++) {
        const fi = (sym[k] - (M - 1) / 2) * D;
        for (let i = 0; i < sps; i++) { gI[k * sps + i] = Math.cos(th); gQ[k * sps + i] = Math.sin(th); th += (TAU * fi) / fs; }
      }
      // nekoherentní příjem: M korelátorů, vybere se největší modul
      const wn = gauss(2 * nSym * M, seed + 2);
      for (let k = 0; k < nSym; k++) {
        let b = 0, best = -1;
        for (let i = 0; i < M; i++) { const j = 2 * (k * M + i), e = Math.hypot((i === sym[k] ? 1 : 0) + sg * wn[j], sg * wn[j + 1]); if (e > best) { best = e; b = i; } }
        if (b !== sym[k]) errors++;
      }
    } else {
      C = constellation(mod, M);
      const a = sym.map((i) => C[i]);
      if (mod === 'OFDM') {
        // každých nSub symbolů = jeden OFDM symbol délky nSub/D; subnosné k·Δf, Δf = D/nSub
        const L = nSub * sps;
        for (let b = 0; b + nSub <= nSym; b += nSub) {
          const X = { re: new Float64Array(L), im: new Float64Array(L) };
          for (let i = 0; i < nSub; i++) { const k = (i - nSub / 2 + L) % L; X.re[k] = a[b + i][0]; X.im[k] = a[b + i][1]; }
          const g = idft(X.re, X.im), sc = L / Math.sqrt(nSub), yr = new Float64Array(nSub), yi = new Float64Array(nSub);
          for (let n = 0; n < L; n++) { gI[b * sps + n] = g.re[n] * sc; gQ[b * sps + n] = g.im[n] * sc; }
          for (let n = 0; n < nSub; n++) { // přijímač: vzorky s taktem D, šum, FFT
            yr[n] = gI[(b + n) * sps] + sg * w[2 * (b + n)]; yi[n] = gQ[(b + n) * sps] + sg * w[2 * (b + n) + 1];
          }
          const Y = dft(yr, yi);
          for (let i = 0; i < nSub; i++) { const k = (i + nSub / 2) % nSub; rx.push([Y.re[k] / Math.sqrt(nSub), Y.im[k] / Math.sqrt(nSub)]); }
        }
      } else {
        if (shape === 'rect') a.forEach(([x, y], k) => { gI.fill(x, k * sps, (k + 1) * sps); gQ.fill(y, k * sps, (k + 1) * sps); });
        else { gI = shapeSum(a.map((p) => p[0]), (x) => rrc(x, r), sps, SPAN); gQ = shapeSum(a.map((p) => p[1]), (x) => rrc(x, r), sps, SPAN); }
        rx = a.map(([x, y], k) => [x + sg * w[2 * k], y + sg * w[2 * k + 1]]);
      }
      rx.forEach(([x, y], k) => { if (nearest(C, x, y) !== sym[k]) errors++; });
    }
    const v = new Float64Array(N);
    for (let n = 0; n < N; n++) { const c = (TAU * fc * n) / fs; v[n] = gI[n] * Math.cos(c) - gQ[n] * Math.sin(c); }
    return { fs, sym, C, rx, errors, gI, gQ, v, sigma: sg };
  }
  // Signál složky I na výstupu přizpůsobeného filtru (pro eye diagram)
  function eyeSignal({ mod, M, EsN0, shape = 'rect', r = 0.35, nSym = 160, sps = 32, seed = 1 }) {
    const u = rng(seed), C = constellation(mod, M), a = Array.from({ length: nSym }, () => C[Math.floor(u() * M)][0]);
    const rect = shape === 'rect', span = rect ? 1 : SPAN;
    const y = shapeSum(a, rect ? (x) => Math.max(0, 1 - Math.abs(x)) : (x) => rc(x, r), sps, span);
    const h = []; // přijímací filtr pro šum
    for (let i = -span * sps; i <= span * sps; i++) h.push(rect ? (i >= -sps / 2 && i < sps / 2 ? 1 : 0) : rrc(i / sps, r));
    const n0 = gauss(y.length + h.length, seed + 3), s = sigmaOf(EsN0) / Math.sqrt(sps);
    for (let n = 0; n < y.length; n++) { let e = 0; for (let i = 0; i < h.length; i++) e += h[i] * n0[n + i]; y[n] += s * e; }
    return { y, a, sps, skip: span };
  }
  // Průměrované výkonové spektrum (Welch, Hann, 50 %), normované na maximum 0 dB
  function psd(x, fs, seg = 4096) {
    const { P } = welch(x, makeWindow(seg, 'hann', true).w, 0.5), f = [], L = [];
    let mx = 0; for (const p of P) mx = Math.max(mx, p);
    for (let i = 0; i < seg; i++) { const k = i - seg / 2; f.push((k * fs) / seg); L.push(dBp(P[(k + seg) % seg] / mx, -80)); }
    return { f, L };
  }
  // Obsazená šířka pásma a spektrální účinnost
  function bandwidth({ mod, M, D, shape, r, nSub }) {
    const B = mod === 'FSK' ? (M + 1) * D : mod === 'OFDM' ? ((nSub + 1) * D) / nSub : shape === 'rect' ? 2 * D : (1 + r) * D;
    return { B, eta: (Math.log2(M) * D) / B };
  }

  return {
    TAU, rad, dft, idft, spectrum, dB, dBp, bandFilter, analytic, rng, gauss,
    makeWindow, windowSpectrum, windowMetrics, welch, linePower, toneLines, octaveBands, octaveBandsOfTones, aliasOf,
    analogMod, powerInBand, blockLimiter, blockMixer, blockEnvelope, blockFmDet, blockProduct, envelopeDetector,
    quantize, grayCode, quantSNR, convert, PNM_MAX, ORDERS, constellation, nearest, sigmaOf, rrc, rc, digital, eyeSignal, psd, bandwidth,
  };
});
