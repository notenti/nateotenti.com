// Collects everything on the site into one list of stops for the field on the
// home page. Nothing is written twice: albums come from the content collection,
// jobs from resume.astro, things from data/things.ts. New ones join by themselves.
import { getCollection, type CollectionEntry } from 'astro:content';
import { getImage, inferRemoteSize } from 'astro:assets';
import resumeSource from '../pages/resume.astro?raw';
import { things } from '../data/things';
import { smells } from '../data/smells';

export type Ground = 'home' | 'shore' | 'snow' | 'sand' | 'sea' | 'grass' | 'reef' | 'cinder' | 'thing' | 'work';

interface Base {
  id: string;
  ground: Ground;
}
export interface PhotoStop extends Base {
  kind: 'photo';
  width: number;
  height: number;
  alt: string;
  smell?: string;
  scent: string;
  src: string;
  full: string;
  pixelated?: boolean;
  thing?: { name: string; url: string; blurb: string };
}
export interface PlaceStop extends Base {
  kind: 'place';
  title: string;
  meta?: string;
  metaHref?: string;
  text?: string;
  more?: { href: string; label: string };
  region?: string;
}
export interface JobStop extends Base {
  kind: 'job';
  title: string;
  when: string;
  role: string;
  bullets: string[];
  region?: string;
}
export interface ListStop extends Base {
  kind: 'list';
  title: string;
  rows: { label: string; value: string }[];
}
export type Stop = PhotoStop | PlaceStop | JobStop | ListStop;

const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f\u02bb\u02bc'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

// The lay of the land under each place; anything new gets sand.
const grounds: Record<string, Ground> = {
  'bar-harbor-2026': 'shore',
  'hopkinton-state-park': 'snow',
  'north-shore': 'sand',
  'kaena-point': 'sea',
  'lokoea-farms': 'grass',
  kaanapali: 'reef',
  haleakala: 'cinder',
};

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

async function photo(src: string, alt: string, ground: Ground): Promise<PhotoStop> {
  const name = src.split('/').pop()!.replace(/\.\w+$/, '');
  const { width, height } = await inferRemoteSize(src);
  const scale = (w: number) => ({ src, width: w, height: Math.round((w * height) / width), format: 'webp' as const });
  const landscape = width >= height;
  const [scent, small, full] = await Promise.all([
    getImage(scale(landscape ? 84 : 56)),
    getImage(scale(landscape ? 1000 : 700)),
    getImage(scale(Math.min(width, 2400))),
  ]);
  return {
    kind: 'photo', id: name.toLowerCase().replace('_', '-'), ground, width, height, alt,
    smell: smells[name], scent: scent.src, src: small.src, full: full.src,
  };
}

async function album(post: CollectionEntry<'life'>): Promise<Stop[]> {
  const { data, slug, body } = post;
  let ground: Ground = grounds[slug] ?? 'sand';
  const stops: Promise<Stop>[] = [
    Promise.resolve({
      kind: 'place', id: slug, ground, region: data.title.replace(/ \d{4}$/, '').replace(' State Park', ''),
      title: data.title.replace(/ \d{4}$/, ''),
      meta: `${data.date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' })} · ${data.location}`,
      text: data.intro,
      more: { href: `/life/${slug}`, label: 'read this as a page' },
    } satisfies PlaceStop),
  ];
  const base = body.match(/export const BASE = '([^']+)'/)?.[1] ?? '';
  for (const m of body.matchAll(/<Heading([^>]*)>([^<]+)<\/Heading>|<Photo\s([^>]*)\/>/g)) {
    if (m[2]) {
      const title = m[2].trim();
      const id = slugify(title);
      ground = grounds[id] ?? 'sand';
      stops.push(Promise.resolve({
        kind: 'place', id, ground, title,
        meta: attr(m[1], 'location'), metaHref: attr(m[1], 'href'), text: attr(m[1], 'subtext'),
      } satisfies PlaceStop));
    } else {
      const src = m[3].match(/src=(?:"([^"]+)"|\{`([^`]+)`\})/);
      const url = (src?.[1] ?? src?.[2])?.replace('${BASE}', base);
      if (url) stops.push(photo(url, attr(m[3], 'alt') ?? '', ground));
    }
  }
  return Promise.all(stops);
}

function resume(): Stop[] {
  const text = (html = '') => html.replace(/<[^>]+>/g, '').trim();
  const pick = (html: string, cls: string) => text(html.match(new RegExp(`<span class="${cls}">(.*?)</span>`))?.[1]);
  const section = (name: string) => resumeSource.split(`<h2>${name}</h2>`)[1]?.split('</section>')[0] ?? '';

  let org = '';
  const jobs: Stop[] = section('Experience').split(/<div class="job[^"]*">/).slice(1).map((html, i) => {
    org = pick(html, 'org') || org;
    const when = [...(html.match(/<div class="when">(.*?)<\/div>/)?.[1] ?? '').matchAll(/<span>(.*?)<\/span>/g)].map((m) => m[1]);
    return {
      kind: 'job', id: i ? `work-${i + 1}` : 'work', ground: 'work', region: i ? undefined : 'work',
      title: org.replace(' Flight Sciences', ''), when: when.join(' · '),
      role: [org.includes(' ') ? org : '', pick(html, 'role')].filter(Boolean).join(', '),
      bullets: [...html.matchAll(/<li>(.*?)<\/li>/gs)].map((m) => m[1].trim()),
    };
  });
  const schools = section('Education').split(/<div class="job[^"]*">/).slice(1).map((html) => {
    const spans = [...html.matchAll(/<span[^>]*>(.*?)<\/span>/g)].map((m) => text(m[1]));
    return { label: spans[0], value: spans.slice(1).join('. ') };
  });
  const tools = [...section('Toolkit').matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map((m) => ({ label: m[1], value: text(m[2]) }));
  if (!jobs.length || !schools.length || !tools.length) {
    throw new Error('field.ts could not read resume.astro; its markup must have changed.');
  }
  return [
    ...jobs,
    { kind: 'list', id: 'education', ground: 'work', title: 'School', rows: schools },
    { kind: 'list', id: 'toolkit', ground: 'work', title: 'Toolkit', rows: tools },
  ];
}

export async function getStops(): Promise<Stop[]> {
  const posts = (await getCollection('life', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );
  const albums = await Promise.all(posts.map(album));
  const made: Stop[] = [
    { kind: 'place', id: 'things', ground: 'thing', region: 'things', title: 'Things', text: "Things I've made." },
    ...things.map((t): PhotoStop => ({
      kind: 'photo', id: t.name.toLowerCase(), ground: 'thing', width: t.width, height: t.height, alt: '',
      scent: t.image, src: t.image, full: t.image, pixelated: t.pixelated,
      thing: { name: t.name, url: t.url, blurb: t.blurb },
    })),
  ];
  return [...albums.flat(), ...made, ...resume()];
}
