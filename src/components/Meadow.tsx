import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { setGlowEdge, toggleTheme, useTheme } from '../lib/theme'
import { stepDownQuality, useQuality } from '../lib/quality'
import { ControlButton, QualityButton, SoundButton } from './Controls'
import { MoonIcon, PauseIcon, PlayIcon, SunIcon } from './Icons'
import { useClipChoice } from '../lib/daypart'
import type { Daypart } from '../lib/daypart'

// Fields chosen by the visitor's own clock (lib/daypart.ts): three for each part of the day, one a
// day in turn. Each file's last 2 s (3 s for the drifting evening clouds) crossfade into its first
// frame, so the plain loop has no visible jump.
// `glow` strengthens a clip's glow: grey morning fog otherwise fades into the paper.
// `fireflies` for the dusk and night fields with grass or trees near the camera.
interface Field { video: string; poster: string; alt: string; glow?: { saturation: number; strength: number }; fireflies?: boolean }
const field = (name: string, alt: string, glow?: Field['glow'], fireflies = false): Field => ({ video: `/media/${name}.mp4`, poster: `/media/${name}.jpg`, alt, glow, fireflies })
const fog = { saturation: 1.9, strength: 1.3 }
const clips: Record<Daypart, Field[]> = {
  morning: [
    field('field-morning', 'The sun rising over a green field, with low fog and a line of trees', fog),
    field('field-morning-2', 'The low sun behind trees, shining through morning mist over a heath', fog),
    field('field-morning-3', 'The sun rising over a misty field under long streaks of cloud'),
  ],
  day: [
    field('field-day', 'Low sun shining through birch trees onto long green grass'),
    field('field-day-2', 'Trees and long grass around a sunny lawn under a blue sky'),
    field('field-day-3', 'A line of tall trees across a green field under soft white clouds'),
  ],
  evening: [
    field('field-sunset', 'Rows of green wheat under a soft sunset', undefined, true),
    field('field-sunset-2', 'Wild grasses in silhouette against a pale sun setting over a field', undefined, true),
    field('field-sunset-3', 'Grey clouds over green fields and a farmhouse, with the sunset low on the horizon'),
  ],
  night: [
    field('field-night', 'Stars and drifting cloud over a field with fence posts and birch trees at night', undefined, true),
    field('field-night-2', 'Stars and passing cloud over tall trees, looking up from below', undefined, true),
    field('field-night-3', 'The Milky Way drifting across a starry sky'),
  ],
}
// "morning:1" (from useClipChoice) to its clip.
function fieldFor(choice: string) {
  const [daypart, turn] = choice.split(':')
  const options = clips[daypart as Daypart] ?? clips.evening
  return options[Number(turn)] ?? options[0]
}
type Clip = string

// Fireflies over the dusk and night fields: a dozen warm points that wander and blink low in the
// picture. Plain CSS animations (compositor-only), placed by a fixed scatter so the server and the
// browser agree. Pretty mode only, and not with reduced motion (App.css).
const fireflies = Array.from({ length: 12 }, (_, i) => {
  // Whole-number arithmetic, so every browser lands on the same scatter as the server.
  const r = (n: number) => {
    let h = Math.imul(i * 374761393 + n * 668265263, 1274126177)
    h = Math.imul(h ^ h >>> 13, 1103515245)
    return ((h ^ h >>> 16) >>> 0) / 4294967296
  }
  return {
    left: `${6 + r(1) * 88}%`, top: `${48 + r(2) * 44}%`,
    '--wander': `${9 + r(3) * 9}s`, '--blink': `${2.6 + r(4) * 3}s`, '--delay': `${-r(5) * 18}s`,
    '--dx': `${(r(6) - 0.5) * 90}px`, '--dy': `${(r(7) - 0.6) * 60}px`,
  } as React.CSSProperties
})
const motionQuery = '(prefers-reduced-motion: reduce)'

// The glow is worked out at 32 × 18 pixels and the soft edge at 256 pixels across; the browser
// stretches both smoothly to size. Small sizes are the point: the effects used to be live CSS
// blurs (a 90 px blur across a quarter of the page, and two frosted layers over the video), which
// the graphics card had to redo for every frame of video.
const glowWidth = 32
const glowHeight = 18
const softWidth = 256
// How much of each new frame goes into the glow, so it drifts rather than flickers.
const glowBlend = 0.35
const glowSaturation = 1.35
// The readable range for the glow's brightness (0–255), on light and on dark paper.
const glowFloor = 150
const glowCeiling = 96

// The video is cropped like CSS object-fit: cover, at the same focus point as the <img> and <video>.
function cover(source: CanvasImageSource, width: number, height: number) {
  const sourceWidth = source instanceof HTMLVideoElement ? source.videoWidth : (source as HTMLImageElement).naturalWidth
  const sourceHeight = source instanceof HTMLVideoElement ? source.videoHeight : (source as HTMLImageElement).naturalHeight
  if (!sourceWidth || !sourceHeight) return null
  const scale = Math.max(width / sourceWidth, height / sourceHeight)
  const w = width / scale
  const h = height / scale
  return [(sourceWidth - w) * 0.45, (sourceHeight - h) * 0.6, w, h] as const
}

// Pretty mode: the soft edge (a small copy of the frame, stretched, shown only towards the edges)
// and the glow (an even smaller copy, saturated, smoothed and blended with the frames before it).
// The soft edge is redrawn once per video frame, the glow eight times a second, and neither while
// the picture is off screen or still.
// How much of the glow shows at a point: a round fade with these stops, by distance from the
// middle (1 = the edge of the ellipse), baked into the glow's pixels.
const glowMask: [number, number][] = [[0, 1], [0.26, 1], [0.48, 0.75], [0.74, 0.35], [1, 0]]

function maskAt(distance: number) {
  for (let i = 1; i < glowMask.length; i++) {
    const [d1, a1] = glowMask[i - 1], [d2, a2] = glowMask[i]
    if (distance <= d2) return a1 + (a2 - a1) * (distance - d1) / (d2 - d1)
  }
  return 0
}

// The colour at the very top of the window, in its middle: the paper with the glow over it. Safari
// paints its status bar with it, so the glow carries on above the page instead of stopping at a
// band of plain paper.
function topEdge(glow: HTMLCanvasElement, colours: Float32Array) {
  const frame = glow.closest('.site-frame')
  if (!frame) return ''
  const paper = getComputedStyle(frame).backgroundColor.match(/[\d.]+/g)?.map(Number)
  const style = getComputedStyle(glow)
  const box = glow.getBoundingClientRect()
  if (!paper || style.display === 'none' || !box.width) return ''
  const u = (window.innerWidth / 2 - box.left) / box.width
  const v = -box.top / box.height
  const strength = Number(style.opacity) * maskAt(Math.hypot((u - 0.5) * 2, (v - 0.5) * 2))
  const x = Math.min(glowWidth - 1, Math.max(0, Math.floor(u * glowWidth)))
  const y = Math.min(glowHeight - 1, Math.max(0, Math.floor(v * glowHeight)))
  const k = (y * glowWidth + x) * 3
  // The page's grain (body::after) darkens light paper a touch and lifts dark paper; the bar has
  // no grain, so the same shift is made here (measured on an iPhone).
  const dark = document.documentElement.getAttribute('data-theme') === 'dark'
  const grain = (value: number) => dark ? value + (255 - value) * 0.025 : value * 0.967
  const hex = [0, 1, 2].map(c => Math.round(grain(paper[c] + (colours[k + c] - paper[c]) * strength)).toString(16).padStart(2, '0'))
  return '#' + hex.join('')
}

function startEffects(video: HTMLVideoElement | null, still: HTMLImageElement, soft: HTMLCanvasElement, glow: HTMLCanvasElement, saturation = glowSaturation) {
  const none = { stop: () => {}, paint: () => {} }
  const softContext = soft.getContext('2d', { alpha: false })
  // With transparency: the glow's round fade (once a CSS mask, redrawn by the browser over a
  // layer three times the picture's size on every frame) is baked into its own pixels instead.
  const glowContext = glow.getContext('2d')
  const sample = document.createElement('canvas')
  sample.width = glowWidth
  sample.height = glowHeight
  const sampleContext = sample.getContext('2d', { willReadFrequently: true })
  if (!softContext || !glowContext || !sampleContext) return none
  const output = glowContext.createImageData(glowWidth, glowHeight)
  const fade = new Uint8ClampedArray(glowWidth * glowHeight)
  for (let y = 0; y < glowHeight; y++) for (let x = 0; x < glowWidth; x++) {
    const u = (x + 0.5) / glowWidth, v = (y + 0.5) / glowHeight
    fade[y * glowWidth + x] = Math.round(255 * maskAt(Math.hypot((u - 0.5) * 2, (v - 0.5) * 2)))
  }
  const mixed = new Float32Array(glowWidth * glowHeight * 3)
  const smoothed = new Float32Array(mixed.length)
  let first = true

  // The soft canvas keeps the shape of its box, so the crop matches the picture on any screen.
  // Resizing a canvas clears it, so the last picture is drawn again (About's frame grows).
  let last: HTMLVideoElement | HTMLImageElement | null = null
  const fit = () => {
    const box = soft.getBoundingClientRect()
    if (!box.width || !box.height) return
    const height = Math.max(1, Math.round(softWidth * box.height / box.width))
    if (soft.width === softWidth && soft.height === height) return
    soft.width = softWidth
    soft.height = height
    // Only the soft edge is redrawn; the glow keeps its colours until it's asked to change.
    if (last) paint(last, false)
  }
  fit()
  const resize = 'ResizeObserver' in window ? new ResizeObserver(fit) : null
  resize?.observe(soft)

  const paint = (source: HTMLVideoElement | HTMLImageElement, withGlow = true, blend = glowBlend) => {
    last = source
    const crop = cover(source, soft.width, soft.height)
    if (!crop) return
    try {
      softContext.drawImage(source, ...crop, 0, 0, soft.width, soft.height)
      if (!withGlow) return
      glowAt = performance.now()
      sampleContext.drawImage(soft, 0, 0, glowWidth, glowHeight)
      const pixels = sampleContext.getImageData(0, 0, glowWidth, glowHeight).data
      // The glow sits behind text, so it's kept to tones the text stays readable on: never darker
      // than a mid tone on light paper, never lighter than one on dark paper.
      const dark = document.documentElement.getAttribute('data-theme') === 'dark'
      for (let i = 0, j = 0; i < pixels.length; i += 4, j += 3) {
        const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2]
        const light = 0.2126 * r + 0.7152 * g + 0.0722 * b
        const shift = dark ? Math.min(0, glowCeiling - light) : Math.max(0, glowFloor - light)
        const rgb = [light + (r - light) * saturation + shift, light + (g - light) * saturation + shift, light + (b - light) * saturation + shift]
        for (let c = 0; c < 3; c++) mixed[j + c] = first ? rgb[c] : mixed[j + c] + (rgb[c] - mixed[j + c]) * blend
      }
      first = false
      // A small box blur, so the stretched glow has no visible pixel structure.
      for (let y = 0; y < glowHeight; y++) for (let x = 0; x < glowWidth; x++) {
        let r = 0, g = 0, b = 0, n = 0
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const sx = x + dx, sy = y + dy
          if (sx < 0 || sy < 0 || sx >= glowWidth || sy >= glowHeight) continue
          const k = (sy * glowWidth + sx) * 3
          r += mixed[k]; g += mixed[k + 1]; b += mixed[k + 2]; n++
        }
        const k = (y * glowWidth + x) * 3
        smoothed[k] = r / n; smoothed[k + 1] = g / n; smoothed[k + 2] = b / n
      }
      for (let i = 0, j = 0; i < output.data.length; i += 4, j += 3) {
        output.data[i] = smoothed[j]
        output.data[i + 1] = smoothed[j + 1]
        output.data[i + 2] = smoothed[j + 2]
        output.data[i + 3] = fade[j / 3]
      }
      glowContext.putImageData(output, 0, 0)
      edgeSoon()
    } catch { /* a frame that isn't ready yet; the next one will do */ }
  }

  // The status bar's colour follows the glow a few times a second, and the scroll (it goes back to
  // the paper as the picture leaves the top of the window).
  let edgeAt = 0
  let edgeTimer = 0
  const edge = () => { edgeAt = performance.now(); edgeTimer = 0; if (!stopped) setGlowEdge(topEdge(glow, smoothed)) }
  const edgeSoon = () => {
    if (edgeTimer) return
    edgeTimer = window.setTimeout(edge, Math.max(0, 250 - (performance.now() - edgeAt)))
  }
  window.addEventListener('scroll', edgeSoon, { passive: true })

  // The soft edge follows every frame of the video; the glow (blurred into a few colours anyway)
  // only a few times a second, like a game updating distant scenery less often than the player.
  // Reading pixels back from the graphics card is the costly part, and it's now an eighth as often.
  let glowAt = 0
  const glowEvery = 125

  let onScreen = true
  let stopped = false
  let handle = 0
  const watcher = 'IntersectionObserver' in window
    ? new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting })
    : null
  watcher?.observe(soft)
  const showing = () => video && video.classList.contains('is-playing') && video.readyState >= 2
  const loop = () => {
    if (stopped) return
    if (onScreen && video && showing() && !video.paused) {
      const since = performance.now() - glowAt
      // Each update blends in as much as the per-frame blend would have over the same time.
      paint(video, since >= glowEvery, 1 - (1 - glowBlend) ** Math.min(since / (1000 / 30), 8))
    }
    if (video && 'requestVideoFrameCallback' in video) handle = video.requestVideoFrameCallback(loop)
    else handle = window.setTimeout(loop, 1000 / 30)
  }
  // Until the video is showing, the effects are drawn from the still.
  if (still.complete) paint(still)
  else still.addEventListener('load', () => { if (!showing()) paint(still) }, { once: true })
  if (video) loop()
  return {
    stop() {
      stopped = true
      window.removeEventListener('scroll', edgeSoon)
      window.clearTimeout(edgeTimer)
      setGlowEdge('')
      watcher?.disconnect()
      resize?.disconnect()
      if (video && 'cancelVideoFrameCallback' in video) video.cancelVideoFrameCallback(handle)
      else window.clearTimeout(handle)
    },
    // For a picture laid over the still (About's photo): the glow drifts over to its colours.
    paint: (source: HTMLImageElement, blend?: number) => { if (!stopped && source.complete) paint(source, true, blend) },
  }
}

// Photos that open out of the middle of the still on hover or tap (About), one after another:
// each is shown through a hole that grows from the centre while the frame grows to the photo's
// own shape (up to most of the screen's height), with a softened copy at its edges.
// `faces` are where the two faces are (fractions of the photo's width and height), and `face` how
// big a face is (a fraction of its width): the photo's oval is fitted around them. A photo can
// instead give its `oval` directly (centre as fractions; radii as fractions of the width).
export interface Photo {
  src: string; alt: string; width: number; height: number
  faces: [[number, number], [number, number]]; face?: number
  oval?: { cx: number; cy: number; rx: number; ry: number; angle: number }
  // A wide photo can be shown in a narrower, taller frame (height ÷ width); it's cropped at the
  // sides, centred between the faces.
  frame?: number
  // How much larger than the fitted oval to show (1.3 = 30% more), where the photo has room.
  grow?: number
}

// The frame's proportions, and where the photo's sides are cropped to fit it (0 = left, 1 = right).
function frameOf(photo: Photo) {
  const ratio = photo.height / photo.width
  const frame = Math.max(photo.frame ?? ratio, ratio)
  const middle = (photo.faces[0][0] + photo.faces[1][0]) / 2
  // How much wider than the frame the photo is drawn, and the share of that cropped on the left.
  const drawn = frame / ratio
  const focus = drawn > 1 ? Math.min(Math.max((middle * drawn - 0.5) / (drawn - 1), 0), 1) : 0.5
  return { frame, drawn, focus }
}

// A soft oval tilted along the line between the two faces, large enough that both sit in its clear
// middle. It's drawn as a plain CSS gradient on a rotated box (nothing to load, so it can never
// flash unmasked), with the photo inside turned back the other way so it stays upright.
// Everything is in percentages of the frame, which has the photo's proportions.
function ovalFor(photo: Photo) {
  const { frame: ratio, drawn, focus } = frameOf(photo)
  const H = 100 * ratio
  // Photo positions (fractions) to frame positions, after the side crop.
  const toFrame = (x: number) => x * drawn - (drawn - 1) * focus
  let cx: number, cy: number, rx: number, ry: number, angle: number
  if (photo.oval) {
    ({ cx, cy, rx, ry, angle } = photo.oval)
    cx = toFrame(cx) * 100; cy *= H; rx *= 100; ry *= 100
  } else {
    const [[x1, y1], [x2, y2]] = photo.faces.map(([x, y]) => [toFrame(x) * 100, y * H])
    const face = (photo.face ?? 0.11) * drawn * 100
    cx = (x1 + x2) / 2
    // A little below the middle of the faces, to take in shoulders and arms.
    cy = (y1 + y2) / 2 + face * 0.6
    const half = Math.hypot(x2 - x1, y2 - y1) / 2
    // The middle 62% of the oval is fully clear: both faces, with room around them. Generous, as
    // the frame's own edges fade softly anyway.
    const grow = photo.grow ?? 1
    rx = Math.min((half + face * 1.7) / 0.62 * grow, 86 * grow)
    ry = Math.max((face * 2.6) / 0.62, rx * 0.84 / grow) * grow
    angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI
  }
  const pct = (value: number) => `${value.toFixed(2)}%`
  return {
    layer: { '--hole-x': pct(cx), '--hole-y': pct(cy / H * 100) } as React.CSSProperties,
    oval: { left: pct(cx - rx), top: pct((cy - ry) / H * 100), width: pct(2 * rx), height: pct(2 * ry / H * 100), rotate: `${angle.toFixed(1)}deg` },
    image: {
      left: pct(-(cx - rx) / (2 * rx) * 100), top: pct(-(cy - ry) / (2 * ry) * 100),
      width: pct(100 / (2 * rx) * 100), height: pct(H / (2 * ry) * 100),
      transformOrigin: `${pct(cx)} ${pct(cy / H * 100)}`, rotate: `${(-angle).toFixed(1)}deg`,
      objectPosition: `${pct(focus * 100)} 50%`,
    },
  }
}

// `lead`: the first photo opened on a visit is one of the first `lead` photos (About's newest).
export interface Alternate { label: string; photos: Photo[]; lead?: number }

// The centre of the picture is sharp; towards the edges it softens and takes on a wash of paper
// until it becomes the page (like Monocle or Arc), and its colours glow out around it (like
// YouTube's ambient mode). Strengths come from --tint, --grain and --ambient in index.css.
// The hero describes whichever field is showing; a still (About) can pass its own description.
// Each clip comes in three files: the original (H.264, 720p), a much smaller AV1 copy, and a 540p
// copy for phones. Like a game shipping textures per platform, each device gets the one it plays
// best: AV1 only where the browser says it decodes it in hardware (software AV1 would cost more
// than it saves), 540p on a phone without that, and the original otherwise (and as a fallback).
type Variant = 'av1' | '540' | 'h264'
async function bestVariant(): Promise<Variant> {
  try {
    const info = await navigator.mediaCapabilities?.decodingInfo({
      type: 'file',
      video: { contentType: 'video/mp4; codecs="av01.0.05M.08"', width: 1280, height: 720, bitrate: 1_500_000, framerate: 30 },
    })
    if (info?.supported && info.smooth && info.powerEfficient) return 'av1'
  } catch { /* no answer: the plain file */ }
  return window.matchMedia('(pointer: coarse) and (max-width: 900px)').matches ? '540' : 'h264'
}

function sourcesFor(video: string, variant: Variant) {
  const base = video.replace(/\.mp4$/, '')
  const original = { src: video, type: 'video/mp4' }
  if (variant === 'av1') return [{ src: `${base}.av1.mp4`, type: 'video/mp4; codecs="av01.0.05M.08"' }, original]
  if (variant === '540') return [{ src: `${base}.540.mp4`, type: 'video/mp4' }, original]
  return [original]
}

export function Meadow({ still = false, alt, alternate }: { still?: boolean; alt?: string; alternate?: Alternate }) {
  const [playing, setPlaying] = useState(false)
  // Off screen, the picture's decorative animations (fireflies) stop, like a game not animating
  // what the camera can't see. The video and its effects already pause on their own.
  const figure = useRef<HTMLElement>(null)
  useEffect(() => {
    const element = figure.current
    if (!element || !('IntersectionObserver' in window)) return
    const watcher = new IntersectionObserver(([entry]) => element.toggleAttribute('data-away', !entry.isIntersecting))
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [])
  // Which file to play is decided once the page is running (the server can't know the device); the
  // still shows until then.
  const [variant, setVariant] = useState<Variant | null>(null)
  useEffect(() => {
    let live = true
    bestVariant().then(best => { if (live) setVariant(best) })
    return () => { live = false }
  }, [])
  // The clip whose video couldn't be loaded (the still shows instead), and how many times the
  // still itself has been retried.
  const [failed, setFailed] = useState<Clip | null>(null)
  const [stillTries, setStillTries] = useState(0)
  const stillTimer = useRef(0)
  const theme = useTheme()
  const quality = useQuality()
  // The visitor's own time of day (evening on the server), kept up to date while the page is open.
  const clip = useClipChoice()
  const chosen = fieldFor(clip)
  const { video: source, poster } = chosen
  const video = useRef<HTMLVideoElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const soft = useRef<HTMLCanvasElement>(null)
  const glow = useRef<HTMLCanvasElement>(null)
  const second = useRef<HTMLImageElement>(null)
  const repaint = useRef<(source: HTMLImageElement, blend?: number) => void>(() => {})
  const [opened, setOpened] = useState(false)
  const [shown, setShown] = useState(0)
  const advance = useRef(0)
  const photo = alternate?.photos[shown % alternate.photos.length]
  const shape = photo && ovalFor(photo)
  // A random photo each time, never the same one twice in a row. Only the chosen one is fetched
  // (ahead of time, so it's ready when the picture is next opened).
  const pickNext = (first = false) => {
    if (!alternate) return
    const count = alternate.photos.length
    setShown(index => {
      const next = first && alternate.lead
        ? Math.floor(Math.random() * Math.min(alternate.lead, count))
        : (index + 1 + Math.floor(Math.random() * (count - 1))) % count
      // Fetched and decoded now, so it's ready to draw the moment it's opened.
      const ahead = new Image()
      ahead.src = alternate.photos[next].src
      ahead.decode().catch(() => {})
      return next
    })
  }
  // Closing moves on to another photo for next time, once the hole has closed.
  const open = (value: boolean) => {
    window.clearTimeout(advance.current)
    setOpened(value)
    if (!value) advance.current = window.setTimeout(() => pickNext(), 1200)
  }
  // The first one is picked once the page is running (the server can't pick at random).
  // ?photo=1 (to the number of photos) previews one in particular.
  useEffect(() => {
    const asked = Number(new URLSearchParams(location.search).get('photo'))
    const preview = alternate && asked >= 1 && asked <= alternate.photos.length
    advance.current = window.setTimeout(preview ? () => setShown(asked - 1) : () => pickNext(true), 0)
    return () => window.clearTimeout(advance.current)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Hover opens it with a mouse; a tap or the (keyboard-reachable) button toggles it.
  const lastPointer = useRef('mouse')
  const showVideo = !still && failed !== clip && variant !== null

  useEffect(() => {
    if (still) return
    const preference = window.matchMedia(motionQuery)
    // Motion starts only after hydration, so the server markup and first client render agree.
    const start = window.setTimeout(() => setPlaying(!preference.matches), 0)
    const stop = (event: MediaQueryListEvent) => { if (event.matches) setPlaying(false) }
    preference.addEventListener('change', stop)
    return () => { window.clearTimeout(start); preference.removeEventListener('change', stop) }
  }, [still])

  // Playback, with a watchdog. While the video should be playing (it's wanted, on screen and the
  // tab is open) it is checked every two seconds: paused by the browser → play again; stuck on one
  // frame → ask for the data again, then reload it where it was; failing to load → try again a
  // little later, or as soon as the connection is back (a computer waking from sleep asks before
  // its network is up); after three failures keep the still until the connection or tab returns. If the computer is dropping a lot of frames, Pretty steps down to Performance.
  useEffect(() => {
    const element = video.current
    if (!element) return
    if (!playing) { element.pause(); return }
    let inView = true
    let retries = 0
    let stuck = 0
    let lastTime = -1
    let lastQuality: VideoPlaybackQuality | undefined = element.getVideoPlaybackQuality?.()
    let struggling = 0
    let waiting = 0
    const give = () => { setFailed(clip); setPlaying(false) }
    // An interrupted play() (a quick pause, or React re-running effects) is not a failure. A
    // refusal (iOS Low Power Mode won't autoplay) leaves the still and a Play button.
    const resume = () => element.play().catch((error: DOMException) => { if (error.name !== 'AbortError') setPlaying(false) })
    const wanted = () => inView && !document.hidden
    const reload = () => {
      if (waiting) return
      if (!navigator.onLine) { window.addEventListener('online', reload, { once: true }); return }
      if (retries++ >= 3) return give()
      // Spaced out, so a short outage doesn't use up every try at once.
      waiting = window.setTimeout(() => {
        waiting = 0
        const at = element.currentTime
        element.load()
        element.addEventListener('loadedmetadata', () => { element.currentTime = at }, { once: true })
        resume()
      }, 1500 * retries)
    }
    const update = () => { if (wanted()) { if (element.paused) resume() } else element.pause() }
    const check = () => {
      if (!wanted()) { lastTime = -1; lastQuality = undefined; return }
      if (element.paused) { resume(); return }
      if (element.currentTime === lastTime && !element.seeking) {
        stuck += 1
        // A seek to where it already is makes the browser fetch and decode from there again.
        if (stuck === 1) element.currentTime = lastTime
        else { stuck = 0; reload() }
      } else stuck = 0
      lastTime = element.currentTime
      const now = element.getVideoPlaybackQuality?.()
      if (now && lastQuality) {
        const shown = now.totalVideoFrames - lastQuality.totalVideoFrames
        const dropped = now.droppedVideoFrames - lastQuality.droppedVideoFrames
        struggling = shown >= 20 && dropped / shown > 0.2 ? struggling + 1 : 0
        if (struggling >= 2) { struggling = 0; stepDownQuality() }
      }
      lastQuality = now
    }
    resume()
    const timer = window.setInterval(check, 2000)
    // The browser moves on to the next file by itself; only the last failing is a real failure.
    const sourceElement = element.querySelector('source:last-of-type')
    element.addEventListener('error', reload)
    sourceElement?.addEventListener('error', reload)
    // Scrolled out of view or in a background tab, the video stops decoding (saving battery and
    // graphics memory, which Safari is strict about); it carries on when it's seen again.
    document.addEventListener('visibilitychange', update)
    const figure = element.closest('figure')
    const watcher = figure && 'IntersectionObserver' in window
      ? new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; update() })
      : null
    if (figure) watcher?.observe(figure)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(waiting)
      window.removeEventListener('online', reload)
      watcher?.disconnect()
      element.removeEventListener('error', reload)
      sourceElement?.removeEventListener('error', reload)
      document.removeEventListener('visibilitychange', update)
    }
  }, [playing, clip])

  // After the video has given up, try it again once the connection or the tab comes back.
  useEffect(() => {
    if (failed !== clip) return
    const retry = () => {
      if (!navigator.onLine || document.hidden) return
      setFailed(null)
      setPlaying(!window.matchMedia(motionQuery).matches)
    }
    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', retry)
    return () => { window.removeEventListener('online', retry); document.removeEventListener('visibilitychange', retry) }
  }, [failed, clip])

  // The still retries too: a few seconds later, or when the connection is back.
  const retryStill = () => {
    window.clearTimeout(stillTimer.current)
    const again = () => setStillTries(tries => tries + 1)
    if (!navigator.onLine) window.addEventListener('online', again, { once: true })
    else if (stillTries < 5) stillTimer.current = window.setTimeout(again, 3000)
  }
  useEffect(() => () => window.clearTimeout(stillTimer.current), [])

  const saturation = still ? undefined : chosen.glow?.saturation
  useEffect(() => {
    if (quality === 'fast' || !image.current || !soft.current || !glow.current) return
    const effects = startEffects(video.current, image.current, soft.current, glow.current, saturation)
    repaint.current = effects.paint
    return () => { effects.stop(); repaint.current = () => {} }
  }, [clip, quality, saturation, showVideo, still, stillTries])

  // As the photo opens (or closes), the glow drifts over to its colours alongside it: small steps
  // from the start, so it neither jumps at once nor arrives after the photo has settled.
  useEffect(() => {
    if (!alternate) return
    const source = opened ? second.current : image.current
    if (!source) return
    // Each step blends in just enough that the total follows an ease-in-out curve over the same
    // time as the opening, rather than rushing at first.
    const duration = 1300
    const ease = (t: number) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
    let frame = 0
    let last = 0
    let start = 0
    let done = 0
    const step = (time: number) => {
      start ||= time
      const progress = Math.min((time - start) / duration, 1)
      if (time - last >= 50 || progress === 1) {
        last = time
        const target = ease(progress)
        if (target > done) repaint.current(source, done >= 1 ? 1 : (target - done) / (1 - done))
        done = target
      }
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [opened, alternate, shown])

  const hover = alternate ? {
    onPointerDown: (event: React.PointerEvent) => { lastPointer.current = event.pointerType },
    onPointerEnter: (event: React.PointerEvent) => { if (event.pointerType === 'mouse') open(true) },
    onPointerLeave: (event: React.PointerEvent) => { if (event.pointerType === 'mouse') open(false) },
    // A tap does what hovering does: the first opens the photo, the next closes it.
    onClick: () => { if (lastPointer.current !== 'mouse') open(!opened) },
  } : {}
  return <figure
    ref={figure}
    className={`meadow${alternate ? ' has-alternate' : ''}${opened ? ' is-opened' : ''}`}
    style={photo ? { '--open-ratio': frameOf(photo).frame } as React.CSSProperties : undefined}
    {...hover}
  >
    <canvas
      ref={glow} className="meadow-ambient" width={glowWidth} height={glowHeight} aria-hidden="true"
      style={!still && chosen.glow ? { '--glow-strength': chosen.glow.strength } as React.CSSProperties : undefined}
    />
    <div className="meadow-stage">
      <img ref={image} className="meadow-source" src={stillTries ? `${poster}?try=${stillTries}` : poster} onError={retryStill} alt={alt ?? chosen.alt} width="1280" height="720" fetchPriority="high" />
      {showVideo && <video
        key={clip} ref={video} className={`meadow-source${playing ? ' is-playing' : ''}`}
        muted loop playsInline preload="metadata" poster={poster} aria-hidden="true"
      >
        {sourcesFor(source, variant ?? 'h264').map(file => <source key={file.src} src={file.src} type={file.type} />)}
      </video>}
      <canvas ref={soft} className="meadow-soft" aria-hidden="true" />
      <div className="tint" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />
      {chosen.fireflies && !still && !alternate && <div className={`fireflies${playing ? '' : ' is-paused'}`} aria-hidden="true">
        {fireflies.map((style, i) => <span key={i} style={style} />)}
      </div>}
    </div>
    {photo && shape && <div className="meadow-alternate" style={shape.layer}>
      <div className="meadow-oval" style={shape.oval}>
        {/* A new element per photo, so the last one can't linger while the next is drawn. */}
        <img key={photo.src} ref={second} src={photo.src} alt={opened ? photo.alt : ''} aria-hidden={!opened} width={photo.width} height={photo.height} style={shape.image} decoding="async" />
      </div>
    </div>}
    {alternate && <button type="button" className="alternate-toggle" aria-pressed={opened} onClick={event => { event.stopPropagation(); open(!opened) }}>
      {alternate.label}
    </button>}
    {!still && <div className="motion-control">
      {showVideo && <ControlButton label={playing ? 'Pause the video' : 'Play the video'} onClick={() => setPlaying(value => !value)}>
        {playing ? <PauseIcon /> : <PlayIcon />}
      </ControlButton>}
      <SoundButton />
      <ControlButton label={theme === 'dark' ? 'Dark mode: switch to light' : 'Light mode: switch to dark'} onClick={toggleTheme}>
        {theme === 'dark' ? <MoonIcon /> : <SunIcon />}
      </ControlButton>
      <QualityButton />
    </div>}
  </figure>
}
