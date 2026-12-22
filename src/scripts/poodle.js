// The poodle: a small jointed puppet drawn in one ink on the page's paper, shared by every place it turns up.
//
// A pose is a flat set of numbers (joint positions and angles), so any two poses can be mixed. Units: ground
// is y = 0, up is negative, the dog is about 610 tall at the withers and faces right.

export const NS = 'http://www.w3.org/2000/svg';
export const mix = (a, b, k) => a + (b - a) * k;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (x, a = 0, b = 1) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const settle = (x) => 1 + 2.6 * (x - 1) ** 3 + 1.6 * (x - 1) ** 2; // overshoots a little
export const wave = (t) => Math.sin(2 * Math.PI * t);
export const rad = (d) => (d * Math.PI) / 180;
export const n1 = (n) => n.toFixed(1);

// ---- Poses. h = hip, s = shoulder, nk = neck angle, hd = head pitch, n/f = near/far, f/h = fore/hind,
// hind/fore = how far that leg is folded up, turn = 1 looks at you, tilt = head tilt while it does.
const BASE = { arch: 0, nk: 74, nl: 255, hd: 4, jaw: 0, ear: 0, tail: 118, curl: -10, blink: 0, turn: 0, tilt: 0, hind: 1, fore: 1,
  hx: -240, hy: -535, sx: 225, sy: -482, nfx: 235, nfy: 0, nfa: 4, ffx: 270, ffy: 0, ffa: 4, nhx: -255, nhy: 0, nha: 12, fhx: -215, fhy: 0, fha: 12 };
export const SIT = { ...BASE, hx: -215, hy: -128, sx: 70, sy: -436, arch: 22, nk: 82, nl: 245, hd: 0, tail: 40, curl: 3,
  nfx: 92, ffx: 128, nhx: -15, nha: 84, fhx: 25, fha: 84 };
export const CROUCH = { ...BASE, hx: -280, hy: -350, sx: 170, sy: -300, arch: 14, nk: 60, hd: -30, nfa: -6, ffx: 285, ffa: -6,
  nhx: -250, nha: 34, fhx: -200, fha: 34, tail: 72, curl: -8, ear: -6 };
export const LEAP = { ...BASE, hx: -150, hy: -520, sx: 130, sy: -900, arch: -14, nk: 72, hd: -30, jaw: 22, ear: -26, tail: 14, curl: 6,
  nfx: 340, nfy: -930, nfa: 60, ffx: 385, ffy: -985, ffa: 56, nhx: -330, nhy: -150, nha: 50, fhx: -285, fhy: -110, fha: 46 };
export const LAND = { ...BASE, hx: -230, hy: -500, sx: 205, sy: -330, arch: 34, nk: 56, hd: 10, nfx: 300, nfa: 14, ffx: 350, ffa: 10,
  nhx: -120, nhy: -40, nha: 40, fhx: -70, fhy: -20, fha: 40, tail: 86, curl: -16, ear: 26 };

export const mixPose = (a, b, k) => { const o = {}; for (const i in a) o[i] = mix(a[i], b[i], k); return o; };

// One leg through a stride: on the ground for `duty` of it, then lifted forward
function step(ph, front, back, lift, duty, fold, flat = 4) {
  ph = ((ph % 1) + 1) % 1;
  if (ph < duty) { const k = ph / duty; return [mix(front, back, k), 0, mix(-12, 22, k) + flat]; }
  const s = (ph - duty) / (1 - duty), e = ease(s);
  return [mix(back, front, e), -lift * Math.sin(Math.PI * s ** 0.85), mix(22, -12, e) + flat + fold * Math.sin(Math.PI * s ** 0.8)];
}
const legs = (p, nf, ff, nh, fh) => ({ ...p, nfx: nf[0], nfy: nf[1], nfa: nf[2], ffx: ff[0], ffy: ff[1], ffa: ff[2],
  nhx: nh[0], nhy: nh[1], nha: nh[2], fhx: fh[0], fhy: fh[1], fha: fh[2] });

// Gaits take a phase that comes from the distance covered, so the feet never slide. stride = units per cycle.
export function trot(ph, over) {
  const p = { ...BASE, hy: -534 - 9 * wave(ph * 2 + 0.05), sy: -478 - 11 * wave(ph * 2), nk: 76 + 3 * wave(ph * 2 + 0.1), hd: 2 + 3 * wave(ph * 2 + 0.2),
    tail: 112 + 9 * wave(ph), curl: -12 - 7 * wave(ph - 0.15), ...over };
  return legs(p, step(ph, 350, 110, 85, 0.52, 62), step(ph + 0.5, 370, 130, 85, 0.52, 62), step(ph + 0.53, -120, -380, 60, 0.52, 22, 14), step(ph + 0.03, -100, -360, 60, 0.52, 22, 14));
}
export const sniff = (ph) => trot(ph, { sy: -440 - 7 * wave(ph * 2), hy: -532 - 7 * wave(ph * 2 + 0.05), nk: -52 + 3 * wave(ph * 3), nl: 300,
  hd: 34 + 5 * wave(ph * 3 + 0.1), tail: 92 + 10 * wave(ph) });
export function gallop(ph) {
  const w = wave(ph + 0.22);
  const p = { ...BASE, hx: -235 + 16 * w, sx: 235 - 14 * w, hy: -496 - 36 * wave(ph + 0.62), sy: -466 - 36 * wave(ph + 0.12), arch: 46 * w - 4,
    nk: 46 + 7 * wave(ph + 0.1), hd: 12 - 6 * wave(ph + 0.1), jaw: 9 + 5 * w, tail: 38 + 16 * wave(ph + 0.4), curl: -7 - 8 * wave(ph + 0.2) };
  return legs(p, step(ph + 0.42, 470, 120, 120, 0.26, 70), step(ph + 0.31, 480, 130, 120, 0.26, 70), step(ph, 10, -440, 95, 0.28, 28, 10), step(ph - 0.1, 20, -430, 95, 0.28, 28, 10));
}
trot.stride = sniff.stride = 460;
gallop.stride = 1350;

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
function foreleg(S, x, y, a, fold) {
  const w = [x + 95 * Math.sin(rad(a)), y - 22 - 95 * Math.cos(rad(a))], [e, W] = reach(S, w, 190 * fold, 180 * fold, -1);
  // The paw lies flat on the ground and hangs from the wrist in the air
  const f = [x + W[0] - w[0], y - 22 + W[1] - w[1]], flat = a * 0.9 * (1 - ease(Math.abs(a), 30, 70));
  const t = rad(mix(flat, clamp(a * 0.9, -20, 85), clamp(-y / 60)));
  return capsule(S, 78, e, 48) + capsule(e, 48, W, 31) + capsule(W, 31, f, 24) + capsule(f, 24, [f[0] + 30 * Math.cos(t), f[1] + 30 * Math.sin(t) + 3], 19);
}
function hindleg(H, x, y, a, fold) {
  const h = [x - 125 * Math.sin(rad(a)), y - 22 - 125 * Math.cos(rad(a))], [k, K] = reach([H[0] + 8, H[1] + 8], h, 205 * fold, 215 * fold, 1);
  const f = [x + K[0] - h[0], y - 22 + K[1] - h[1]], t = rad(clamp(8 - a * 0.6, -40, 20) * clamp(-y / 60));
  return capsule(H, 100, k, 56) + capsule(k, 56, K, 29) + capsule(K, 29, f, 24) + capsule(f, 24, [f[0] + 34 * Math.cos(t), f[1] + 34 * Math.sin(t) + 3], 19);
}

const FLIP = 'matrix(-1 0 0 1 180 -110)';
const HEAD = `<path data-p="jaw" d="M20 40L188 46C196 58 178 66 150 68L98 80C70 94 30 98 4 80Z"/><path d="M-62 -32C-46 -76 14 -90 52 -64C68 -52 74 -34 86 -18L186 12C208 18 212 38 200 48L100 56C60 92 -30 92 -56 40Z"/><path transform="${FLIP}" d="M100 84A24 24 0 0 1 108 42A26 26 0 0 1 144 14A26 26 0 0 1 190 4A26 26 0 0 1 232 24A27 27 0 0 1 258 64L240 130L120 120Z"/>`;
const NOSE = 'M-10 120C-34 124 -40 146 -26 152C-6 156 10 140 8 126C6 116 0 118 -10 120Z';
const EAR = 'M172 82A25 25 0 0 1 214 66A24 24 0 0 1 250 88A26 26 0 0 1 268 130A26 26 0 0 1 278 176A26 26 0 0 1 268 222A26 26 0 0 1 230 248A25 25 0 0 1 192 226A28 28 0 0 1 172 180A29 29 0 0 1 162 130A27 27 0 0 1 172 82Z';

// Front view, for looking straight at you
const FACE = 'M-56 -46A24 24 0 0 1 -34 -82A28 28 0 0 1 12 -94A26 26 0 0 1 48 -72A22 22 0 0 1 56 -42C56 -10 38 10 32 34C28 74 20 92 0 92C-20 92 -28 74 -32 34C-38 10 -56 -10 -56 -46Z';
const FACE_NOSE = 'M-20 50C-18 38 18 38 20 50C20 66 8 72 0 72C-8 72 -20 66 -20 50Z';
const FACE_EAR = 'M-46 -60C-80 -70 -98 -40 -100 -4C-106 32 -100 70 -74 70C-48 70 -42 32 -40 0Z';

/** The dog's SVG. w = line weight in puppet units, held = markup carried in its mouth. */
export function dogMarkup(w, { face = false, held = '' } = {}) {
  const ink = 'currentColor', paper = 'rgb(var(--paper))';
  const far = '<path data-p="ff"/><path data-p="fh"/>';
  const near = `<path data-p="tail"/><path data-p="body"/><path data-p="neck"/><path data-p="nh"/><path data-p="nf"/><g data-p="head">${HEAD}</g>`;
  // Each layer is drawn twice, a fat ink copy under a paper one, which leaves one clean outline around the lot.
  const outlined = (s) => `<g fill="${ink}" stroke="${ink}" stroke-width="${w * 2}" stroke-linejoin="round">${s}</g><g fill="${paper}">${s}</g>`;
  const front = `<g data-p="face">${outlined(`<path d="${FACE}"/>`)}<g fill="${ink}"><path d="${FACE_NOSE}"/><ellipse data-p="eyes" cx="-24" cy="-14" rx="10"/><ellipse data-p="eyes" cx="24" cy="-14" rx="10"/><path data-p="earL" d="${FACE_EAR}"/><path data-p="earR" d="${FACE_EAR}"/></g></g>`;
  return `${outlined(far)}${outlined(near)}
<g data-p="head">${held && `<g fill="${paper}" stroke="${ink}" stroke-width="${w}" stroke-linejoin="round">${held}</g>`}<g fill="${ink}"><path transform="${FLIP}" d="${NOSE}"/><ellipse data-p="eye" cx="58" cy="-12" rx="${Math.max(11, w * 0.72)}"/><g transform="${FLIP}"><path data-p="ear" d="${EAR}"/></g></g></g>${face ? front : ''}`;
}

/** Gathers the moving parts of whatever markup is in `svg`. */
export function findParts(svg) {
  const parts = {};
  svg.querySelectorAll('[data-p]').forEach((e) => (parts[e.dataset.p] ??= []).push(e));
  return parts;
}

export function drawDog(parts, p, w) {
  const set = (k, attr, v) => parts[k].forEach((e) => e.setAttribute(attr, v));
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
  set('nf', 'd', foreleg(S, p.nfx, p.nfy, p.nfa, p.fore)); set('ff', 'd', foreleg([S[0] + 14, S[1] + 6], p.ffx, p.ffy, p.ffa, p.fore));
  set('nh', 'd', hindleg(H, p.nhx, p.nhy, p.nha, p.hind)); set('fh', 'd', hindleg([H[0] - 2, H[1] + 6], p.fhx, p.fhy, p.fha, p.hind));
  // Turning to face you: the profile narrows, then the front view widens in its place
  const front = p.turn > 0.5, squash = front ? mix(0.35, 1, p.turn * 2 - 1) : mix(1, 0.35, p.turn * 2);
  set('head', 'transform', `translate(${n1(K[0])} ${n1(K[1])}) rotate(${n1(p.hd)}) scale(${squash.toFixed(2)} 1)`);
  set('head', 'visibility', front ? 'hidden' : 'inherit');
  if (parts.face) {
    set('face', 'transform', `translate(${n1(K[0] + 30)} ${n1(K[1] - 6)}) scale(${(1.3 * squash).toFixed(2)} 1.3) rotate(${n1(p.tilt)} 0 60)`);
    set('face', 'visibility', front ? 'inherit' : 'hidden');
    set('earL', 'transform', `rotate(${n1(p.ear - p.tilt * 0.5)} -48 -48)`);
    set('earR', 'transform', `scale(-1 1) rotate(${n1(p.ear + p.tilt * 0.5)} -48 -48)`);
    set('eyes', 'ry', n1(11 * (1 - p.blink * 0.85)));
  }
  set('jaw', 'transform', `rotate(${n1(p.jaw)} 40 40)`);
  set('ear', 'transform', `rotate(${n1(p.ear + clamp(p.hd, -40, 60) * 0.75)} 214 74)`);
  set('eye', 'ry', n1(Math.max(12, w * 0.75) * (1 - p.blink * 0.82)));
}

// ---- A dog that can be told what to do. Each instruction returns a promise; a new act cancels the one before.
const BOX = { x: -800, y: -1100, w: 1600, h: 1140 };
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function createPoodle(host, { height = 100, stroke = 1.35, held, dir = 1 } = {}) {
  const scale = height / 800; // sitting, ears to ground
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = `position:absolute;left:${BOX.x * scale}px;bottom:${-(BOX.h + BOX.y) * scale}px;width:${BOX.w * scale}px;height:${BOX.h * scale}px;overflow:visible;pointer-events:none`;
  svg.innerHTML = dogMarkup(stroke / scale, { face: true, held });
  host.appendChild(svg);
  const parts = findParts(svg);

  let x = 0, y = 0, facing = dir, look = () => SIT, pose = SIT, from = SIT, since = 1, fade = 0.001;
  let clock = 0, travelled = 0, move = null, last = 0, frame = 0, act = 0;
  function draw() {
    svg.style.transform = `translate(${n1(x)}px, ${n1(y)}px) scaleX(${facing.toFixed(2)})`;
    drawDog(parts, pose, stroke / scale);
  }
  function advance(dt) {
    clock += dt; since += dt;
    if (move) {
      const k = clamp((move.t += dt) / move.dur), e = move.ease(k), nx = mix(move.x0, move.x, e);
      travelled += Math.abs(nx - x); x = nx; y = mix(move.y0, move.y, e);
      if (k === 1) { const { done } = move; move = null; done(); }
    }
    facing += clamp(dir - facing, -dt * 9, dt * 9);
    pose = mixPose(from, look(clock, travelled / scale), ease(clamp(since / fade)));
    draw();
  }
  function tick(now) {
    advance(Math.min(0.05, (now - last) / 1000));
    last = now;
    if (frame) frame = requestAnimationFrame(tick);
  }
  const start = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  const dog = {
    height,
    get x() { return x; },
    /** Begin a new act: whatever the last one was waiting for never comes. */
    begin() { const id = ++act; move = null; start(); return (p) => new Promise((ok) => p.then(() => id === act && ok())); },
    /** Put it somewhere at once. */
    place(nx, ny = 0, d = dir) { x = nx; y = ny; dir = facing = d; },
    /** Ease into a pose, or a function of time that gives one. */
    show(next, over = 0.3) { from = pose; since = 0; fade = Math.max(over, 0.001); look = typeof next === 'function' ? next : () => next; },
    face(d) { dir = d; },
    /** Slide to a spot, in pixels. */
    slide(nx, ny, dur, curve = (k) => k) { return new Promise((done) => { move = { x0: x, y0: y, x: nx, y: ny, dur: Math.max(dur, 0.001), t: 0, ease: curve, done }; }); },
    /** Go there on foot. speed is in pixels a second. */
    walk(nx, gait = trot, speed = 220) {
      if (nx !== x) dir = Math.sign(nx - x);
      dog.show((_, d) => gait(d / gait.stride), 0.2);
      return dog.slide(nx, y, Math.abs(nx - x) / speed);
    },
    /** Hold still, drawn as it is now, and stop using the processor. */
    rest() { cancelAnimationFrame(frame); frame = 0; },
    /** One still picture, for people who prefer no motion. */
    still(p) { dog.rest(); act++; pose = p; facing = dir; draw(); },
    remove() { dog.rest(); act++; svg.remove(); },
  };
  return dog;
}
export const wait = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
/** Sitting and pleased about it. */
export const sitting = (t) => ({ ...SIT, tail: 40 + 14 * wave(t * 2.3), curl: 3 + 8 * wave(t * 2.3 - 0.2), sy: SIT.sy - 4 * wave(t * 0.5), blink: t % 3.4 > 3.26 ? 1 : 0 });
