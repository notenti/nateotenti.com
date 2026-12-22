// A light/dark toggle: the sun sets and comes back as a moon while a standard poodle goes to sleep.
// Drawn in one ink on one paper, so it follows whatever theme it flips.
//
//   const poodle = createPoodleToggle(button, { night: false });
//   poodle.set(true);          // sun down, dog asleep
//   poodle.set(true, false);   // same, without the animation
//
// It is flipped, so it looks into the page from the bottom right corner.

import { NS, SIT, calm, clamp, dogMarkup, drawDog, ease, findParts, mix, mixPose, n1, settle, wave } from './poodle.js';

const WIDTH = 1500; // viewBox width in puppet units

const LIE = { ...SIT, hx: -235, hy: -118, sx: 185, sy: -124, arch: -4, nk: -17, nl: 225, hd: 3, ear: -4, tail: 4, curl: 2, blink: 1,
  nfx: 440, nfa: -80, ffx: 475, ffa: -80, nhx: 20, fhx: 28, hind: 0.52, fore: 0.55 };
const LIE_UP = { ...LIE, sy: -150, nk: 62, nl: 235, hd: 4, tail: 12, blink: 0 };
const BOW = { ...SIT, hx: -240, hy: -505, sx: 190, sy: -150, arch: -20, nk: 58, nl: 255, hd: -16, jaw: 30, ear: -12, tail: 78, curl: -10, blink: 1,
  nfx: 460, nfa: -80, ffx: 495, ffa: -80, nhx: -255, nha: 12, fhx: -215, fha: 12, hind: 1, fore: 0.6 };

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

let clips = 0;
function markup(w) {
  const ink = 'currentColor', id = `poodle-sky-${++clips}`;
  return `<clipPath id="${id}"><rect x="-900" y="-1300" width="2200" height="1300"/></clipPath>
<g stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none">
<path data-p="stars" d="M-330 -900v.1M-90 -1010v.1M170 -800v.1" stroke-width="${w * 1.5}"/>
<g clip-path="url(#${id})"><g data-p="orb"><path data-p="rays"/><path data-p="disc"/></g></g>
<path d="M-640 ${w / 2}H830"/><g data-dog><path data-p="zed" d="M0 0H70L0 80H70"/><path data-p="zed" d="M0 0H70L0 80H70"/></g></g>
<g data-dog>${dogMarkup(w)}</g>`;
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
  const parts = findParts(svg);
  const set = (k, attr, v) => parts[k].forEach((e) => e.setAttribute(attr, v));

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
    drawDog(parts, p, w);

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
