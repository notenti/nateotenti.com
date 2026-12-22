# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Personal website and portfolio for nateotenti.com built with Astro, hosted on Vercel.

## Commands

```bash
npm run dev      # Start Astro dev server
npm run build    # Production build
npm run preview  # Preview production build locally
```

## Architecture

### Frontend (Astro + Tailwind + MDX)

- **Pages**: `src/pages/` - Astro pages with file-based routing
  - `index.astro` - Home page: the field (see below)
  - `life/index.astro` - Album listing (auto-discovers albums from content collection)
  - `life/[slug].astro` - Dynamic album detail pages
- **Components**: `src/components/` - Reusable Astro components
- **Content**: `src/content/albums/` - MDX files defining photo albums
- **Layouts**: `src/layouts/` - Page layouts (BaseLayout, AlbumLayout)

### The Field (home page)

The home page is a field seen from above, and the visitor is Penuche, the poodle. Every photo, place, job and thing is a cloud of particles on the wind that condenses into the real thing as the dog gets close. The other pages are still plain pages.

- `src/lib/field.ts` collects the stops at build time. **Nothing is written twice**: albums come from the content collection, jobs from the markup of `resume.astro` (the build fails if it can't read it), things from `src/data/things.ts`. New albums join by themselves
- `src/data/smells.ts` - Penuche's caption for each photo, keyed by file name. Optional; `grounds` in `field.ts` sets the ground color under a new place
- `src/scripts/field/` - `main.ts` (layout, movement, camera), `gl.ts` (WebGL2 ground and particles), `dog.ts` (the poodle)
- Colors in the field are what a dog sees: blues and yellows. Full color only arrives with the finished photo
- Works with keyboard, wheel, drag and tap. Reduced motion stops the wind and cuts between stops. Without JavaScript or WebGL2 the same markup is a plain page

### Album System (MDX)

Albums are single `.mdx` files in `src/content/albums/` containing both frontmatter metadata and layout:

```mdx
---
title: Hawaii 2026
date: 2026-01-18
cover: https://images.nateotenti.com/albums/hawaii-2026/cover.jpg
location: Oʻahu, Maui
intro: A week exploring the islands.
---
import Photo from '../../components/Photo.astro';
import PhotoRow from '../../components/PhotoRow.astro';
import Text from '../../components/Text.astro';

export const BASE = 'https://images.nateotenti.com/albums/hawaii-2026';

<Photo src={`${BASE}/photo1.jpg`} />

<Text>
We started our trip on Oʻahu, exploring the North Shore...
</Text>

<PhotoRow>
  <Photo src={`${BASE}/photo2.jpg`} aspect="landscape" />
  <Photo src={`${BASE}/photo3.jpg`} aspect="portrait" />
</PhotoRow>
```

### Photo Components

**`<Photo>`** - Single image with aspect ratio control
- `src` - Image URL (required)
- `aspect` - `'auto'` | `'portrait'` | `'landscape'` | `'square'` | `'16:9'` | `'4:3'` | `'3:2'` | `'2:3'` | `'3:4'`
- `caption` - Optional caption text
- `comment` - Optional note from Nate, opened from a marker on the photo

**`<PhotoRow>`** - Horizontal grouping of images
- `gap` - `'none'` | `'sm'` | `'md'` | `'lg'`
- `align` - `'top'` | `'center'` | `'bottom'` | `'stretch'`

**`<Comment>`** - A note from Nate that folds out over the content like a doc comment
- `<Comment note="...">a phrase</Comment>` - highlights the phrase; clicking it shows the note (works inside `<Text>`)
- `<Photo comment="..." />` - a marker on the photo's corner opens the note
- `<Heading subtext="...">` - the section's note opens from a marker at the right of the title
- In plain-text fields like `intro`, write `[[a phrase|the note]]` (see `src/lib/notes.ts`); it's stripped for meta descriptions

**`<Text>`** - Storytelling prose between photos
- Adds vertical margin for breathing room between images
- Use for narrative text within albums

### Album Schema (`src/content/config.ts`)

```typescript
{
  title: string,
  date: Date,
  cover: string,           // Cover image URL
  location?: string,       // Single string, format as needed (e.g., "Oʻahu, Maui")
  intro?: string,          // Short intro paragraph (also used for SEO meta description)
}
```

### Share Cards (Open Graph)

`src/pages/og/[...path].png.ts` renders 1200×630 share cards at build time with satori + resvg: `/og/index.png` (home, the fallback), `/og/life.png`, and `/og/life/<slug>.png` (title, date, location, cover photo). Pages pass theirs to `BaseLayout` via `image`. Satori can't read woff2 or variable fonts, so `src/assets/og/` holds static Allo instances (400, 500, 650; opsz 32).

### Image Hosting

Images are hosted on Cloudflare R2 at `images.nateotenti.com`. Upload images using rclone:

```bash
rclone sync ./photos r2:nateotenti-images/albums/album-name/
```

### Styling

- Tailwind with custom theme in `tailwind.config.mjs`
- Font: Allo for everything (self-hosted in `public/fonts/`, OFL). Hierarchy comes from weight and size: display titles 650, post and section titles 600, nav and labels 500, body and dates 400 (dates use `tabular-nums`). Tracking: tight (-0.025em, `tracking-tight`) on anything 20px and up, normal below. Bold inside prose is 600
- Palette: monochrome neutral greys; `accent` is ink (#171717)
- Mobile-first responsive design

## Git Workflow

Do not commit directly to master. Create a feature branch and merge via PR.
