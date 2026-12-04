// Social share cards (Open Graph / Twitter), rendered to PNG at build time.
// BaseLayout points og:image at /og/<path>.png for each page.
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const WIDTH = 1200;
const HEIGHT = 630;
const INK = '#171717';

// Allo, instanced from the variable font: satori can't read woff2 or variable axes.
// Read from the project root: once bundled, import.meta.url no longer points into src/.
const fontDir = join(process.cwd(), 'src/assets/og');
const fonts = await Promise.all(
  ([[400, 400], [500, 500], [650, 600]] as const).map(async ([file, weight]) => ({
    name: 'Allo',
    // The 650 instance is registered as 600: satori only takes weights in steps of 100.
    weight,
    style: 'normal' as const,
    data: await readFile(join(fontDir, `Allo-${file}.ttf`)),
  })),
);

// The N monogram from the favicon (32×32 viewBox), set in Allo 650.
const MONOGRAM =
  'M10.81 23.5Q10.26 23.5 10.04 23.28Q9.82 23.07 9.82 22.51L9.82 9.49Q9.82 9.12 9.92 8.91Q10.02 8.69 10.23 8.6Q10.45 8.5 10.81 8.5L12.02 8.5Q12.51 8.5 12.74 8.63Q12.96 8.75 13.23 9.16L17.86 16.55Q18.07 16.9 18.51 17.64Q18.94 18.39 19.38 19.09Q19.37 18.6 19.36 18.1Q19.36 17.6 19.35 17.15Q19.35 16.7 19.35 16.38L19.35 9.49Q19.35 8.93 19.56 8.72Q19.78 8.5 20.32 8.5L21.2 8.5Q21.74 8.5 21.96 8.72Q22.18 8.93 22.18 9.49L22.18 22.51Q22.18 22.88 22.09 23.09Q21.99 23.31 21.77 23.4Q21.55 23.5 21.2 23.5L19.97 23.5Q19.48 23.5 19.26 23.37Q19.04 23.25 18.77 22.84L14.63 16.24Q14.46 15.98 14.15 15.47Q13.84 14.96 13.44 14.29Q13.05 13.62 12.61 12.89Q12.64 13.86 12.65 14.72Q12.65 15.59 12.65 16.18Q12.65 16.19 12.65 16.2Q12.65 16.21 12.65 16.22L12.65 22.51Q12.65 23.07 12.44 23.28Q12.22 23.5 11.68 23.5Z';

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: unknown[]): Node => ({
  type,
  props: { style, children: children.length === 1 ? children[0] : children },
});

// Sits at the bottom right, level with the footer.
const logo = (size = 64) => ({
  type: 'svg',
  props: {
    width: size,
    height: size,
    viewBox: '0 0 32 32',
    style: { position: 'absolute', right: 80, bottom: 76 },
    children: [
      { type: 'rect', props: { width: 32, height: 32, rx: 7, fill: INK } },
      { type: 'path', props: { d: MONOGRAM, fill: '#ffffff' } },
    ],
  },
});

const page = (...children: unknown[]) =>
  h(
    'div',
    {
      width: WIDTH,
      height: HEIGHT,
      display: 'flex',
      position: 'relative',
      backgroundColor: '#ffffff',
      color: INK,
      fontFamily: 'Allo',
      overflow: 'hidden',
    },
    ...children,
  );

const footer = (text: string) =>
  h('div', { fontSize: 26, fontWeight: 500, letterSpacing: '-0.01em' }, text);

const textColumn = (children: unknown[], width = WIDTH) =>
  h(
    'div',
    {
      // Sized inside the margin: satori lays out padding as content-box.
      width: width - 160,
      height: HEIGHT - 160,
      margin: 80,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
    },
    ...children,
  );

function homeCard() {
  return page(
    logo(),
    textColumn([
      h(
        'div',
        { display: 'flex', flexDirection: 'column', marginTop: 40 },
        h('div', { fontSize: 104, fontWeight: 600, letterSpacing: '-0.035em', lineHeight: 1 }, "Hi, I'm Nate."),
        h(
          'div',
          { fontSize: 48, fontWeight: 400, letterSpacing: '-0.02em', lineHeight: 1.2, marginTop: 32, maxWidth: 820 },
          "I'm a software engineer working at NVIDIA.",
        ),
      ),
      footer('nateotenti.com'),
    ]),
  );
}

function titleCard(title: string, subtitle: string) {
  return page(
    logo(),
    textColumn([
      h(
        'div',
        { display: 'flex', flexDirection: 'column', marginTop: 40 },
        h('div', { fontSize: 104, fontWeight: 600, letterSpacing: '-0.035em', lineHeight: 1 }, title),
        h('div', { fontSize: 48, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 32 }, subtitle),
      ),
      footer('nateotenti.com'),
    ]),
  );
}

async function imageDataUri(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OG cover fetch failed (${res.status}): ${url}`);
  const type = res.headers.get('content-type') ?? 'image/jpeg';
  const data = Buffer.from(await res.arrayBuffer()).toString('base64');
  return `data:${type};base64,${data}`;
}

const formatDate = (date: Date) =>
  date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' });

async function postCard(title: string, date: Date, location: string, cover?: string) {
  const photoWidth = 520;
  const textWidth = cover ? WIDTH - photoWidth : WIDTH;
  return page(
    textColumn(
      [
        h(
          'div',
          { display: 'flex', flexDirection: 'column', marginTop: 40 },
          h(
            'div',
            { fontSize: title.length > 14 ? 76 : 92, fontWeight: 600, letterSpacing: '-0.035em', lineHeight: 1.02 },
            title,
          ),
          h(
            'div',
            { fontSize: 34, fontWeight: 400, letterSpacing: '-0.01em', marginTop: 28 },
            `${formatDate(date)} · ${location}`,
          ),
        ),
        footer('nateotenti.com/life'),
      ],
      textWidth,
    ),
    cover
      ? {
          type: 'img',
          props: {
            src: await imageDataUri(cover),
            width: photoWidth,
            height: HEIGHT,
            style: { width: photoWidth, height: HEIGHT, objectFit: 'cover' },
          },
        }
      : logo(),
  );
}

export const getStaticPaths = (async () => {
  const posts = await getCollection('life', ({ data }) => !data.draft);
  return [
    { params: { path: 'index' }, props: { kind: 'home' as const } },
    { params: { path: 'life' }, props: { kind: 'life' as const } },
    ...posts.map((post) => ({
      params: { path: `life/${post.slug}` },
      props: { kind: 'post' as const, post },
    })),
  ];
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  let node: Node;
  if (props.kind === 'post') {
    const { data } = props.post;
    node = await postCard(data.title, data.date, data.location, data.type === 'album' ? data.cover : undefined);
  } else if (props.kind === 'life') {
    node = titleCard('Life', 'Photos and thoughts.');
  } else {
    node = homeCard();
  }

  const svg = await satori(node as never, { width: WIDTH, height: HEIGHT, fonts });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH } }).render().asPng();
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
};
