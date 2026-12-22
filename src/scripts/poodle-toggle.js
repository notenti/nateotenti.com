// A light/dark toggle: the sun sets and comes back as a moon while a standard poodle goes to sleep.
// Drawn in one ink on one paper, so it follows whatever theme it flips.
//
//   const poodle = createPoodleToggle(button, { night: false });
//   poodle.set(true);          // sun down, dog asleep
//   poodle.set(true, false);   // same, without the animation
//
// The dog is a small jointed puppet. A pose is a flat set of numbers (joint positions and angles), so
// any two poses can be mixed. Units: ground is y = 0, up is negative, the dog is about 610 tall at the
// withers. It is drawn facing right and flipped, so it looks into the page from the bottom right corner.

const NS = 'http://www.w3.org/2000/svg';
const WIDTH = 1500; // viewBox width in puppet units
const mix = (a, b, k) => a + (b - a) * k;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x, a = 0, b = 1) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const settle = (x) => 1 + 2.6 * (x - 1) ** 3 + 1.6 * (x - 1) ** 2; // overshoots a little
const wave = (t) => Math.sin(2 * Math.PI * t);
const rad = (d) => (d * Math.PI) / 180;
const n1 = (n) => n.toFixed(1);

// ---- Poses. h = hip, s = shoulder, nk = neck angle, hd = head pitch, n/f = near/far, f/h = fore/hind, hind/fore = how far that leg is folded up.
const SIT = { hx: -215, hy: -128, sx: 70, sy: -436, arch: 22, nk: 82, nl: 245, hd: 0, jaw: 0, ear: 0, tail: 40, curl: 3, blink: 0,
  nfx: 92, nfa: 4, ffx: 128, ffa: 4, nhx: -15, nha: 84, fhx: 25, fha: 84, hind: 1, fore: 1 };
const LIE = { ...SIT, hx: -235, hy: -118, sx: 185, sy: -124, arch: -4, nk: -17, nl: 225, hd: 3, ear: -4, tail: 4, curl: 2, blink: 1,
  nfx: 440, nfa: -80, ffx: 475, ffa: -80, nhx: 20, fhx: 28, hind: 0.52, fore: 0.55 };
const LIE_UP = { ...LIE, sy: -150, nk: 62, nl: 235, hd: 4, tail: 12, blink: 0 };
const BOW = { ...SIT, hx: -240, hy: -505, sx: 190, sy: -150, arch: -20, nk: 58, nl: 255, hd: -16, jaw: 30, ear: -12, tail: 78, curl: -10, blink: 1,
  nfx: 460, nfa: -80, ffx: 495, ffa: -80, nhx: -255, nha: 12, fhx: -215, fha: 12, hind: 1, fore: 0.6 };
const mixPose = (a, b, k) => { const o = {}; for (const i in a) o[i] = mix(a[i], b[i], k); return o; };
// steps: [start, pose, duration, easing]; each one takes over from whatever came before it
const play = (from, steps, t) => steps.reduce((p, [at, to, dur, e = ease]) => (t > at ? mixPose(p, to, e(clamp((t - at) / dur))) : p), from);

const TO_SLEEP = [
  [0, { ...SIT, nk: 58, hd: 20, ear: 8, tail: 30 }, 0.7], // watches the sun go down
  [0.75, { ...SIT, nk: 94, hd: -34, jaw: 34, ear: -14, blink: 1, sy: -448 }, 0.32], // yawns
  [1.3, { ...LIE_UP, blink: 0.4 }, 0.55],
  [1.95, LIE, 0.6],
];
const TO_WAKE = [
  [0, { ...LIE, ear: 14, blink: 0 }, 0.16],
  [0.16, { ...LIE, ear: -8, blink: 0 }, 0.16],
  [0.34, LIE_UP, 0.4],
  [0.8, BOW, 0.45], // the good long stretch
  [1.65, SIT, 0.5, settle],
];
const LENGTH = 2.6;

// ---- Drawing
function capsule(a, ra, b, rb) {
  let dx = b[0] - a[0], dy = b[1] - a[1];
  const d = Math.hypot(dx, dy) || 0.01, c = clamp((ra - rb) / d, -0.99, 0.99), s = Math.sqrt(1 - c * c);
  dx /= d; dy /= d;
  const l = [dx * c - dy * s, dy * c + dx * s], r = [dx * c + dy * s, dy * c - dx * s];
  const p = (q, k, v) => `${n1(q[0] + v[0] * k)} ${n1(q[1] + v[1] * k)}`;
  return `M${p(a, ra, l)}A${ra} ${ra} 0 ${c > 0 ? 1 : 0} 1 ${p(a, ra, r)}L${p(b, rb, r)}A${rb} ${rb} 0 ${c > 0 ? 0 : 1} 1 ${p(b, rb, l)}Z`;
}
function smooth(pts) {
  const n = pts.length;
  return pts.reduce((o, b, i) => {
    const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
    return `${o}C${n1(b[0] + (c[0] - a[0]) / 6)} ${n1(b[1] + (c[1] - a[1]) / 6)} ${n1(c[0] - (d[0] - b[0]) / 6)} ${n1(c[1] - (d[1] - b[1]) / 6)} ${n1(c[0])} ${n1(c[1])}`;
  }, `M${n1(pts[0][0])} ${n1(pts[0][1])}`) + 'Z';
}
// Two-bone reach from a towards b. side: 1 bends the joint forward, -1 back.
function reach(a, b, l1, l2, side) {
  let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 0.01;
  const max = (l1 + l2) * 0.995;
  if (d > max) { b = [a[0] + (dx / d) * max, a[1] + (dy / d) * max]; d = max; }
  d = Math.max(d, Math.abs(l1 - l2) + 2);
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]) - side * Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [[a[0] + l1 * Math.cos(t), a[1] + l1 * Math.sin(t)], b];
}
function foreleg(S, x, a, fold) {
  const w = [x + 95 * Math.sin(rad(a)), -22 - 95 * Math.cos(rad(a))], [e, W] = reach(S, w, 190 * fold, 180 * fold, -1);
  const f = [x + W[0] - w[0], -22 + W[1] - w[1]], t = rad(a * 0.9 * (1 - ease(Math.abs(a), 30, 70)));
  return capsule(S, 78, e, 48) + capsule(e, 48, W, 31) + capsule(W, 31, f, 24) + capsule(f, 24, [f[0] + 30 * Math.cos(t), f[1] + 30 * Math.sin(t) + 3], 19);
}
function hindleg(H, x, a, fold) {
  const h = [x - 125 * Math.sin(rad(a)), -22 - 125 * Math.cos(rad(a))], [k, K] = reach([H[0] + 8, H[1] + 8], h, 205 * fold, 215 * fold, 1);
  const f = [x + K[0] - h[0], -22 + K[1] - h[1]];
  return capsule(H, 100, k, 56) + capsule(k, 56, K, 29) + capsule(K, 29, f, 24) + capsule(f, 24, [f[0] + 34, f[1] + 3], 19);
}

const FLIP = 'matrix(-1 0 0 1 180 -110)';
const HEAD = `<path data-p="jaw" d="M20 40L188 46C196 58 178 66 150 68L98 80C70 94 30 98 4 80Z"/><path d="M-62 -32C-46 -76 14 -90 52 -64C68 -52 74 -34 86 -18L186 12C208 18 212 38 200 48L100 56C60 92 -30 92 -56 40Z"/><path transform="${FLIP}" d="M100 84A24 24 0 0 1 108 42A26 26 0 0 1 144 14A26 26 0 0 1 190 4A26 26 0 0 1 232 24A27 27 0 0 1 258 64L240 130L120 120Z"/>`;
const NOSE = 'M-10 120C-34 124 -40 146 -26 152C-6 156 10 140 8 126C6 116 0 118 -10 120Z';
const EAR = 'M172 82A25 25 0 0 1 214 66A24 24 0 0 1 250 88A26 26 0 0 1 268 130A26 26 0 0 1 278 176A26 26 0 0 1 268 222A26 26 0 0 1 230 248A25 25 0 0 1 192 226A28 28 0 0 1 172 180A29 29 0 0 1 162 130A27 27 0 0 1 172 82Z';

let clips = 0;
function markup(w) {
  const ink = 'currentColor', paper = 'var(--poodle-paper, Canvas)', id = `poodle-sky-${++clips}`;
  const far = '<path data-p="ff"/><path data-p="fh"/>';
  const near = `<path data-p="tail"/><path data-p="body"/><path data-p="neck"/><path data-p="nh"/><path data-p="nf"/><g data-p="head">${HEAD}</g>`;
  // Each layer is drawn twice, a fat ink copy under a paper one, which leaves one clean outline around the lot.
  const outlined = (s) => `<g fill="${ink}" stroke="${ink}" stroke-width="${w * 2}" stroke-linejoin="round">${s}</g><g fill="${paper}">${s}</g>`;
  return `<clipPath id="${id}"><rect x="-900" y="-1300" width="2200" height="1300"/></clipPath>
<g stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none">
<path data-p="stars" d="M-330 -900v.1M-90 -1010v.1M170 -800v.1" stroke-width="${w * 1.5}"/>
<g clip-path="url(#${id})"><g data-p="orb"><path data-p="rays"/><path data-p="disc"/></g></g>
<path d="M-640 ${w / 2}H830"/><path data-p="zed" d="M0 0H70L0 80H70"/><path data-p="zed" d="M0 0H70L0 80H70"/></g>
${outlined(far)}${outlined(near)}
<g data-p="head" fill="${ink}"><path transform="${FLIP}" d="${NOSE}"/><ellipse data-p="eye" cx="58" cy="-12" rx="${Math.max(11, w * 0.72)}"/><g transform="${FLIP}"><path data-p="ear" d="${EAR}"/></g></g>`;
}

function drawDog(set, p, w) {
  const H = [p.hx, p.hy], S = [p.sx, p.sy], L = Math.hypot(S[0] - H[0], S[1] - H[1]);
  const u = [(S[0] - H[0]) / L, (S[1] - H[1]) / L], n = [u[1], -u[0]];
  const at = (o, a, b) => [o[0] + u[0] * a + n[0] * b, o[1] + u[1] * a + n[1] * b];
  const spine = (t, b, k = 1) => at(H, L * t, b + p.arch * k);
  const N = at(S, 5, 62), K = [N[0] + p.nl * Math.cos(rad(p.nk)), N[1] - p.nl * Math.sin(rad(p.nk))];
  const m = (k) => [mix(N[0], K[0], k), mix(N[1], K[1], k)];
  set('body', 'd', smooth([at(H, -98, 10), at(H, -62, 84), spine(0.12, 108, 0.3), spine(0.42, 104), spine(0.75, 132, 0.8), at(S, -6, 158), at(S, 70, 104),
    at(S, 98, 20), at(S, 66, -66), at(S, -50, -122), spine(0.62, -112, 0.8), spine(0.34, -52), at(H, 20, -84), at(H, -66, -66)]));
  set('neck', 'd', capsule(N, 98, m(0.55), 64) + capsule(m(0.5), 66, K, 56) + capsule(at(S, -60, 92), 62, m(0.45), 56));
  let a = Math.atan2(u[1], u[0]) + Math.PI + rad(p.tail), q = at(H, -52, 52), r = 34, tail = '';
  for (let i = 0; i < 5; i++) {
    const b = [q[0] + 62 * Math.cos(a), q[1] + 62 * Math.sin(a)];
    tail += capsule(q, r, b, r - 3.2); q = b; r -= 3.2; a += rad(p.curl);
  }
  set('tail', 'd', tail);
  set('nf', 'd', foreleg(S, p.nfx, p.nfa, p.fore)); set('ff', 'd', foreleg([S[0] + 14, S[1] + 6], p.ffx, p.ffa, p.fore));
  set('nh', 'd', hindleg(H, p.nhx, p.nha, p.hind)); set('fh', 'd', hindleg([H[0] - 2, H[1] + 6], p.fhx, p.fha, p.hind));
  set('head', 'transform', `translate(${n1(K[0])} ${n1(K[1])}) rotate(${n1(p.hd)})`);
  set('jaw', 'transform', `rotate(${n1(p.jaw)} 40 40)`);
  set('ear', 'transform', `rotate(${n1(p.ear + clamp(p.hd, -40, 60) * 0.75)} 214 74)`);
  set('eye', 'ry', n1(Math.max(12, w * 0.75) * (1 - p.blink * 0.82)));
}

// k: 0 is the sun, 1 the moon. low: 0 is up in the sky, 1 below the horizon.
function drawSky(set, k, low, spin, stars) {
  set('orb', 'transform', `translate(${n1(610 + 190 * low)} ${n1(-890 + 1150 * low)})`);
  const R = mix(100, 165, k);
  let rays = '';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + spin, x = Math.cos(a), y = Math.sin(a);
    rays += `M${n1(x * 165)} ${n1(y * 165)}L${n1(x * 212)} ${n1(y * 212)}`;
  }
  set('rays', 'd', rays); set('rays', 'opacity', k > 0.5 ? 0 : 1);
  if (k < 0.5) return set('disc', 'd', `M${-R} 0A${R} ${R} 0 1 1 ${R} 0A${R} ${R} 0 1 1 ${-R} 0Z`), set('stars', 'opacity', stars);
  // Crescent: a circle with a smaller one bitten out of it
  const r = R * 0.8, d = R * 0.6, x = (d * d + R * R - r * r) / (2 * d), h = Math.sqrt(R * R - x * x), c = Math.cos(-0.75), s = Math.sin(-0.75);
  const p = (y) => `${n1(x * c - y * s)} ${n1(x * s + y * c)}`;
  set('disc', 'd', `M${p(h)}A${R} ${R} 0 1 1 ${p(-h)}A${n1(r)} ${n1(r)} 0 1 0 ${p(h)}Z`);
  set('stars', 'opacity', stars);
}

export function createPoodleToggle(host, { night = false, stroke = 1.35 } = {}) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `-850 -1120 ${WIDTH} 1160`);
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'display:block;width:100%;height:auto;overflow:visible';
  host.appendChild(svg);
  // Keep the line the same weight at any size
  const w = (stroke * WIDTH) / (svg.getBoundingClientRect().width || 72);
  svg.innerHTML = `<g transform="scale(-1 1)">${markup(w)}</g>`;
  const parts = {};
  svg.querySelectorAll('[data-p]').forEach((e) => (parts[e.dataset.p] ??= []).push(e));
  const set = (k, attr, v) => parts[k].forEach((e) => e.setAttribute(attr, v));

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let t = LENGTH, rest = 99, hover = 0, over = false, from = null, pose = night ? LIE : SIT, clock = 0, last = 0, frame = 0;
  let skyFrom = { k: +night, low: 0 }, sky = skyFrom, spin = 0;

  function render(dt) {
    t += dt; clock += dt; rest = t < LENGTH || over ? 0 : rest + dt;
    hover += ((over ? 1 : 0) - hover) * Math.min(1, dt * 9);
    const moving = t < LENGTH;
    // Settled: a few breaths or wags, then stillness, so nothing keeps moving in the corner while you read
    const live = calm.matches ? 0 : (1 - ease(rest, 9, 11)) * ease(t, LENGTH - 0.5, LENGTH);
    let p = moving ? play(from, night ? TO_SLEEP : TO_WAKE, t) : night ? LIE : SIT;
    if (night) {
      const breath = wave(clock * 0.3) * live;
      p = { ...p, sy: p.sy - 9 * breath, hy: p.hy - 4 * breath, arch: p.arch + 5 * breath };
      p = mixPose(p, { ...LIE, nk: 2, hd: -2, ear: 10, blink: 0, tail: 8 + 8 * wave(clock * 1.6) }, hover * +!moving); // peeks at you
    } else {
      const wag = wave(clock * 2.2) * live * (0.45 + hover * 0.75), b = clock % 3.4;
      p = { ...p, tail: p.tail + 16 * wag, curl: p.curl + 9 * wave(clock * 2.2 - 0.2) * live * (0.45 + hover * 0.75), ear: p.ear - 8 * hover,
        jaw: p.jaw + 9 * hover * +!moving, hd: p.hd - 6 * hover * +!moving, blink: Math.max(p.blink, b > 3.2 && live > 0.5 ? 1 : 0) };
    }
    pose = p;
    drawDog(set, p, w);

    // One sets, the other rises. They trade places below the horizon.
    const down = 0.7, up = 0.95;
    if (moving && t < down) sky = { k: skyFrom.k, low: mix(skyFrom.low, 1, clamp(t / down) ** 2) };
    else sky = { k: +night, low: moving ? 1 - ease(clamp((t - down) / up)) : 0 };
    spin += dt * (moving ? 1.1 : hover * 0.6) * +!night;
    drawSky(set, sky.k, sky.low, spin, n1(night ? ease(t, 1.3, 2) : 1 - ease(t, 0, 0.5)));
    parts.zed.forEach((z, i) => {
      const a = (clock * 0.32 + i * 0.5) % 1, on = night && !moving ? live * (1 - hover) : 0;
      z.setAttribute('transform', `translate(${n1(470 - 130 * a + 26 * Math.sin(a * 9))} ${n1(-300 - 330 * a)}) scale(${n1(-(0.7 + a * 0.6))} ${n1(0.7 + a * 0.6)})`);
      z.setAttribute('opacity', n1(Math.sin(Math.PI * a) * on));
    });
    return moving || over || hover > 0.01 || rest < 11;
  }
  function tick(now) {
    const more = render(Math.min(0.05, (now - last) / 1000));
    last = now; frame = more ? requestAnimationFrame(tick) : 0;
  }
  function wake() { if (!frame && !calm.matches) { last = performance.now(); frame = requestAnimationFrame(tick); } }
  const enter = () => { over = true; wake(); }, leave = () => { over = false; };
  host.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') enter(); });
  host.addEventListener('pointerleave', leave);

  render(0);
  return {
    set(next, animate = true) {
      if (next === night) return;
      night = next; from = pose; skyFrom = sky; hover = 0; over = false;
      t = animate && !calm.matches ? 0 : LENGTH; rest = t ? 99 : 0;
      if (t) render(0); else wake();
    },
    /** Move by hand, for tests and scrubbing. */
    step(dt) { cancelAnimationFrame(frame); frame = 1; render(dt); },
  };
}
