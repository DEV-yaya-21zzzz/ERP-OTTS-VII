"use client"

import * as React from "react"
import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Edge Blur Carousel by Cycloto (https://cycloto.com)
 *
 * An endless row of cards that slides on its own. The card in the middle is
 * sharp. Near the left and right edges the picture melts like liquid: it
 * flares taller, smears outward, blurs and splits into rainbow streaks.
 *
 * Drawn with WebGL in a single pass. If WebGL is missing (or an image host
 * blocks cross-origin use) a simple blurred CSS row is shown instead.
 * No dependencies besides React. Colours come from your theme tokens
 * (background, foreground, ring), so it works in light and dark mode.
 *
 * Images must allow cross-origin use (CORS), e.g. Unsplash or your own CDN.
 */

export interface EdgeBlurCarouselImage {
  src: string
  srcSet?: string
  alt?: string
}

export interface EdgeBlurCarouselProps {
  /** Pictures to show. They are cropped to the card shape. */
  images: EdgeBlurCarouselImage[]
  /** How many cards fit across the width (desktop). */
  visible?: number
  /** Cards across the width when the carousel is under 810px wide. */
  mobileVisible?: number
  /** Space between cards in px (halved on small screens). */
  gap?: number
  /** Card width ÷ height. 0.78 = portrait, 1 = square, 1.5 = landscape. */
  ratio?: number
  /** Card corner radius in px. */
  radius?: number
  /** Blur near the edges in px (0–60). */
  blur?: number
  /** How much edge cards flare taller, in % (0–200). */
  stretch?: number
  /** How far edge cards melt outward, in % (0–100). */
  smear?: number
  /** Rainbow colour split in the smear, in % (0–100). */
  rainbow?: number
  /** Gentle ripple in the melted edges, in % (0 = still). */
  wobble?: number
  /** Fade at the left and right sides, in % of the width (0–40). */
  fade?: number
  /** Soft fade at the top and bottom, in % of the height (0–40), so stretched
   *  edge cards never end in a hard line. */
  fadeY?: number
  /** Soft mirror reflection under the cards. */
  reflection?: boolean
  /** Slide on its own. Pauses off-screen, while dragging and for reduced motion. */
  autoplay?: boolean
  /** Seconds each card stays in the middle. */
  interval?: number
  /** Seconds one slide takes. */
  duration?: number
  /** Autoplay direction. */
  direction?: "left" | "right"
  /** Pause autoplay while the pointer is over the carousel. */
  pauseOnHover?: boolean
  /** Drag with the mouse or swipe with a finger. */
  draggable?: boolean
  /** Show previous / next buttons. */
  arrows?: boolean
  /** Show dot navigation. */
  dots?: boolean
  /** Accessible name of the carousel. */
  label?: string
  className?: string
  style?: React.CSSProperties
}

// ---------- small helpers ----------

function mod(n: number, m: number) {
  return ((n % m) + m) % m
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v))
}

// cubic-bezier(0.65, 0, 0.35, 1): smooth in-out curve for each slide.
function makeBezier(x1: number, y1: number, x2: number, y2: number) {
  const bx = (t: number) => 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3
  const by = (t: number) => 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    // Bisection: plenty precise for animation and never fails to converge.
    let lo = 0
    let hi = 1
    let t = x
    for (let i = 0; i < 20; i++) {
      t = (lo + hi) / 2
      if (bx(t) < x) lo = t
      else hi = t
    }
    return by(t)
  }
}
const ease = makeBezier(0.65, 0, 0.35, 1)

// Live "prefers-reduced-motion" value (updates if the user changes it).
function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setReduced(mq.matches)
    update()
    mq.addEventListener("change", update)
    return () => mq.removeEventListener("change", update)
  }, [])
  return reduced
}

// True while at least a sliver of the element is on screen.
function useInView(ref: React.RefObject<HTMLElement | null>) {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === "undefined") {
      setInView(true)
      return
    }
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.05,
    })
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
  return inView
}

// ---------- WebGL ----------

const VERT = "attribute vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }"

// The whole row is drawn in one pass. For every pixel we work out where it
// "would" be on a flat, undistorted row (warp), find which card that point
// lands on, and read that card from one big texture (the atlas).
// Near the edges we take 12 samples with slightly different warp strength
// per colour, which gives the liquid smear, blur and rainbow streaks.
const FRAG = `
precision highp float;
uniform vec2 uRes; uniform vec2 uCard; uniform vec2 uGrid;
uniform float uPos; uniform float uStep; uniform float uRadius; uniform float uCount;
uniform float uBlur; uniform float uStretch; uniform float uSmear; uniform float uRainbow;
uniform float uFade; uniform float uFadeY; uniform float uReflect; uniform float uRGap; uniform float uTime;
uniform float uWobble; uniform float uEdge; uniform float uYOff; uniform float uStart;
uniform sampler2D uTex;
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec4 card(vec2 q) {
  vec2 c = uRes * 0.5;
  float f = (q.x - c.x) / uStep + uPos;
  float s = floor(f + 0.5);
  vec2 l = vec2((f - s) * uStep, q.y - c.y - uYOff);
  vec2 hb = uCard * 0.5;
  float a = clamp(0.5 - box(l, hb, uRadius), 0.0, 1.0);
  if (uReflect > 0.0 && a < 0.01) {
    float top = hb.y + uRGap;
    if (l.y > top) {
      vec2 m = vec2(l.x, 2.0 * hb.y + uRGap - l.y);
      float t = (l.y - top) / (uCard.y * 0.38);
      a = clamp(0.5 - box(m, hb, uRadius), 0.0, 1.0) * clamp(1.0 - t, 0.0, 1.0) * 0.26;
      l = m;
    }
  }
  if (a <= 0.0) return vec4(0.0);
  float idx = mod(s, uCount);
  float col = mod(idx, uGrid.x);
  float row = floor(idx / uGrid.x + 0.001);
  vec2 uv = clamp(l / uCard + 0.5, 0.002, 0.998);
  vec3 rgb = texture2D(uTex, (vec2(col, row) + uv) / uGrid).rgb;
  return vec4(rgb * a, a);
}
vec2 warp(vec2 d, float k, float e) {
  float e2 = e * e;
  float ny = min(abs(d.y) / max(1.0, uCard.y * 0.5), 1.6);
  float sy = d.y / (1.0 + uStretch * e2 * k * (0.45 + 0.55 * ny));
  float sx = d.x * (1.0 - uSmear * e2 * k * 0.45);
  sx += uWobble * e * uCard.x * 0.05 * sin(d.y * 6.0 / uCard.y + uTime * 1.3);
  sy += uWobble * e * uCard.y * 0.03 * sin(d.x * 4.0 / uCard.x - uTime * 1.1);
  return uRes * 0.5 + vec2(sx, sy);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 d = p - uRes * 0.5;
  float e = smoothstep(uStart, 1.1, abs(d.x) / uEdge);
  vec4 col;
  if (e < 0.003) {
    col = card(p);
  } else {
    vec3 acc = vec3(0.0); vec3 ws = vec3(0.0); float aSum = 0.0;
    float dir = d.x < 0.0 ? -1.0 : 1.0;
    for (int i = 0; i < 12; i++) {
      float t = float(i) / 11.0;
      float k = 1.0 + (t - 0.5) * uRainbow * 0.9;
      vec2 j = vec2((t - 0.5) * uBlur * e * 2.0 * dir, (fract(t * 7.13) - 0.5) * uBlur * e * 0.7);
      vec4 sm = card(warp(d + j, k, e));
      vec3 w = vec3(1.0 - smoothstep(0.0, 0.55, t), 1.0 - abs(t - 0.5) * 1.8, smoothstep(0.45, 1.0, t));
      w = mix(vec3(1.0), max(w, 0.0), clamp(uRainbow, 0.0, 1.0));
      acc += sm.rgb * w; ws += w; aSum += sm.a;
    }
    col = vec4(acc / max(ws, vec3(0.0001)), aSum / 12.0);
  }
  float fx = p.x / uRes.x;
  float fd = max(uFade, 0.0001);
  float fy = p.y / uRes.y;
  float fdy = max(uFadeY, 0.0001);
  col *= smoothstep(0.0, fdy, fy) * smoothstep(0.0, fdy, 1.0 - fy);
  col *= smoothstep(0.0, fd, fx) * smoothstep(0.0, fd, 1.0 - fx);
  gl_FragColor = col;
}
`

const UNIFORMS = [
  "uRes", "uCard", "uGrid", "uPos", "uStep", "uRadius", "uCount", "uBlur", "uStretch",
  "uSmear", "uRainbow", "uFade", "uFadeY", "uReflect", "uRGap", "uTime", "uWobble", "uEdge",
  "uYOff", "uStart", "uTex",
] as const

interface GLState {
  gl: WebGLRenderingContext
  prog: WebGLProgram
  vs: WebGLShader
  fs: WebGLShader
  buf: WebGLBuffer
  tex: WebGLTexture
  u: Record<string, WebGLUniformLocation | null>
  maxTex: number
}

interface GLParts {
  prog?: WebGLProgram | null
  vs?: WebGLShader | null
  fs?: WebGLShader | null
  buf?: WebGLBuffer | null
  tex?: WebGLTexture | null
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)
  if (!sh) return null
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh)
    return null
  }
  return sh
}

// Frees everything the GPU holds for this carousel. Safe with missing parts
// (used when setup fails and when the component unmounts).
function freeGL(gl: WebGLRenderingContext, parts: GLParts) {
  if (gl.isContextLost()) return
  gl.useProgram(null) // a program still in use is only freed once released
  if (parts.prog) {
    if (parts.vs) gl.detachShader(parts.prog, parts.vs)
    if (parts.fs) gl.detachShader(parts.prog, parts.fs)
    gl.deleteProgram(parts.prog)
  }
  if (parts.vs) gl.deleteShader(parts.vs)
  if (parts.fs) gl.deleteShader(parts.fs)
  if (parts.buf) gl.deleteBuffer(parts.buf)
  if (parts.tex) gl.deleteTexture(parts.tex)
}

function initGL(canvas: HTMLCanvasElement): GLState | null {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false, alpha: true })
  if (!gl) return null
  const vs = compile(gl, gl.VERTEX_SHADER, VERT)
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
  const prog = vs && fs ? gl.createProgram() : null
  if (!vs || !fs || !prog) {
    freeGL(gl, { vs, fs, prog })
    return null
  }
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    freeGL(gl, { vs, fs, prog })
    return null
  }
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  const tex = gl.createTexture()
  if (!buf || !tex) {
    freeGL(gl, { vs, fs, prog, buf, tex })
    return null
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, "aPos")
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const u: Record<string, WebGLUniformLocation | null> = {}
  UNIFORMS.forEach((n) => (u[n] = gl.getUniformLocation(prog, n)))
  const maxTex = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048)
  return { gl, prog, vs, fs, buf, tex, u, maxTex }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.decoding = "async"
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

// Packs every picture (cropped to the card shape) into one canvas.
async function buildAtlas(srcs: string[], ratio: number, maxTex: number) {
  const n = srcs.length
  const cols = Math.ceil(Math.sqrt(n))
  const rows = Math.ceil(n / cols)
  let cw = Math.min(900, Math.floor(maxTex / cols))
  let ch = Math.round(cw / ratio)
  if (ch * rows > maxTex) {
    ch = Math.floor(maxTex / rows)
    cw = Math.round(ch * ratio)
  }
  const canvas = document.createElement("canvas")
  canvas.width = cols * cw
  canvas.height = rows * ch
  const ctx = canvas.getContext("2d")
  const imgs = await Promise.all(srcs.map(loadImage))
  if (!ctx) return null
  imgs.forEach((img, i) => {
    const x = (i % cols) * cw
    const y = Math.floor(i / cols) * ch
    if (!img || !img.naturalWidth) {
      ctx.fillStyle = "#808080"
      ctx.fillRect(x, y, cw, ch)
      return
    }
    // "Cover" crop, like object-fit: cover, clipped to this cell.
    const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight)
    const w = img.naturalWidth * s
    const h = img.naturalHeight * s
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, cw, ch)
    ctx.clip()
    ctx.drawImage(img, x + (cw - w) / 2, y + (ch - h) / 2, w, h)
    ctx.restore()
  })
  return { canvas, cols, rows }
}

function Chevron({ dir }: { dir: -1 | 1 }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d={dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// ---------- component ----------

export function EdgeBlurCarousel({
  images,
  visible = 3,
  mobileVisible = 1.4,
  gap = 48,
  ratio = 0.78,
  radius = 18,
  blur = 18,
  stretch = 60,
  smear = 60,
  rainbow = 70,
  wobble = 25,
  fade = 6,
  fadeY = 12,
  reflection = false,
  autoplay = true,
  interval = 2.2,
  duration = 1.1,
  direction = "left",
  pauseOnHover = false,
  draggable = true,
  arrows = false,
  dots = false,
  label = "Image carousel",
  className = "",
  style,
}: EdgeBlurCarouselProps) {
  const reduceMotion = useReducedMotion()

  const list = (images || []).filter((img) => img && img.src)
  const count = Math.max(1, list.length)
  const srcKey = list.map((i) => i.src).join("|")
  const safeRatio = clamp(ratio || 0.78, 0.2, 5)

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const inView = useInView(rootRef)

  // Measure the component so cards fit any width or height.
  const [size, setSize] = useState({ w: 1200, h: 640 })
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const read = () => {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height })
    }
    read()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Card size: `visible` cards fit across the width (fewer on phones),
  // but never taller than the space available.
  const small = size.w < 810
  const shown = Math.max(1, small ? mobileVisible : visible)
  const g = small ? Math.round(gap * 0.5) : gap
  let cardW = size.w / shown - g
  let cardH = cardW / safeRatio
  const maxH = size.h * (reflection ? 0.66 : 0.74)
  if (cardH > maxH) {
    cardH = maxH
    cardW = cardH * safeRatio
  }
  cardW = Math.max(40, cardW)
  cardH = Math.max(40, cardH)
  const step = cardW + g
  const half = size.w / 2

  // WebGL state: null = not tried yet, false = not available (CSS fallback).
  const [glOk, setGlOk] = useState<boolean | null>(null)
  const glOkRef = useRef<boolean | null>(null)
  glOkRef.current = glOk
  const glRef = useRef<GLState | null>(null)
  const atlasRef = useRef<{ cols: number; rows: number } | null>(null)
  const dirty = useRef(true)
  // Asks the draw loop for a fresh frame while it is paused (off screen).
  const kickRef = useRef<(() => void) | null>(null)

  // pos = which card sits in the middle (between two while sliding).
  const posRef = useRef(0)
  const target = useRef(0)
  const tweenRef = useRef(0)
  const [active, setActive] = useState(0)
  const activeRef = useRef(0)
  // The CSS fallback re-renders on every move; the WebGL view does not.
  const [fallbackPos, setFallbackPos] = useState(0)
  // tick restarts the autoplay timer after every move (auto or manual).
  const [tick, setTick] = useState(0)

  const setPos = useCallback(
    (v: number) => {
      posRef.current = v
      dirty.current = true
      if (kickRef.current) kickRef.current()
      const a = mod(Math.round(v), count)
      if (a !== activeRef.current) {
        activeRef.current = a
        setActive(a)
      }
      if (glOkRef.current === false) setFallbackPos(v)
    },
    [count]
  )

  const stopTween = () => {
    if (tweenRef.current) cancelAnimationFrame(tweenRef.current)
    tweenRef.current = 0
  }

  const goTo = (to: number, fast?: boolean) => {
    target.current = to
    setTick((n) => n + 1)
    stopTween()
    if (reduceMotion) {
      setPos(to)
      return
    }
    const from = posRef.current
    const ms = (fast ? Math.min(duration, 0.6) : duration) * 1000
    const t0 = performance.now()
    const frame = (now: number) => {
      const t = ms > 0 ? clamp((now - t0) / ms, 0, 1) : 1
      setPos(from + (to - from) * ease(t))
      tweenRef.current = t < 1 ? requestAnimationFrame(frame) : 0
    }
    tweenRef.current = requestAnimationFrame(frame)
  }
  const go = (delta: number) => goTo(Math.round(target.current) + delta)

  useEffect(() => stopTween, [])

  // Autoplay: only while on screen, not hovered (if asked), not dragged.
  const [hovered, setHovered] = useState(false)
  const [dragging, setDragging] = useState(false)
  const playing =
    autoplay && list.length > 1 && !reduceMotion && inView && !dragging && !(pauseOnHover && hovered)
  useEffect(() => {
    if (!playing) return
    const t = setTimeout(
      () => go(direction === "right" ? -1 : 1),
      Math.max(0.3, interval) * 1000 + duration * 1000
    )
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, tick, interval, duration, direction])

  // Set up WebGL once.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const state = initGL(canvas)
    glRef.current = state
    setGlOk(!!state)
    if (!state) return
    const onLost = (e: Event) => {
      e.preventDefault()
      glRef.current = null
      setGlOk(false)
    }
    canvas.addEventListener("webglcontextlost", onLost)
    return () => {
      canvas.removeEventListener("webglcontextlost", onLost)
      freeGL(state.gl, state) // free GPU memory on unmount
      glRef.current = null
    }
  }, [])

  // (Re)build the picture atlas when the images or card shape change.
  useEffect(() => {
    const state = glRef.current
    if (!glOk || !state || !list.length) return
    let cancelled = false
    buildAtlas(
      list.map((i) => i.src),
      safeRatio,
      state.maxTex
    ).then((atlas) => {
      if (cancelled || !atlas || !glRef.current) return
      const gl = state.gl
      gl.bindTexture(gl.TEXTURE_2D, state.tex)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      // An image from a host without CORS "taints" the canvas and makes this
      // upload throw. That is expected, so switch to the CSS fallback.
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas)
      } catch (err) {
        console.warn("EdgeBlurCarousel: images are not CORS-enabled, showing the simple version.", err)
        setFallbackPos(posRef.current)
        setGlOk(false)
        return
      }
      atlasRef.current = { cols: atlas.cols, rows: atlas.rows }
      dirty.current = true
      if (kickRef.current) kickRef.current()
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glOk, srcKey, safeRatio])

  // Everything the draw loop needs, refreshed on every render.
  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 1.5) : 1
  const params = {
    w: size.w,
    h: size.h,
    cardW,
    cardH,
    step,
    radius,
    count,
    edge: half,
    // The melt starts just outside the middle card.
    start: Math.min(0.85, (cardW * 0.5) / Math.max(1, half) + 0.02),
    blur,
    stretch,
    smear,
    rainbow,
    wobble: reduceMotion ? 0 : wobble,
    fade,
    fadeY,
    reflection,
  }
  const paramsRef = useRef(params)
  paramsRef.current = params
  useEffect(() => {
    dirty.current = true
    if (kickRef.current) kickRef.current()
  })

  // Draw loop: runs while on screen and only redraws when something changed
  // (or every frame while `wobble` is on). Off screen it draws on demand.
  useEffect(() => {
    if (!glOk) return
    let raf = 0
    let alive = true
    const draw = (time: number) => {
      const state = glRef.current
      const atlas = atlasRef.current
      const canvas = canvasRef.current
      const pr = paramsRef.current
      if (!state || !atlas || !canvas) return false
      const W = Math.max(1, Math.round(pr.w * dpr))
      const H = Math.max(1, Math.round(pr.h * dpr))
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
      const { gl, u } = state
      gl.viewport(0, 0, W, H)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform2f(u.uRes, W, H)
      gl.uniform2f(u.uCard, pr.cardW * dpr, pr.cardH * dpr)
      gl.uniform2f(u.uGrid, atlas.cols, atlas.rows)
      gl.uniform1f(u.uPos, posRef.current)
      gl.uniform1f(u.uStep, pr.step * dpr)
      gl.uniform1f(u.uRadius, Math.min(pr.radius, pr.cardW / 2, pr.cardH / 2) * dpr)
      gl.uniform1f(u.uCount, pr.count)
      gl.uniform1f(u.uBlur, pr.blur * dpr)
      gl.uniform1f(u.uStretch, pr.stretch / 100)
      gl.uniform1f(u.uSmear, pr.smear / 100)
      gl.uniform1f(u.uRainbow, pr.rainbow / 100)
      gl.uniform1f(u.uFade, pr.fade / 100)
      gl.uniform1f(u.uFadeY, pr.fadeY / 100)
      gl.uniform1f(u.uReflect, pr.reflection ? 1 : 0)
      gl.uniform1f(u.uRGap, 10 * dpr)
      gl.uniform1f(u.uTime, time / 1000)
      gl.uniform1f(u.uWobble, pr.wobble / 100)
      gl.uniform1f(u.uEdge, pr.edge * dpr)
      gl.uniform1f(u.uStart, pr.start)
      gl.uniform1f(u.uYOff, (pr.reflection ? -pr.cardH * 0.08 : 0) * dpr)
      gl.uniform1i(u.uTex, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      return true
    }
    const loop = (time: number) => {
      if (!alive) return
      if (dirty.current || paramsRef.current.wobble > 0) {
        if (draw(time)) dirty.current = false
      }
      raf = requestAnimationFrame(loop)
    }
    // Paused (off screen): draw one frame when something changes,
    // retrying until the pictures have loaded.
    const kick = () => {
      if (inView) return
      cancelAnimationFrame(raf)
      const once = () => {
        if (!alive) return
        if (draw(performance.now())) dirty.current = false
        else raf = requestAnimationFrame(once)
      }
      raf = requestAnimationFrame(once)
    }
    kickRef.current = kick
    if (inView) raf = requestAnimationFrame(loop)
    else kick()
    return () => {
      alive = false
      kickRef.current = null
      cancelAnimationFrame(raf)
    }
  }, [glOk, inView, dpr])

  // Drag / swipe. Vertical page scroll on phones still works (pan-y).
  const drag = useRef({ x: 0, start: 0, lastX: 0, lastT: 0, v: 0, on: false })
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggable || e.button !== 0 || list.length < 2) return
    if ((e.target as HTMLElement).closest("button")) return
    stopTween()
    drag.current = {
      x: e.clientX,
      start: posRef.current,
      lastX: e.clientX,
      lastT: performance.now(),
      v: 0,
      on: true,
    }
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d.on) return
    const now = performance.now()
    d.v = (e.clientX - d.lastX) / Math.max(1, now - d.lastT)
    d.lastX = e.clientX
    d.lastT = now
    setPos(d.start - (e.clientX - d.x) / step)
  }
  const onPointerUp = () => {
    const d = drag.current
    if (!d.on) return
    d.on = false
    setDragging(false)
    // Flick: a fast swipe moves one extra card.
    const fling = clamp((-d.v * 260) / step, -2, 2)
    goTo(Math.round(posRef.current + fling), true)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault()
      go(1)
    } else if (e.key === "ArrowLeft") {
      e.preventDefault()
      go(-1)
    }
  }

  const fadeMaskY = `linear-gradient(180deg, transparent 0%, #000 ${fadeY}%, #000 ${100 - fadeY}%, transparent 100%)`
  const fadeMask =
    fade > 0
      ? `linear-gradient(90deg, transparent 0%, #000 ${fade}%, #000 ${100 - fade}%, transparent 100%)`
      : undefined

  // Simple fallback when WebGL is missing: flat row, blur grows to the sides.
  let fallback: React.ReactNode = null
  if (glOk === false && list.length) {
    const cur = fallbackPos
    const range = Math.ceil(shown / 2) + 2
    const items: React.ReactNode[] = []
    for (let s = Math.floor(cur) - range; s <= Math.ceil(cur) + range; s++) {
      const item = list[mod(s, count)]
      const x = (s - cur) * step
      const a = Math.min(Math.abs(x) / Math.max(1, half, step * 1.5), 1.25)
      const b = blur * Math.pow(a, 1.6)
      // On-screen images keep their alt text; the loop copies just outside
      // the edges are hidden from screen readers so nothing is read twice.
      const onScreen = Math.abs(x) - cardW / 2 < half
      items.push(
        <img
          key={s}
          src={item.src}
          srcSet={item.srcSet}
          alt={onScreen ? item.alt || "" : ""}
          aria-hidden={onScreen ? undefined : true}
          draggable={false}
          className="absolute left-1/2 top-1/2 object-cover"
          style={{
            width: cardW,
            height: cardH,
            marginLeft: -cardW / 2,
            marginTop: -cardH / 2,
            borderRadius: radius,
            transform: `translateX(${x}px) scaleY(${1 + (stretch / 100) * a * a * 0.5})`,
            filter: b > 0.2 ? `blur(${b.toFixed(1)}px)` : undefined,
          }}
        />
      )
    }
    fallback = (
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          WebkitMaskImage: fadeMask,
          maskImage: fadeMask,
          // Top/bottom fade as a second layer, intersected with the side fade.
          ...(fadeY > 0
            ? {
                WebkitMaskImage: [fadeMask || "linear-gradient(#000,#000)", fadeMaskY].join(","),
                maskImage: [fadeMask || "linear-gradient(#000,#000)", fadeMaskY].join(","),
                WebkitMaskComposite: "source-in",
                maskComposite: "intersect",
              }
            : null),
        }}
      >
        {items}
      </div>
    )
  }

  const activeItem = list[active] || list[0]
  const arrowClass =
    "absolute top-1/2 z-[2] flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full " +
    "border border-foreground/40 bg-background/30 text-foreground backdrop-blur-sm transition-colors " +
    "hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
    "focus-visible:ring-offset-2 focus-visible:ring-offset-background"

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={
        "relative h-full w-full select-none overflow-hidden bg-background outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring " +
        className
      }
      style={{
        touchAction: draggable ? "pan-y" : "auto",
        cursor: draggable ? (dragging ? "grabbing" : "grab") : "default",
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ display: glOk === false ? "none" : "block" }}
      />
      {fallback}

      {arrows && (
        <>
          <button
            type="button"
            aria-label="Previous image"
            onClick={() => go(-1)}
            className={arrowClass}
            style={{ left: small ? 12 : 28 }}
          >
            <Chevron dir={-1} />
          </button>
          <button
            type="button"
            aria-label="Next image"
            onClick={() => go(1)}
            className={arrowClass}
            style={{ right: small ? 12 : 28 }}
          >
            <Chevron dir={1} />
          </button>
        </>
      )}

      {dots && list.length > 1 && (
        <div
          className="absolute inset-x-0 z-[2] flex justify-center gap-1.5"
          style={{ bottom: small ? 14 : 24 }}
        >
          {list.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Go to image ${i + 1}`}
              aria-current={i === active ? "true" : undefined}
              onClick={() => {
                // Take the shortest way round the loop.
                let diff = i - active
                if (diff > count / 2) diff -= count
                if (diff < -count / 2) diff += count
                goTo(Math.round(target.current) + diff)
              }}
              className={
                "h-2 cursor-pointer rounded-full bg-foreground transition-[width,opacity] duration-300 " +
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
                "focus-visible:ring-offset-2 focus-visible:ring-offset-background " +
                (i === active ? "w-[22px] opacity-95" : "w-2 opacity-35 hover:opacity-60")
              }
            />
          ))}
        </div>
      )}

      {/* Screen readers: says which picture is in the middle. */}
      <div aria-live="polite" className="sr-only">
        {list.length
          ? `Image ${active + 1} of ${count}${activeItem && activeItem.alt ? ": " + activeItem.alt : ""}`
          : ""}
      </div>
    </div>
  )
}

export default EdgeBlurCarousel
