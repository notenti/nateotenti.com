// The field: lays the stops out on a spiral around home, moves the dog, and
// condenses whatever the dog is close to.
import { createDog } from './dog';
import { createScent, type Source } from './gl';

interface Stop {
  el: HTMLElement;
  kind: string;
  region?: string;
  /** Top centre of the content, its size, and where the dog stands to smell it. */
  x: number; y: number; w: number; h: number;
  stand: { x: number; y: number };
  source: Source | null;
  /** Word or photo area, relative to the content's top. */
  head: { w: number; h: number };
  smell: HTMLElement | null;
  asm: number;
  img: HTMLImageElement | null;
  loaded: boolean;
  weight: number;
}

const GROUND: Record<string, [number, number, number]> = {
  home: [220, 205, 124], shore: [158, 178, 201], snow: [232, 235, 240], sand: [232, 218, 172],
  sea: [141, 164, 194], grass: [203, 186, 82], reef: [178, 204, 226], cinder: [165, 157, 142],
  thing: [240, 218, 88], work: [199, 205, 213],
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

const root = document.documentElement;
const field = document.getElementById('field')!;
const windNav = document.getElementById('field-wind')!;
const mapButton = document.getElementById('field-map') as HTMLButtonElement;
const dogCanvas = document.getElementById('field-dog') as HTMLCanvasElement;
const dialog = document.getElementById('field-print') as HTMLDialogElement;
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const dark = window.matchMedia('(prefers-color-scheme: dark)');

// Email works with or without the field.
const email = document.getElementById('copy-email') as HTMLButtonElement;
email.addEventListener('click', () => {
  const address = email.dataset.email!;
  Promise.resolve()
    .then(() => navigator.clipboard.writeText(address))
    .then(() => 'copied!', () => address)
    .then((text) => {
      email.textContent = text;
      setTimeout(() => (email.textContent = 'email'), 2500);
    });
});

const scent = (() => {
  try {
    return createScent(document.getElementById('field-scent') as HTMLCanvasElement);
  } catch (e) {
    console.warn('The field needs WebGL2; showing the plain page.', e);
    return null;
  }
})();

if (scent) start(scent);
else {
  document.querySelectorAll<HTMLImageElement>('.print img[data-src]').forEach((img) => {
    img.loading = 'lazy';
    img.src = img.dataset.src!;
  });
}

function start(scent: NonNullable<ReturnType<typeof createScent>>) {
  root.classList.add('in-field');
  history.scrollRestoration = 'manual';
  const g = dogCanvas.getContext('2d')!;
  const dog = createDog();

  // ---- Stops -------------------------------------------------------------
  const stops: Stop[] = [...field.querySelectorAll<HTMLElement>('.stop')].map((el, i) => {
    const print = el.querySelector<HTMLElement>('.print');
    let head = { w: 460, h: 104 };
    if (print) {
      const r = Number(print.dataset.ratio);
      head = r >= 1 ? { w: Math.min(450, 330 * r), h: Math.min(450, 330 * r) / r } : { w: 430 * r, h: 430 };
      el.style.width = `${head.w}px`;
    }
    return {
      el, kind: el.dataset.kind!, region: el.dataset.region,
      x: 0, y: 0, w: print ? head.w : 460, h: 0, stand: { x: 0, y: 0 }, head,
      smell: el.querySelector<HTMLElement>('.smell'),
      source: { x: 0, y: 0, w: head.w, h: head.h, asm: 0, fade: 1, phase: (i * 0.618) % 1, word: !print, tex: null },
      asm: 0, img: print?.querySelector<HTMLImageElement>('img[data-src]') ?? null, loaded: false, weight: 0,
    };
  });

  // ---- Layout: a spiral. Home in the middle, and the further out, the further along. ----
  let world = 1;
  function layout() {
    let theta = -2.5, r = 0;
    stops.forEach((s, i) => {
      s.h = s.el.offsetHeight;
      let cx = 0, cy = 0;
      if (i > 0) {
        const gap = s.kind === 'photo' ? 610 : 720;
        r = 790 + (900 * (theta + 2.5)) / (Math.PI * 2);
        cx = Math.cos(theta) * r;
        cy = Math.sin(theta) * r * 0.94;
        theta += gap / r;
      }
      s.x = cx;
      s.y = cy - s.h / 2;
      s.stand = { x: cx, y: s.y + s.h + 62 };
      s.source!.x = cx;
      s.source!.y = s.y + s.head.h / 2;
    });
    world = (r + 1700) * 2;
    paintLand();
  }

  // Blend each stop's ground color into a small map of the whole field.
  function paintLand() {
    const N = 96;
    const image = new ImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N - 0.5) * world, y = ((j + 0.5) / N - 0.5) * world;
      let sum = 0;
      const c = [0, 0, 0];
      for (const s of stops) {
        const d2 = (s.x - x) ** 2 + (s.y + s.h / 2 - y) ** 2;
        const w = (1e6 / (d2 + 60000)) ** 2.2;
        const col = GROUND[s.el.dataset.ground!] ?? GROUND.sand;
        sum += w;
        for (let k = 0; k < 3; k++) c[k] += col[k] * w;
      }
      image.data.set([c[0] / sum, c[1] / sum, c[2] / sum, 255], (j * N + i) * 4);
    }
    scent.setLand(image, world);
  }

  // ---- Textures ------------------------------------------------------------
  function wordTexture(s: Stop) {
    const h = s.el.querySelector<HTMLElement>('.word')!;
    const c = document.createElement('canvas');
    c.width = 920;
    c.height = 208;
    const t = c.getContext('2d', { willReadFrequently: true })!;
    // Fit the longest names to the column, in the type and in the scent alike.
    let size = 76;
    const font = () => `750 ${size * 2}px Allo, sans-serif`;
    t.font = font();
    t.letterSpacing = `${-0.05 * size}px`;
    if ('wordSpacing' in t) t.wordSpacing = `${0.12 * size}px`;
    const width = t.measureText(h.dataset.word!).width;
    if (width > 910) size *= 910 / width;
    t.font = font();
    t.letterSpacing = `${-0.05 * size}px`;
    if ('wordSpacing' in t) t.wordSpacing = `${0.12 * size}px`;
    h.style.fontSize = `${size}px`;
    t.textBaseline = 'alphabetic';
    const m = t.measureText(h.dataset.word!);
    const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent;
    t.fillText(h.dataset.word!, 0, 104 + (asc - desc) / 2);
    s.source!.tex = scent.texture(c);
  }
  function loadScent(s: Stop) {
    const src = s.el.querySelector<HTMLElement>('.print')?.dataset.scent;
    if (!src) return;
    const img = new Image();
    img.onload = () => { s.source!.tex = scent.texture(img); };
    img.src = src;
  }

  // ---- Movement ------------------------------------------------------------
  const pos = { x: 0, y: 0 };
  let along = 0;        // where on the trail we want to be, in stops
  let walked = 0;       // eased version of `along`
  let roam: { x: number; y: number } | null = null; // a spot off the trail
  let lastWheel = 0;
  let heading = 0;      // which way the last scroll went
  let map = false;
  let mapMix = 0;
  let speed = 0;
  let near = 0;         // index of the closest stop
  const cam = { x: 0, y: 0, zoom: 1 };

  const last = () => stops.length - 1;
  // Catmull-Rom through the standing spots, so the walk curves from one to the next.
  function trail(t: number) {
    const i = clamp(Math.floor(t), 0, last() - 1), f = clamp(t - i, 0, 1);
    const p = [i - 1, i, i + 1, i + 2].map((k) => stops[clamp(k, 0, last())].stand);
    const at = (k: 'x' | 'y') =>
      0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * f + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * f * f +
        (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * f ** 3);
    return { x: at('x'), y: at('y') };
  }
  function closest(p: { x: number; y: number }) {
    let best = 0, d = Infinity;
    stops.forEach((s, i) => {
      const q = Math.hypot(s.stand.x - p.x, s.stand.y - p.y);
      if (q < d) { d = q; best = i; }
    });
    return { i: best, d };
  }
  /** Run straight to a stop, across the grass. */
  function go(i: number) {
    setMap(false);
    i = clamp(i, 0, last());
    if (Math.abs(i - walked) <= 1.5 && !roam) along = i;
    else { roam = { ...stops[i].stand }; along = walked = i; }
    heading = 0;
  }
  function advance(d: number) {
    setMap(false);
    if (roam) {
      along = walked = closest(roam).i;
      roam = null;
    }
    along = clamp(along + d, 0, last());
    heading = Math.sign(d);
    lastWheel = performance.now();
  }
  function setMap(on: boolean) {
    map = on;
    root.classList.toggle('map', on);
    mapButton.setAttribute('aria-pressed', String(on));
    mapButton.textContent = on ? 'back to the dog' : 'see the whole field';
  }
  const step = (d: number) => go(Math.round(roam ? closest(roam).i : along) + d);

  window.addEventListener('wheel', (e) => {
    if (dialog.open || e.ctrlKey) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 400 : 1;
    const d = (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * unit;
    advance(clamp(d / 380, -0.8, 0.8));
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (dialog.open || e.metaKey || e.ctrlKey || e.altKey) return;
    const onControl = (e.target as HTMLElement).closest?.('a, button');
    if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !onControl)) step(1);
    else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) step(-1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(last());
    else if (e.key === 'Escape' && map) setMap(false);
    else return;
    e.preventDefault();
  });

  // Drag to walk the trail, click or tap the ground to send the dog there.
  let drag: { x: number; y: number; moved: boolean; id: number } | null = null;
  field.addEventListener('pointerdown', (e) => {
    if (e.button === 0) drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId || e.pointerType === 'mouse') return;
    const dx = drag.x - e.clientX, dy = drag.y - e.clientY;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    advance((Math.abs(dy) > Math.abs(dx) ? dy : dx) / 230);
  });
  const release = () => { if (drag) setTimeout(() => (drag = null)); };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  field.addEventListener('dragstart', (e) => e.preventDefault());
  field.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (drag?.moved) return e.preventDefault();
    const stop = target.closest<HTMLElement>('.stop');
    const i = stop ? stops.findIndex((s) => s.el === stop) : -1;
    const print = target.closest<HTMLAnchorElement>('.print');
    if (print && !e.metaKey && !e.ctrlKey) {
      // Smell it first; look at it second.
      if (stops[i].asm < 0.8) { e.preventDefault(); return go(i); }
      if (print.dataset.photo !== undefined) { e.preventDefault(); return openPrint(stops[i], print); }
      return;
    }
    if (target.closest('a, button, .comment-panel')) return;
    if (String(getSelection())) return;
    const p = {
      x: cam.x + (e.clientX - innerWidth / 2) / cam.zoom,
      y: cam.y + (e.clientY - innerHeight / 2) / cam.zoom,
    };
    const c = closest(p);
    if (map || c.d < 330 || i > 0) go(i > 0 ? i : c.i);
    else { roam = p; along = walked = c.i; }
  });

  // Tabbing to something brings the dog to it.
  field.addEventListener('focusin', (e) => {
    field.scrollTop = field.scrollLeft = 0;
    if (!(e.target as HTMLElement).matches(':focus-visible')) return;
    const i = stops.findIndex((s) => s.el.contains(e.target as Node));
    if (i >= 0 && i !== near) go(i);
  });

  function openPrint(s: Stop, print: HTMLAnchorElement) {
    const img = dialog.querySelector('img')!;
    img.src = print.href;
    img.alt = print.getAttribute('aria-label') ?? '';
    dialog.querySelector('p')!.textContent = s.smell?.textContent ?? '';
    dialog.showModal();
  }
  dialog.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.querySelector('img')!.removeAttribute('src'));
  mapButton.addEventListener('click', () => setMap(!map));

  // ---- Names on the wind ---------------------------------------------------
  const places = stops
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.region)
    .map(({ s, i }, n, all) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = s.region!;
      el.addEventListener('click', () => go(i));
      windNav.append(el);
      const members = stops.slice(i, all[n + 1]?.i ?? stops.length);
      return { el, s, i, end: i + members.length, mid: { x: 0, y: 0 }, members, x: 0, y: 0, w: 0, h: 0, shown: 1, weight: 0 };
    });
  function measurePlaces() {
    for (const p of places) {
      p.w = p.el.offsetWidth + 6;
      p.h = p.el.offsetHeight;
      const m = p.members[Math.floor(p.members.length / 2)];
      p.mid = { x: m.x, y: m.y + m.h / 2 };
    }
  }
  function drawPlaces(vw: number, vh: number, dt: number) {
    const taken: { x: number; y: number; w: number; h: number }[] = [];
    for (const p of places) {
      const here = near >= p.i && near < p.end;
      // From above, a name sits on its place. On the ground it waits at the edge you would leave by.
      const at = map ? p.mid : { x: p.s.x, y: p.s.y + p.s.h / 2 };
      let x = (at.x - cam.x) * cam.zoom, y = (at.y - cam.y) * cam.zoom;
      const ex = vw / 2 - p.w / 2 - 8, ey = vh / 2 - p.h / 2 - 8;
      const over = Math.max(Math.abs(x) / ex, Math.abs(y) / ey);
      const narrow = !map && vw < 700;
      if (over > 1 || !map) { x /= over || 1; y /= over || 1; }
      // On a phone the sides belong to the content.
      if (narrow) y = y < 0 ? -ey : ey;
      x += vw / 2 - p.w / 2;
      y += vh / 2 - p.h / 2;
      const show = map || !here ? 1 : 0;
      if (show) {
        // Keep clear of the corner buttons and of each other.
        const bottom = vh - p.h - 8;
        if (!map && y > bottom - 44 && (narrow || x < 190 || x > vw - 70 - p.w)) y = bottom - 44;
        for (let tries = 0; tries < 8; tries++) {
          const hit = taken.find((t) => x < t.x + t.w && t.x < x + p.w && y < t.y + t.h && t.y < y + p.h);
          if (!hit) break;
          if (Math.abs(y - 8) < 2 || Math.abs(y - bottom) < 2 || narrow) x = hit.x + hit.w + p.w < vw - 4 && !(tries > 3) ? hit.x + hit.w : hit.x - p.w;
          else y = hit.y + hit.h + p.h < vh - 60 ? hit.y + hit.h : hit.y - p.h;
        }
        taken.push({ x, y, w: p.w, h: p.h });
      }
      const k = p.weight ? ease(9, dt) : 1;
      p.x += (x - p.x) * k;
      p.y += (y - p.y) * k;
      p.shown += (show - p.shown) * ease(8, dt);
      p.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
      p.el.style.opacity = p.shown.toFixed(2);
      p.el.style.pointerEvents = show ? '' : 'none';
      // Closer smells stronger.
      const d = Math.hypot(p.s.stand.x - pos.x, p.s.stand.y - pos.y);
      const weight = map ? 800 : Math.round((850 - 450 * smooth(500, 5200, d)) / 25) * 25;
      if (weight !== p.weight) p.el.style.fontWeight = String((p.weight = weight));
    }
  }

  // ---- Every frame -----------------------------------------------------------
  let dpr = 1, vw = 0, vh = 0, base = 1, night = 0;
  function resize() {
    vw = innerWidth;
    vh = innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    base = Math.min(1.12, vw / 492, Math.max(0.62, vh / 800));
    dogCanvas.width = vw * dpr;
    dogCanvas.height = vh * dpr;
    measurePlaces();
  }
  const isNight = () => (root.dataset.theme ? root.dataset.theme === 'dark' : dark.matches);

  const shell = { time: 40 };
  function frame(dt: number) {
    const calm = still.matches;
    if (!calm) shell.time += dt;
    const time = shell.time;
    const n = isNight();
    root.classList.toggle('night', n);
    night += ((n ? 1 : 0) - night) * (calm ? 1 : ease(5, dt));

    // Settle on a stop once scrolling pauses: the next one in the direction of travel,
    // so a single notch of a mouse wheel is always one stop.
    if (!roam && !drag?.moved && performance.now() - lastWheel > 170) {
      const rest = heading > 0 ? Math.ceil(along - 0.08) : heading < 0 ? Math.floor(along + 0.08) : Math.round(along);
      along += (rest - along) * ease(7, dt);
    }
    walked += (along - walked) * (calm ? 1 : ease(5.5, dt));

    const goal = roam ?? trail(walked);
    const dx = goal.x - pos.x, dy = goal.y - pos.y, dist = Math.hypot(dx, dy);
    if (calm) { pos.x = goal.x; pos.y = goal.y; speed = 0; }
    else {
      const v = Math.min(dist * 7, 2700);
      speed += (v - speed) * ease(9, dt);
      const move = Math.min(dist, speed * dt);
      if (dist > 0.01) { pos.x += (dx / dist) * move; pos.y += (dy / dist) * move; }
    }
    if (roam && dist < 2) {
      // Arrived somewhere on the trail: scrolling picks up from here.
      const c = closest(pos);
      if (c.d < 4) { roam = null; along = walked = c.i; }
    }

    const c = closest(pos);
    near = c.i;
    const here = stops[near];
    const strength = 1 - smooth(60, 760, c.d);
    dog.step(pos.x, pos.y, c.d < 300 ? { x: here.x, y: here.y + here.h / 2 } : null, strength, dt);

    // Camera: hold the thing and the dog together; pull back when running.
    const pull = 1 - smooth(90, 620, c.d);
    const run = calm ? 0 : smooth(900, 2600, speed);
    // Tall stops need a step back to fit between the names at the top and bottom.
    const fit = Math.min(base, (vh - 104) / (here.h + 200));
    const zoom = (base + (fit - base) * pull) * (1 - 0.42 * run);
    const tx = pos.x + (here.x - pos.x) * pull;
    const ty = pos.y + (here.y + (here.h + 215) / 2 - pos.y) * pull;
    const k = calm ? 1 : ease(5 + run * 6, dt);
    mapMix += ((map ? 1 : 0) - mapMix) * (calm ? 1 : ease(3.6, dt));
    if (mapMix < 0.001) mapMix = 0;
    const far = Math.min(vw, vh * 1.0) / (world - 1500);
    view.x += (tx - view.x) * k;
    view.y += (ty - view.y) * k;
    view.zoom += (zoom - view.zoom) * (calm ? 1 : ease(3, dt));
    cam.zoom = Math.exp(Math.log(view.zoom) * (1 - mapMix) + Math.log(far) * mapMix);
    const m = mapMix * mapMix;
    cam.x = view.x * (1 - m);
    cam.y = view.y * (1 - m);

    // A slow wind out of the west that wanders.
    const wa = -0.32 + Math.sin(time * 0.05) * 0.5 + Math.sin(time * 0.023 + 2) * 0.4;
    const wind: [number, number] = [Math.cos(wa), Math.sin(wa)];

    const halfW = vw / 2 / cam.zoom + 420, halfH = vh / 2 / cam.zoom + 420;
    for (const s of stops) {
      const d = Math.hypot(s.stand.x - pos.x, s.stand.y - pos.y);
      const want = map ? 0 : 1 - smooth(120, 900, d);
      s.asm += (want - s.asm) * (calm ? 1 : ease(want > s.asm ? 2.3 : 1.6, dt));
      s.source!.asm = s.asm;
      const on = !map && Math.abs(s.x - cam.x) < halfW + 300 && Math.abs(s.y + s.h / 2 - cam.y) < halfH + 100;
      s.el.classList.toggle('on', on);
      if (!on) continue;
      if (s.img && !s.loaded && d < 1500) {
        s.loaded = true;
        s.img.src = s.img.dataset.src!;
      }
      const crisp = smooth(0.93, 0.995, s.asm) * (s.img && !s.img.complete ? 0 : 1);
      s.el.style.transform =
        `translate(${((s.x - s.w / 2 - cam.x) * cam.zoom + vw / 2).toFixed(2)}px,${((s.y - cam.y) * cam.zoom + vh / 2).toFixed(2)}px) scale(${cam.zoom.toFixed(4)})`;
      s.el.style.setProperty('--crisp', crisp.toFixed(3));
      // The real thing has settled, so its tiles can go.
      s.source!.fade = 1 - crisp;
      s.el.style.pointerEvents = s.asm > 0.15 ? '' : 'none';
      if (s.smell) {
        // The words are out on the wind too, and settle under the photo.
        s.el.style.opacity = '1';
        const loose = 1 - smooth(0.2, 0.9, s.asm);
        const bob = Math.sin(time * 0.4 + s.source!.phase * 30);
        s.smell.style.transform =
          `translate(${(wind[0] * 330 * loose - wind[1] * bob * 40 * loose).toFixed(1)}px,${((wind[1] * 330 + bob * 34) * loose - s.head.h * 0.45 * loose).toFixed(1)}px)`;
        // Leave the edges to the place names.
        const sy = (s.stand.y + wind[1] * 330 * loose - cam.y) * cam.zoom + vh / 2;
        const edge = Math.max(1 - loose, smooth(40, 130, sy) * (1 - smooth(vh - 130, vh - 40, sy)));
        s.smell.style.opacity = ((1 - smooth(600, 1300, d) * 0.75) * edge).toFixed(2);
        const weight = Math.round((300 + 480 * (1 - smooth(60, 950, d))) / 20) * 20;
        if (weight !== s.weight) s.smell.style.fontWeight = String((s.weight = weight));
      } else {
        s.el.style.opacity = smooth(0.45, 0.95, s.asm).toFixed(3);
      }
    }

    scent.draw({ x: cam.x, y: cam.y, zoom: cam.zoom, w: vw, h: vh }, sources, { time, wind, nose: dog.nose, night, dpr,
      clear: { x: here.x, y: here.y + here.h / 2, hw: here.w / 2 + 6, hh: here.h / 2, by: map ? 0 : smooth(0.4, 0.95, here.asm) },
    });

    // Paw prints along the trail, then the dog.
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, dogCanvas.width, dogCanvas.height);
    const z = cam.zoom * dpr;
    g.setTransform(z, 0, 0, z, (vw / 2 - cam.x * cam.zoom) * dpr, (vh / 2 - cam.y * cam.zoom) * dpr);
    g.fillStyle = n ? '#f1ecd2' : '#141b31';
    for (const p of prints) {
      if (Math.abs(p.x - cam.x) > halfW || Math.abs(p.y - cam.y) > halfH) continue;
      // Prints fade in just ahead of the dog, so there's always somewhere to go.
      const ahead = p.t - (roam ? near : walked);
      const a = map ? 0.35 : ahead > 0.1 && ahead < 2.4 ? 0.34 * (1 - ahead / 2.6) : 0;
      if (!a) continue;
      g.globalAlpha = a;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.a);
      const k2 = map ? 2.2 : 1;
      g.scale(k2, k2);
      g.beginPath();
      g.ellipse(-2, 0, 4.6, 5.4, 0, 0, 7);
      for (const [px, py] of [[4.5, -5.4], [7.4, -1.9], [7.4, 1.9], [4.5, 5.4]]) {
        g.moveTo(px + 1.9, py);
        g.arc(px, py, 1.9, 0, 7);
      }
      g.fill();
      g.restore();
    }
    g.globalAlpha = 1;
    if (mapMix > 0.02) {
      // Keep the dog findable from above.
      const [nx, ny] = dog.nose;
      const s = 1 + mapMix * (0.42 / cam.zoom - 1) * (cam.zoom < 0.42 ? 1 : 0);
      g.translate(nx, ny);
      g.scale(s, s);
      g.translate(-nx, -ny);
    }
    dog.draw(g, strength, speed / 220, time);

    drawPlaces(vw, vh, dt);
  }

  const view = { x: 0, y: 0, zoom: 1 };
  let sources: Source[] = [];
  let prints: { x: number; y: number; a: number; t: number }[] = [];
  function markTrail() {
    prints = [];
    let left = 1;
    for (let i = 0; i < last(); i++) {
      const len = Math.hypot(stops[i + 1].stand.x - stops[i].stand.x, stops[i + 1].stand.y - stops[i].stand.y);
      const n = Math.max(2, Math.round(len / 58));
      for (let k = 0; k < n; k++) {
        const t = i + (k + 0.5) / n, p = trail(t), q = trail(t + 0.02);
        const a = Math.atan2(q.y - p.y, q.x - p.x);
        left = -left;
        prints.push({ x: p.x - Math.sin(a) * 11 * left, y: p.y + Math.cos(a) * 11 * left, a, t });
      }
    }
  }

  function settle(i: number) {
    along = walked = i;
    roam = null;
    Object.assign(pos, stops[i].stand);
    dog.place(pos.x, pos.y);
    view.x = stops[i].x;
    view.y = stops[i].y + (stops[i].h + 215) / 2;
    view.zoom = base;
  }

  async function begin() {
    await Promise.race([
      Promise.all([document.fonts.load('750 64px Allo'), document.fonts.load('400 17px Allo')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]).catch(() => {});
    stops.forEach((s) => (s.source!.word ? wordTexture(s) : loadScent(s)));
    sources = stops.map((s) => s.source!);
    layout();
    markTrail();
    resize();
    // A link such as /#haleakala starts there.
    const from = stops.findIndex((s) => `#${s.el.id}` === decodeURIComponent(location.hash));
    settle(Math.max(0, from));
    window.addEventListener('resize', () => { resize(); });
    window.addEventListener('hashchange', () => {
      const i = stops.findIndex((s) => `#${s.el.id}` === decodeURIComponent(location.hash));
      if (i >= 0) go(i);
    });

    let then = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      if (!dialog.open) frame(dt);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  begin();
}
