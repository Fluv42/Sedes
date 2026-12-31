# Sedes handoff

Updated December 31, 2026 (Claude): Micah left the dealerships (last day December 18) and started at Optum as an associate technical support analyst on December 21. Home, About, the search descriptions and the résumé say so; the site names Optum (part of UnitedHealth Group) but not the dealerships. Projects has an Archive section (`archived` on a project) under the rest, holding Resolve, LotFlow and PMRTool. Home's Recent projects are now Wellspring, Sedes and the server cleanup tool. When training ends (after March 2027), update About's second paragraph and the résumé's first job. The résumé before this change is in `notes/resume-before-optum-2026-12-31/` (ignored).

October 27, 2026: Micah and Jessie are engaged. About calls her his fiancée and leads with six proposal photos (no kissing ones, by his choice); the first photo opened on a visit is always one of them (`lead` on Meadow's `Alternate`), and the older eight stay in rotation. Resolve, the IT desk's ticketing system (live at work since October 23), is a new project and leads Home's Recent projects with Wellspring and Sedes. Wellspring is live at wscounselling.ca, linked from its page (`site` on a project). Before that, October 19: scroll reveals fall back after 4 seconds, and the footer's music heart is a bigger target.

## Where things are

- **Repo:** `/Users/micah/VSCProjects/SedesWebsite`, branch `main`, pushed to https://github.com/Fluv42/Sedes (public).
- **Live:** https://sedes.ca and https://www.sedes.ca, served by Cloudflare (Workers static assets; `wrangler.jsonc`). Deploy with `npm run deploy` from this Mac, never from GitHub, because the résumé (`public/resume/`) and the song (`public/media/music/`) are gitignored but must ship. See `docs/hosting.md`.
- `.env.local` (ignored) holds the phone number shown on Contact. While it's shown, every page sends `noindex`.
- `git stash` still holds "Micah starter intro (pre-foundation)"; nothing in it is used.

## How the site works now

- **Time of day** (`src/lib/daypart.ts`, mirrored in the inline script in `index.html`): 5–11 morning, 11–17 day, 17–23 evening, else night. It picks the hero video, the poster, the alt text, the ambient sound, and the theme (dark at night, light otherwise; the toggle lasts until the next load). `?time=` overrides it.
- **Hero** (`Meadow.tsx`): video with a soft radial mask, tint and grain. No live CSS blurs: each video frame is drawn into a 256-wide canvas (the softened edge) and a 32 × 18 canvas (the glow, saturated and smoothed in JS), and the browser stretches them. A watchdog checks playback every 2 s (resumes, reloads, falls back to the still) and steps Pretty down to Performance if the video drops frames. `lib/quality.ts` holds Pretty/Performance; Performance also turns off page grain, Lenis, parallax and the cursor dot. Light/dark switches with a view transition (`lib/theme.ts`). Videos are crossfade loops built with ffmpeg (sources in `docs/asset-credits.md`).
- **Intro** (`Intro.tsx`): the page starts zoomed in on the video while "Sedes" is drawn; it waits for scroll / ↓ / the arrow, then animates only a transform back to 1. If the browser blocks sound, an "Enable music" button appears and glides onto the hero's Sound button during the pull-back.
- **Sound** (`music.ts`): song via `<audio>`, field recording via Web Audio (gapless loop). Modes: on → muted → music → ambient. Field sound only on the home page. Starts as soon as the browser allows (first click/key otherwise). Dev-only `?blocksound` imitates a blocking browser.
- **Theme** (`theme.ts`): tokens in `index.css`; switching fades colours over 1.5 s.
- Link previews: `public/og-image.jpg` (1200 × 630) and per-page titles/descriptions filled in by `scripts/prerender.mjs`.

## Verified

`npm run check` passes. Checked in the in-app browser (Chromium) at desktop and phone widths, light and dark, all four times of day. Sound start, gesture unlock and the intro hand-off were checked with instrumentation; animations were not watched in real time because the preview pane was often in the background.

2026-10-19: every route checked at 375 px for sideways scroll, tap targets, control names, headings and form labels (the only problem was the 11 px music heart, now 31 px), and text contrast checked on Home, About, Projects, Contact and a project page in day (light) and night (dark): all at least 4.5:1. With the page script deleted, everything marked `data-reveal` now shows after 4 seconds (`index.html`; the build test runs the head script to check it).

2026-10-27: `npm run check` passes (14 routes). The proposal photos' ovals were checked by redrawing the oval maths over each photo (the in-app browser was hidden, which freezes the page's transitions); only the first was seen opening on the page. Link-preview cards redrawn (`npm run og`): Resolve's is new, Wellspring's and LotFlow's were stale.

Not verified: real iPhone Safari, Firefox, a screen reader pass, how the sound levels actually sound.

## Ideas not built

- Micah's own farm footage in place of the stock clips.
- A photo of Micah on About.
- Notes (a writing section) when there's something to put in it.
