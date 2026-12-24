// Lets the page's type react to sound (SoundToggle.astro loads this on first press).
//
// Allo is a variable font, so loudness can drive its weight. In silence the text
// thins out; sound makes it swell toward black:
//   - the h1 is a spectrum: its first letter answers to low notes, its last to high ones
//   - everything else carries the overall loudness, which starts at the toggle and
//     travels outward, so a clap crosses the page as a ring of bold
//   - stereo sound has a direction: the left channel comes in from the text's left edge
//     and the right from its right, each fading as it crosses to the other side
//
// The real text never moves. It turns transparent and a copy of each letter is drawn
// at the same spot, so nothing reflows, and links, selection and screen readers still
// work on the original. Audio is only measured in the page: never recorded or sent.

const SPEED = 1500; // how fast loudness crosses the page, px/s
const STEP = 1 / 60; // seconds per slot of loudness history
const SLOTS = 256;
const LOW = 90; // Hz, the h1's first letter
const HIGH = 7000; // Hz, its last
const LOUD = 900;
const WEIGHT_STEP = 10; // coarser than the eye can see, and saves redrawing letters

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

/** Turns decibels into 0..1, adapting to the room: a hum fades out, a whisper still counts.
    Channels share one scale, so the quieter side of a stereo sound stays quieter. */
class Gain {
  private floor = NaN;
  private ceil = NaN;
  readonly levels: number[];

  /** `below` is how far under the first sound to assume silence is. */
  constructor(private attack: number, private release: number, private below: number, channels = 1) {
    this.levels = Array(channels).fill(0);
  }

  push(dbs: number[], dt: number, cap = 1) {
    const db = Math.max(...dbs, -120);
    if (Number.isNaN(this.floor)) this.floor = db - this.below;
    this.floor = db < this.floor ? this.floor + (db - this.floor) * clamp(dt * 12) : this.floor + dt;
    this.ceil = Math.max(db, this.floor + 26, (Number.isNaN(this.ceil) ? db : this.ceil) - 4 * dt);
    dbs.forEach((own, i) => {
      // The first few dB over the floor are the room breathing, not a sound.
      const target = Math.min(cap, clamp((own - this.floor - 7) / (this.ceil - this.floor - 7)));
      const ease = target > this.levels[i] ? this.attack : this.release;
      this.levels[i] += (target - this.levels[i]) * (1 - Math.exp(-dt / ease));
    });
  }
}

/** Something to listen to. */
export interface Source {
  node: AudioNode;
  /** How far under its first moment silence is, in dB: a song starts at full volume, a room doesn't. */
  below: number;
  /** Calls back if the sound ends by itself. */
  onEnd(callback: () => void): void;
  close(): void;
}

export async function microphone(ctx: AudioContext): Promise<Source> {
  // The browser's voice-call cleanup would strip out music and claps, and flatten stereo.
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } },
  });
  await ctx.resume();
  return {
    node: ctx.createMediaStreamSource(stream),
    below: 0,
    // Unplugged, or permission taken away.
    onEnd: (callback) => stream.getAudioTracks()[0].addEventListener('ended', callback),
    close: () => stream.getTracks().forEach((t) => t.stop()),
  };
}

/** Plays an audio file out loud and listens to it directly, in full stereo. */
export async function song(ctx: AudioContext, file: File): Promise<Source> {
  const url = URL.createObjectURL(file);
  const audio = new Audio(url);
  const node = ctx.createMediaElementSource(audio);
  node.connect(ctx.destination);
  try {
    await audio.play();
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
  void ctx.resume();
  return {
    node,
    below: 30,
    onEnd: (callback) => audio.addEventListener('ended', callback),
    close: () => {
      audio.pause();
      URL.revokeObjectURL(url);
    },
  };
}

interface Letter {
  el: HTMLSpanElement;
  y: number;
  base: number;
  quiet: number;
  drawn: number;
  /** Position in the h1, 0..1, or -1 for the rest of the text. */
  band: number;
  /** How many history slots ago the loudness here left the toggle, or either edge of the text. */
  delay: number;
  delayLeft: number;
  delayRight: number;
  /** Across the text, 0 (left) to 1 (right). */
  side: number;
}

/** Cuts short the fade-out of the last listen, if it's still going. */
let finishLast: (() => void) | null = null;

/** Reacts to the source until the returned function is called. `onStop` runs if it stops by itself. */
export async function listen(
  ctx: AudioContext,
  source: Source,
  toggle: HTMLElement,
  onSound: () => void,
  onStop: () => void,
) {
  // Mono sources play in both ears, so there are always two channels to compare.
  const stereo = ctx.createGain();
  stereo.channelCount = 2;
  stereo.channelCountMode = 'explicit';
  const split = ctx.createChannelSplitter(2);
  source.node.connect(stereo).connect(split);
  const ears = [0, 1].map((channel) => {
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0;
    split.connect(analyser, channel);
    return { analyser, wave: new Float32Array(1024), spectrum: new Float32Array(analyser.frequencyBinCount) };
  });

  const root = document.documentElement;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [attack, release] = calm ? [0.25, 0.8] : [0.02, 0.14];
  const loud = calm ? 700 : LOUD;

  const layer = document.createElement('div');
  layer.className = 'sound-layer';
  layer.setAttribute('aria-hidden', 'true');

  let letters: Letter[] = [];
  let voiced: HTMLElement[] = [];
  let bands: Gain[] = [];

  const clear = () => {
    voiced.forEach((el) => el.removeAttribute('data-voiced'));
    layer.remove();
    layer.replaceChildren();
  };

  const slots = (px: number) => (calm ? 0 : Math.min(SLOTS - 1, Math.round(px / SPEED / STEP)));

  // Measure every visible letter in <main> and put its copy on top.
  const build = () => {
    clear();
    letters = [];
    const parents = new Set<HTMLElement>();
    const button = toggle.getBoundingClientRect();
    const origin = document.body.getBoundingClientRect();
    const range = document.createRange();
    const main = document.querySelector('main');
    if (!main) return;
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);

    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const parent = node.parentElement!;
      // Things that come and go (notes, the "copied!" toast) keep their own text.
      if (!node.data.trim() || parent.closest('script, style, svg, .sr-only, .comment-panel, .opacity-0')) continue;
      const style = getComputedStyle(parent);
      if (style.visibility === 'hidden') continue;
      const base = Number(style.fontWeight) || 400;
      const inTitle = parent.closest('h1') !== null;
      let found = false;
      let at = 0;
      for (const char of node.data) {
        const start = at;
        at += char.length;
        if (!char.trim()) continue;
        range.setStart(node, start);
        range.setEnd(node, at);
        const r = range.getBoundingClientRect();
        if (!r.width) continue;
        found = true;
        const el = document.createElement('span');
        el.textContent = char;
        el.style.cssText =
          `left:${r.left + r.width / 2 - origin.left}px;top:${r.top - origin.top}px;` +
          `font-size:${style.fontSize};font-weight:${base};color:${style.color};` +
          `font-variant-numeric:${style.fontVariantNumeric};text-transform:${style.textTransform}`;
        layer.append(el);
        const away = Math.hypot(r.left - button.left, r.top - button.top);
        letters.push({
          el,
          y: r.top + window.scrollY,
          base,
          quiet: inTitle ? 200 : Math.min(base, 300),
          drawn: base,
          band: inTitle ? 0 : -1,
          delay: slots(away),
          delayLeft: 0,
          delayRight: 0,
          side: r.left + r.width / 2,
        });
      }
      if (found) parents.add(parent);
    }

    const left = letters.reduce((x, l) => Math.min(x, l.side), Infinity);
    const right = letters.reduce((x, l) => Math.max(x, l.side), -Infinity);
    for (const l of letters) {
      l.delayLeft = slots(l.side - left);
      l.delayRight = slots(right - l.side);
      l.side = (l.side - left) / Math.max(1, right - left);
    }

    const title = letters.filter((l) => l.band === 0);
    title.forEach((l, i) => (l.band = i));
    if (bands.length !== title.length) bands = title.map(() => new Gain(attack, release, source.below));
    voiced = [...parents];
    voiced.forEach((el) => el.setAttribute('data-voiced', ''));
    document.body.append(layer);
  };

  await document.fonts.ready;
  finishLast?.();
  build();

  // Anything that moves or recolors the text means measuring again.
  let stale = false;
  const markStale = () => (stale = true);
  const resized = new ResizeObserver(markStale);
  resized.observe(document.body);
  const themed = new MutationObserver(markStale);
  themed.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  system.addEventListener('change', markStale);

  const loudness = new Gain(attack, release, source.below, 2);
  const history = [new Float32Array(SLOTS), new Float32Array(SLOTS)];
  let awake = false;
  let isStereo = false;
  let wide = 0; // eases from mono to stereo once the two channels differ
  let head = 0;
  let slotTime = 0;
  let last = performance.now();
  let on = 0; // eases the page in and out of listening
  let stopping = false;
  let heard = false;
  let frame = 0;

  const hear = (dt: number) => {
    let apart = 0;
    const power = ears.map(({ analyser, wave }) => {
      analyser.getFloatTimeDomainData(wave);
      return wave.reduce((sum, s) => sum + s * s, 0) / wave.length;
    });
    ears[0].wave.forEach((s, i) => (apart += (s - ears[1].wave[i]) ** 2 / ears[0].wave.length));
    // All zeros at first is a microphone still waking up, not a quiet room.
    awake ||= power[0] + power[1] > 0;
    if (!awake) return;
    if (apart > 0.02 * (power[0] + power[1]) && apart > 1e-7) isStereo = true;
    wide = clamp(wide + (isStereo ? dt / 0.4 : 0));

    loudness.push(power.map((p) => Math.max(-80, 10 * Math.log10(p))), dt);
    for (slotTime += dt; slotTime >= STEP; slotTime -= STEP) {
      head = (head + 1) % SLOTS;
      history.forEach((h, i) => (h[head] = loudness.levels[i]));
    }
    if (!heard && Math.max(...loudness.levels) > 0.5) {
      heard = true;
      onSound();
    }

    if (!bands.length) return;
    ears.forEach(({ analyser, spectrum }) => analyser.getFloatFrequencyData(spectrum));
    const hz = ctx.sampleRate / ears[0].analyser.fftSize;
    const edge = (i: number) => LOW * (HIGH / LOW) ** (i / bands.length);
    const db = bands.map((_, i) => {
      const from = Math.max(1, Math.round(edge(i) / hz));
      const to = Math.max(from + 1, Math.round(edge(i + 1) / hz));
      let peak = -Infinity;
      for (let b = from; b < to && b < ears[0].spectrum.length; b++) {
        peak = Math.max(peak, ears[0].spectrum[b], ears[1].spectrum[b]);
      }
      // High notes carry less energy; tilt them back up so they get a say.
      return Math.max(-120, peak + 4 * Math.log2(edge(i) / LOW));
    });
    const top = Math.max(...db);
    // A letter far below the loudest one stays quiet, so a whistle picks out its own.
    bands.forEach((band, i) => band.push([db[i]], dt, clamp(1 - (top - db[i]) / 36)));
  };

  const levelAt = (l: Letter) => {
    const [left, right] = loudness.levels;
    if (l.band >= 0) {
      // The title keeps its notes, and leans toward the louder side.
      const near = (left + (right - left) * l.side) / Math.max(left, right, 0.01);
      return bands[l.band].levels[0] * (1 - 0.7 * wide * (1 - near));
    }
    const ago = (channel: number, delay: number) => history[channel][(head - delay + SLOTS) % SLOTS];
    const mono = Math.max(ago(0, l.delay), ago(1, l.delay));
    const sided = ago(0, l.delayLeft) * (1 - l.side) + ago(1, l.delayRight) * l.side;
    return mono + (sided - mono) * wide;
  };

  const draw = () => {
    const from = window.scrollY - 100;
    const to = window.scrollY + window.innerHeight + 100;
    for (const l of letters) {
      if (l.y < from || l.y > to) continue;
      const level = levelAt(l);
      const weight = l.base + (l.quiet + (loud - l.quiet) * level - l.base) * on;
      const rounded = Math.round(weight / WEIGHT_STEP) * WEIGHT_STEP;
      if (rounded === l.drawn) continue;
      l.drawn = rounded;
      l.el.style.fontWeight = String(rounded);
    }
    toggle.style.setProperty('--level', Math.max(...loudness.levels).toFixed(2));
  };

  const finish = () => {
    finishLast = null;
    cancelAnimationFrame(frame);
    resized.disconnect();
    themed.disconnect();
    system.removeEventListener('change', markStale);
    window.removeEventListener('pagehide', leave);
    toggle.style.removeProperty('--level');
    clear();
  };

  const tick = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
    last = now;
    if (stale) {
      stale = false;
      build();
    }
    if (!stopping) hear(dt);
    on = clamp(on + (stopping ? -dt / 0.3 : dt / 0.6));
    draw();
    if (stopping && !on) finish();
    else frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  finishLast = finish;

  const stop = () => {
    if (stopping) return;
    stopping = true;
    source.close();
    void ctx.close();
  };
  const leave = () => {
    stop();
    finish();
    onStop();
  };
  // Let go of the microphone when the page is left, even into the back/forward cache.
  window.addEventListener('pagehide', leave);
  source.onEnd(() => {
    if (stopping) return;
    stop();
    onStop();
  });
  return stop;
}
