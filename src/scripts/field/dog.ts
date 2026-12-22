// Penuche, seen from above: a chain of curly clumps that follows its nose.
type P = { x: number; y: number };

const COAT = { base: '#8c5528', dark: '#5f3514', light: '#b97b43', nose: '#1d1420', bare: '#a86c3a' };

/** A clump of curls, drawn once and reused. */
function clump(rx: number, ry: number, seed: number, base = COAT.base) {
  const S = 3, pad = 8;
  const c = document.createElement('canvas');
  c.width = (rx + pad) * 2 * S;
  c.height = (ry + pad) * 2 * S;
  const g = c.getContext('2d')!;
  g.scale(S, S);
  g.translate(rx + pad, ry + pad);
  let r = seed * 9301 + 49297;
  const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
  // Bumpy outline
  g.fillStyle = base;
  const bumps = Math.round((rx + ry) * 0.62);
  for (let i = 0; i < bumps; i++) {
    const a = (i / bumps) * Math.PI * 2;
    g.beginPath();
    g.arc(Math.cos(a) * (rx - 3), Math.sin(a) * (ry - 3), 4.4 + rnd() * 1.8, 0, 7);
    g.fill();
  }
  g.beginPath();
  g.ellipse(0, 0, rx - 1, ry - 1, 0, 0, 7);
  g.fill();
  // Curls
  g.lineCap = 'round';
  const n = Math.round(rx * ry * 0.13);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, d = Math.sqrt((i + 0.5) / n);
    const x = Math.cos(a) * d * rx, y = Math.sin(a) * d * ry;
    const size = 2.6 + rnd() * 1.7, turn = rnd() * 7;
    g.strokeStyle = rnd() > 0.45 ? COAT.dark : COAT.light;
    g.globalAlpha = 0.75;
    g.lineWidth = 1.15;
    g.beginPath();
    for (let t = 0; t <= 12; t++) {
      const q = turn + t * 0.62, s = size * (1 - t / 15);
      g.lineTo(x + Math.cos(q) * s, y + Math.sin(q) * s);
    }
    g.stroke();
  }
  return { c, w: (rx + pad) * 2, h: (ry + pad) * 2 };
}

export function createDog() {
  const hips = clump(22, 21, 1), chest = clump(26, 24, 2), neck = clump(16, 16, 3), top = clump(19, 18, 4);
  const ear = clump(16, 9, 5, '#6b3d19'), pom = clump(10, 10, 6), paw = clump(7.5, 6.5, 7);
  // Nose first, tail last. Each joint trails the one ahead of it at a fixed distance.
  const gaps = [0, 27, 25, 28, 40, 26];
  const joints: P[] = gaps.map((_, i) => ({ x: 0, y: i * 28 }));
  let heading = -Math.PI / 2, stride = 0, wag = 0;

  return {
    place(x: number, y: number) {
      let d = 0;
      joints.forEach((j, i) => { d += gaps[i]; j.x = x; j.y = y + d; });
      heading = -Math.PI / 2;
    },
    /** Moves the nose to x,y. `face` is where to look when standing; `scent` (0..1) drives the tail. */
    step(x: number, y: number, face: P | null, scent: number, dt: number) {
      const head = joints[0];
      const moved = Math.hypot(x - head.x, y - head.y);
      head.x = x;
      head.y = y;
      stride += Math.min(moved, 26) * 0.085;
      wag += dt * (5 + 17 * scent);
      if (moved < 0.6 && face) {
        // Standing: swing the body round behind the head.
        const a = Math.atan2(face.y - y, face.x - x);
        for (let i = 1, d = 0; i < joints.length; i++) {
          d += gaps[i];
          const k = 1 - Math.exp(-dt * (3.4 - i * 0.35));
          joints[i].x += (x - Math.cos(a) * d - joints[i].x) * k;
          joints[i].y += (y - Math.sin(a) * d - joints[i].y) * k;
        }
      }
      for (let i = 1; i < joints.length; i++) {
        const a = joints[i - 1], b = joints[i];
        const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        b.x = a.x + ((b.x - a.x) / d) * gaps[i];
        b.y = a.y + ((b.y - a.y) / d) * gaps[i];
      }
      heading = Math.atan2(joints[0].y - joints[1].y, joints[0].x - joints[1].x);
      return moved;
    },
    draw(g: CanvasRenderingContext2D, scent: number, moving: number, time: number) {
      const put = (s: ReturnType<typeof clump>, x: number, y: number, a: number, k = 1) => {
        g.save();
        g.translate(x, y);
        g.rotate(a);
        g.drawImage(s.c, (-s.w / 2) * k, (-s.h / 2) * k, s.w * k, s.h * k);
        g.restore();
      };
      const angle = (i: number) => Math.atan2(joints[i - 1].y - joints[i].y, joints[i - 1].x - joints[i].x);
      const [, skull, nk, ch, hp, tl] = joints;
      const aC = angle(3), aH = angle(4), aT = angle(5);

      // Shadow
      g.save();
      g.globalAlpha = 0.2;
      g.fillStyle = '#141b31';
      for (const [j, r] of [[skull, 20], [nk, 17], [ch, 28], [hp, 25]] as const) {
        g.beginPath();
        g.arc(j.x + 9, j.y + 12, r, 0, 7);
        g.fill();
      }
      g.restore();

      // Feet, trotting on diagonals
      const reach = 13 * Math.min(1, moving);
      const foot = (j: P, a: number, side: number, phase: number) => {
        const f = Math.sin(stride + phase) * reach + 5;
        put(paw, j.x + Math.cos(a) * f - Math.sin(a) * side, j.y + Math.sin(a) * f + Math.cos(a) * side, a);
      };
      foot(ch, aC, 21, 0);
      foot(ch, aC, -21, Math.PI);
      foot(hp, aH, 18, Math.PI);
      foot(hp, aH, -18, 0);

      // Tail: a thin stem and a pom, wagging harder as the scent gets stronger
      const swing = Math.sin(wag) * (0.18 + 0.75 * scent);
      const ta = aT + Math.PI + swing;
      const root = { x: hp.x - Math.cos(aH) * 17, y: hp.y - Math.sin(aH) * 17 };
      const tip = { x: root.x + Math.cos(ta) * 25, y: root.y + Math.sin(ta) * 25 };
      g.strokeStyle = COAT.dark;
      g.lineWidth = 6;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(root.x, root.y);
      g.quadraticCurveTo((root.x + tl.x) / 2, (root.y + tl.y) / 2, tip.x, tip.y);
      g.stroke();
      put(pom, tip.x, tip.y, ta);

      put(hips, hp.x - Math.sin(aH) * swing * 5, hp.y + Math.cos(aH) * swing * 5, aH);
      put(hips, (hp.x + ch.x) / 2, (hp.y + ch.y) / 2, aH, 0.93);
      put(chest, ch.x, ch.y, aC);
      put(neck, nk.x, nk.y, aC);

      // Head: shaved muzzle, dark nose, ears, topknot
      const sniff = Math.sin(time * 15) * 1.3 * scent * (1 - Math.min(1, moving));
      g.save();
      g.translate(skull.x, skull.y);
      g.rotate(heading);
      g.fillStyle = COAT.bare;
      g.beginPath();
      g.roundRect(4, -7.5, 29 + sniff, 15, 7);
      g.fill();
      g.fillStyle = COAT.nose;
      g.beginPath();
      g.ellipse(32 + sniff, 0, 4.2, 5, 0, 0, 7);
      g.fill();
      g.restore();
      const flop = Math.sin(stride) * 0.12 * Math.min(1, moving);
      for (const side of [1, -1]) {
        const a = heading + side * (Math.PI * 0.64 + flop);
        put(ear, skull.x + Math.cos(a) * 21, skull.y + Math.sin(a) * 21, a);
      }
      put(top, skull.x - Math.cos(heading) * 1, skull.y - Math.sin(heading) * 1, heading);
    },
    get nose(): [number, number] {
      return [joints[0].x, joints[0].y];
    },
  };
}
