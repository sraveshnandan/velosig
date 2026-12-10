"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";

export interface StageLinkState {
  progress: number;
  originX: number;
  originY: number;
}

/* -------------------------------------------------------------------------- */
/*  WebGL2 Aurora Sky Background (exact shader from rbp-genai-template)        */
/* -------------------------------------------------------------------------- */

const AURORA_VERT = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const AURORA_FRAG = `#version 300 es
precision highp float;

uniform vec2 uRes;
uniform vec2 uCss;
uniform float uTime;
uniform float uOriginX;
uniform float uOriginY;
uniform float uProgress;
uniform vec3 uFloor;
uniform vec3 uBase;
uniform vec3 uMid;
uniform vec3 uGlow;
uniform vec3 uHaze;

out vec4 outColor;

vec2 hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash(cell), f);
  float b = dot(hash(cell + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash(cell + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash(cell + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec2 flow(vec2 p, float t) {
  return vec2(
    noise(p + vec2(0.0, -t * 0.21)) + 0.5 * noise(p * 2.03 + vec2(7.1, t * 0.16)),
    noise(p + vec2(31.7 + t * 0.17, 9.2)) + 0.5 * noise(p * 1.97 - vec2(t * 0.14, 3.3))
  );
}

float arc(vec2 px, vec2 center, float radius) {
  float edge = abs(length(px - center) - radius);
  return 1.0 - smoothstep(0.0, 1.3, edge);
}

void main() {
  vec2 px = gl_FragCoord.xy * (uCss / uRes);
  vec2 uv = px / uCss;
  float unit = uCss.y;
  vec2 origin = vec2(uOriginX, uCss.y - uOriginY);
  vec2 p = (px - origin) / unit;
  float t = uTime;
  float open = uProgress;

  float anchor = smoothstep(0.0, 0.55, length(p));
  vec2 q = p + flow(p * 1.05 + 2.3, t) * 0.5 * anchor;
  q += flow(q * 2.1 - 5.7, t * 1.35) * 0.12 * anchor;
  float r = length(q);
  float lift = q.y / (r + 0.0001);
  float up = smoothstep(-0.7, 0.5, lift);
  float angle = atan(q.x, q.y);
  float crown = 1.0 - open * 0.62 * exp(-pow(angle / 0.6, 2.0));

  float cone = mix(
    1.0,
    exp(-pow(angle / mix(0.74, 1.1, open), 2.0)),
    smoothstep(0.0, 0.34, r)
  );
  float reach = mix(0.58, 0.42, open);
  float bloom =
    exp(-pow(r / reach, 1.6)) * mix(0.25, 1.0, cone) * mix(0.8, 0.3, open);

  float phase =
    r * 2.3 - t * 0.3 - open * 1.3 +
    noise(q * 1.2 + vec2(0.0, -t * 0.1)) * 1.6;
  float band = 0.5 + 0.5 * sin(phase * 3.14159265);
  float veil =
    pow(band, 3.6) * exp(-r * 1.2) * up * crown * smoothstep(0.1, 0.46, r);

  float sway = noise(vec2(uv.x * 2.2 + t * 0.08, t * 0.06 + 1.7));
  float ceiling =
    smoothstep(
      0.7,
      1.14,
      uv.y + sway * 0.16 + abs(uv.x - 0.5) * 0.14 + (uv.x - 0.5) * 0.1
    ) * 0.9;

  float ray = noise(vec2(angle * 6.5, t * 0.2));
  ray =
    pow(clamp(ray * 1.5 + 0.3, 0.0, 1.0), 2.4) *
    exp(-r * 1.5) * smoothstep(0.05, 0.32, r) * up * 0.3;

  float light =
    1.0 -
    (1.0 - min(bloom, 0.95)) *
    (1.0 - min(veil * 0.95, 0.95)) *
    (1.0 - ceiling) *
    (1.0 - ray);
  light *= mix(0.94, 1.06, open);
  float corner =
    smoothstep(0.55, 0.0, uv.y) * smoothstep(0.16, 0.56, abs(uv.x - 0.5));
  light *= 1.0 - corner * 0.85;

  vec3 color = uBase;
  color = mix(color, uMid, smoothstep(0.0, 0.36, light));
  color = mix(color, uGlow, smoothstep(0.26, 0.7, light));
  color = mix(color, uHaze, smoothstep(0.68, 1.0, light) * 0.62);
  color = mix(uFloor, color, smoothstep(0.0, 0.2, uv.y));

  vec2 pivot = vec2(uCss.x * 1.08, uCss.y * 1.32);
  float lines =
    arc(px, pivot, unit * 0.62) * 0.5 +
    arc(px, pivot, unit * 0.86) * 0.75 +
    arc(px, vec2(uCss.x * -0.1, uCss.y * 1.6), unit * 0.98) * 0.4;
  color = mix(color, uHaze, lines * 0.1 * smoothstep(0.35, 1.0, uv.y));

  float dither = fract(
    52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))
  );
  color += (dither - 0.5) / 160.0;
  outColor = vec4(color, 1.0);
}`;

let colorProbeCtx: CanvasRenderingContext2D | null = null;
function cssColorToRgb(cssColor: string, out: Float32Array | number[], offset: number) {
  if (!colorProbeCtx) {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    colorProbeCtx = c.getContext("2d", { willReadFrequently: true });
  }
  if (!colorProbeCtx) return;
  colorProbeCtx.clearRect(0, 0, 1, 1);
  colorProbeCtx.fillStyle = "#000";
  colorProbeCtx.fillStyle = cssColor.trim();
  colorProbeCtx.fillRect(0, 0, 1, 1);
  const data = colorProbeCtx.getImageData(0, 0, 1, 1).data;
  out[offset] = (data[0] ?? 0) / 255;
  out[offset + 1] = (data[1] ?? 0) / 255;
  out[offset + 2] = (data[2] ?? 0) / 255;
}

export function AuroraCanvas({
  link,
  reducedMotion,
}: {
  link: React.MutableRefObject<StageLinkState>;
  reducedMotion: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 size-full opacity-0 transition-opacity duration-1000";
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, AURORA_VERT);
    const fs = compile(gl.FRAGMENT_SHADER, AURORA_FRAG);
    const prog = gl.createProgram();
    const buf = gl.createBuffer();

    const cleanupGl = () => {
      if (buf) gl.deleteBuffer(buf);
      if (prog) gl.deleteProgram(prog);
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };

    if (!vs || !fs || !prog || !buf) {
      cleanupGl();
      return;
    }

    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      cleanupGl();
      return;
    }

    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const locPos = gl.getAttribLocation(prog, "aPosition");
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

    const locRes = gl.getUniformLocation(prog, "uRes");
    const locCss = gl.getUniformLocation(prog, "uCss");
    const locTime = gl.getUniformLocation(prog, "uTime");
    const locOriginX = gl.getUniformLocation(prog, "uOriginX");
    const locOriginY = gl.getUniformLocation(prog, "uOriginY");
    const locProgress = gl.getUniformLocation(prog, "uProgress");

    const colorUniforms: Array<[WebGLUniformLocation | null, string]> = [
      [gl.getUniformLocation(prog, "uFloor"), "--stage-floor"],
      [gl.getUniformLocation(prog, "uBase"), "--stage-base"],
      [gl.getUniformLocation(prog, "uMid"), "--stage-mid"],
      [gl.getUniformLocation(prog, "uGlow"), "--stage-glow"],
      [gl.getUniformLocation(prog, "uHaze"), "--stage-haze"],
    ];

    const currColors = new Float32Array(3 * colorUniforms.length);
    const targetColors = new Float32Array(3 * colorUniforms.length);

    const readColors = () => {
      const cs = getComputedStyle(host);
      colorUniforms.forEach(([, cssVar], idx) => {
        cssColorToRgb(cs.getPropertyValue(cssVar) || "#030605", targetColors, idx * 3);
      });
    };

    readColors();
    currColors.set(targetColors);

    let time = 4.2;
    let rafId = 0;
    let lastFrame = 0;
    let lastTick = 0;
    let visible = false;
    let cssW = 1;
    let cssH = 1;
    const frameInterval = 1000 / 60;

    const draw = () => {
      gl.uniform2f(locRes, canvas.width, canvas.height);
      gl.uniform2f(locCss, cssW, cssH);
      gl.uniform1f(locTime, time);
      const st = link.current;
      const ox = st.originX >= 0 ? st.originX : cssW / 2;
      const oy = st.originY >= 0 ? st.originY : cssH * 0.93;
      gl.uniform1f(locOriginX, ox);
      gl.uniform1f(locOriginY, oy);
      gl.uniform1f(locProgress, st.progress ?? 0);
      colorUniforms.forEach(([loc], idx) => {
        gl.uniform3f(
          loc,
          currColors[idx * 3] ?? 0,
          currColors[idx * 3 + 1] ?? 0,
          currColors[idx * 3 + 2] ?? 0
        );
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const stopLoop = () => {
      cancelAnimationFrame(rafId);
      rafId = 0;
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const elapsed = now - lastFrame;
      if (elapsed < frameInterval - 1) return;
      lastFrame = now - Math.min(Math.max(elapsed - frameInterval, 0), frameInterval);
      const dt = Math.min(now - lastTick, 50);
      lastTick = now;

      const k = 1 - Math.pow(0.9, dt / frameInterval);
      let dirty = false;
      for (let i = 0; i < currColors.length; i += 1) {
        const cur = currColors[i] ?? 0;
        const tgt = targetColors[i] ?? 0;
        if (Math.abs(tgt - cur) > 0.002) {
          currColors[i] = cur + (tgt - cur) * k;
          dirty = true;
        } else {
          currColors[i] = tgt;
        }
      }

      if (reducedMotion) {
        if (dirty) draw();
        return;
      }
      time += 0.0005 * dt;
      draw();
    };

    const syncPlayback = () => {
      if (visible && !document.hidden) {
        if (!rafId) {
          lastTick = lastFrame = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      } else {
        stopLoop();
        currColors.set(targetColors);
        draw();
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      cssW = Math.max(1, host.clientWidth);
      cssH = Math.max(1, host.clientHeight);
      const w = Math.round(cssW * dpr);
      const h = Math.round(cssH * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        draw();
      }
    };

    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(resize);
    });
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? false;
        syncPlayback();
      },
      { rootMargin: "160px" }
    );
    const mo = new MutationObserver(() => {
      readColors();
      if (!rafId) {
        currColors.set(targetColors);
        draw();
      }
    });

    host.append(canvas);
    resize();
    canvas.classList.replace("opacity-0", "opacity-100");
    ro.observe(host);
    io.observe(host);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "data-accent", "style"],
    });
    document.addEventListener("visibilitychange", syncPlayback);

    return () => {
      stopLoop();
      cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      document.removeEventListener("visibilitychange", syncPlayback);
      cleanupGl();
    };
  }, [link, reducedMotion]);

  return <div ref={hostRef} aria-hidden="true" className="absolute inset-0 bg-[var(--stage-base)]" />;
}

/* -------------------------------------------------------------------------- */
/*  Three.js MacBook Pro 3D Hardware + Streaks + Dynamic Velosig OS Screen    */
/* -------------------------------------------------------------------------- */

class SlabBuilder {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  indices: number[] = [];

  vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number
  ) {
    const len = Math.hypot(nx, ny, nz) || 1;
    this.positions.push(x, y, z);
    this.normals.push(nx / len, ny / len, nz / len);
    this.uvs.push(u, v);
    return this.positions.length / 3 - 1;
  }

  addSlab(opts: {
    width: number;
    depth: number;
    height: number;
    radius: number;
    bottomEdge: number;
    topEdge: number;
    x?: number;
    y?: number;
    z?: number;
    cornerSegments?: number;
    edgeSegments?: number;
  }) {
    const {
      width,
      depth,
      height,
      radius,
      bottomEdge,
      topEdge,
      x = 0,
      y = 0,
      z = 0,
      cornerSegments = 8,
      edgeSegments = 4,
    } = opts;
    const hw = width / 2;
    const hd = depth / 2;
    const profile: Array<{ inset: number; y: number }> = [];
    for (let i = 0; i <= edgeSegments; i += 1) {
      const a = (i / edgeSegments) * Math.PI * 0.5;
      profile.push({ inset: bottomEdge * (1 - Math.sin(a)), y: bottomEdge * (1 - Math.cos(a)) });
    }
    for (let i = 0; i <= edgeSegments; i += 1) {
      const a = (i / edgeSegments) * Math.PI * 0.5;
      profile.push({
        inset: topEdge * (1 - Math.cos(a)),
        y: height - topEdge + topEdge * Math.sin(a),
      });
    }

    const ringCount = 4 * (cornerSegments + 1);
    const signs: Array<[number, number]> = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ];

    const traceRing = (
      inset: number,
      cb: (px: number, pz: number, nx: number, nz: number) => void
    ) => {
      const r = Math.max(radius - inset, 1e-4);
      const ax = hw - inset - r;
      const az = hd - inset - r;
      signs.forEach(([sx, sz], cornerIdx) => {
        for (let i = 0; i <= cornerSegments; i += 1) {
          const a = (cornerIdx + i / cornerSegments) * Math.PI * 0.5;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          cb(sx * ax + ca * r, sz * az + sa * r, ca, sa);
        }
      });
    };

    const ringStarts: number[] = [];
    profile.forEach((pt, idx) => {
      const prev = profile[Math.max(idx - 1, 0)] ?? pt;
      const next = profile[Math.min(idx + 1, profile.length - 1)] ?? pt;
      const dy = next.y - prev.y;
      const din = next.inset - prev.inset;
      ringStarts.push(this.positions.length / 3);
      traceRing(pt.inset, (px, pz, nx, nz) => {
        this.vertex(x + px, y + pt.y, z + pz, nx * dy, din, nz * dy, px / width + 0.5, pz / depth + 0.5);
      });
    });

    for (let r = 0; r < ringStarts.length - 1; r += 1) {
      const r0 = ringStarts[r] ?? 0;
      const r1 = ringStarts[r + 1] ?? 0;
      for (let i = 0; i < ringCount; i += 1) {
        const next = (i + 1) % ringCount;
        this.indices.push(r0 + i, r1 + i, r0 + next);
        this.indices.push(r0 + next, r1 + i, r1 + next);
      }
    }

    const cap = (pt: { inset: number; y: number }, ny: number) => {
      const center = this.vertex(x, y + pt.y, z, 0, ny, 0, 0.5, 0.5);
      const start = this.positions.length / 3;
      traceRing(pt.inset, (px, pz) => {
        this.vertex(x + px, y + pt.y, z + pz, 0, ny, 0, px / width + 0.5, pz / depth + 0.5);
      });
      for (let i = 0; i < ringCount; i += 1) {
        const next = (i + 1) % ringCount;
        if (ny === 1) {
          this.indices.push(center, start + next, start + i);
        } else {
          this.indices.push(center, start + i, start + next);
        }
      }
    };

    if (profile[0]) cap(profile[0], -1);
    const last = profile[profile.length - 1];
    if (last) cap(last, 1);
    return this;
  }

  build() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geom.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    geom.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    geom.setIndex(this.indices);
    geom.computeBoundingSphere();
    return geom;
  }
}

function createRoundedPlateGeometry(width: number, depth: number, radius: number, segs = 10) {
  const pos: number[] = [0, 0, 0];
  const norm: number[] = [0, 1, 0];
  const uv: number[] = [0.5, 0.5];
  const idx: number[] = [];
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw, hd);
  const signs: Array<[number, number]> = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];

  signs.forEach(([sx, sz], cornerIdx) => {
    for (let i = 0; i <= segs; i += 1) {
      const a = (cornerIdx + i / segs) * Math.PI * 0.5;
      const px = sx * (hw - r) + Math.cos(a) * r;
      const pz = sz * (hd - r) + Math.sin(a) * r;
      pos.push(px, 0, pz);
      norm.push(0, 1, 0);
      uv.push(px / width + 0.5, pz / depth + 0.5);
    }
  });

  const ringCount = 4 * (segs + 1);
  for (let i = 0; i < ringCount; i += 1) {
    idx.push(0, 1 + ((i + 1) % ringCount), 1 + i);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geom.setIndex(idx);
  geom.computeBoundingSphere();
  return geom;
}

const MAC = {
  width: 3.126,
  depth: 2.062,
  baseHeight: 0.108,
  lidHeight: 0.042,
  cornerRadius: 0.115,
  hingeInset: 0.012,
  hingeLift: 0.016,
  glassInset: 0.01,
  bezel: 0.046,
};
const KEY_UNIT = 2.72 / 14.5;
const WELL = {
  width: 2.76,
  depth: 1.15,
  back: 0.12,
  inset: 0.02,
  radius: 0.055,
};
const DARK_FINISH = {
  body: 0x1a1c1f,
  pad: 0x191b1e,
  keys: 0x0a0a0c,
  well: 0x030304,
  legend: 0xffffff,
  legendOpacity: 0.3,
  roughness: 0.5,
  glare: 0.35,
  sheen: 1,
  mirror: 1,
};

const KEY_CHARS = (s: string): Array<[number, string]> => [...s].map((ch) => [1, ch]);
const KEY_ROWS: Array<Array<[number, string]>> = [
  [[1.5, "esc"], ...Array.from({ length: 12 }, (_, i): [number, string] => [1, `F${i + 1}`]), [1, ""]],
  [...KEY_CHARS("`1234567890-="), [1.5, "delete"]],
  [[1.5, "tab"], ...KEY_CHARS("QWERTYUIOP[]\\")],
  [[1.75, "caps lock"], ...KEY_CHARS("ASDFGHJKL;'"), [1.75, "return"]],
  [[2.25, "shift"], ...KEY_CHARS("ZXCVBNM,./"), [2.25, "shift"]],
  [
    [1, "fn"],
    [1, "control"],
    [1, "option"],
    [1.25, "command"],
    [5, ""],
    [1.25, "command"],
    [1, "option"],
  ],
];

const SHADOW_VERT = `
varying vec2 vPoint;
void main() {
  vPoint = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SHADOW_FRAG = `
uniform float uOpacity;
uniform float uSpread;
uniform float uRadius;
uniform vec2 uHalf;
varying vec2 vPoint;
void main() {
  vec2 q = abs(vPoint) - (uHalf - uRadius);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float shade = 1.0 - smoothstep(-0.14, uSpread, d);
  gl_FragColor = vec4(0.0, 0.0, 0.0, shade * shade * uOpacity);
}`;

const STREAK_VERT = `
attribute vec4 aSeed;
uniform float uTravel;
uniform float uLength;
uniform float uSize;
uniform float uTime;
uniform vec2 uAxis;
uniform vec2 uResolution;
varying vec2 vLocal;
varying float vSpan;
varying float vRadius;
varying float vFade;

const float NEAR = 1.6;
const float RANGE = 58.0;

void main() {
  float pace = 0.6 + aSeed.w * 0.8;
  float depth = NEAR + mod(aSeed.z * RANGE + uTravel * pace, RANGE);
  float trail = max(depth - uLength * pace, NEAR * 0.6);
  vec4 clipHead = projectionMatrix * vec4(aSeed.xy + uAxis * depth, -depth, 1.0);
  vec4 clipTail = projectionMatrix * vec4(aSeed.xy + uAxis * trail, -trail, 1.0);
  vec3 ndcHead = clipHead.xyz / clipHead.w;
  vec3 ndcTail = clipTail.xyz / clipTail.w;
  vec2 pixelHead = ndcHead.xy * uResolution * 0.5;
  vec2 pixelTail = ndcTail.xy * uResolution * 0.5;
  vec2 span = pixelHead - pixelTail;
  float extent = length(span);
  float reach = min(extent, uResolution.y * 0.3);
  vec2 along = extent > 0.001 ? span / extent : vec2(0.0, 1.0);
  vec2 across = vec2(-along.y, along.x);

  float radius = uSize * (0.5 + aSeed.w * 0.8) * clamp(9.0 / depth, 0.3, 1.3);
  float pad = radius * 2.6;
  float offset = mix(-pad, reach + pad, position.x);
  vec2 pixel = pixelHead - along * (reach - offset) + across * position.y * pad;
  float share = clamp(offset / max(reach, 0.001), 0.0, 1.0);
  gl_Position = vec4(pixel / (uResolution * 0.5), mix(ndcTail.z, ndcHead.z, share), 1.0);

  vLocal = vec2(offset, position.y * pad);
  vSpan = reach;
  vRadius = radius;
  float twinkle = 0.86 + 0.14 * sin(uTime * (1.1 + aSeed.w * 2.0) + aSeed.z * 40.0);
  vFade = smoothstep(NEAR, NEAR + 3.0, depth) * (1.0 - smoothstep(RANGE * 0.42, RANGE * 0.9, depth)) * twinkle;
}`;

const STREAK_FRAG = `
uniform float uOpacity;
uniform vec3 uCore;
uniform vec3 uTint;
uniform vec3 uWarm;
varying vec2 vLocal;
varying float vSpan;
varying float vRadius;
varying float vFade;

void main() {
  float t = clamp(vLocal.x / max(vSpan, 0.001), 0.0, 1.0);
  float stretched = smoothstep(0.0, vRadius * 3.0, vSpan);
  float width = vRadius * mix(1.0, mix(0.2, 1.0, pow(t, 0.7)), stretched);
  float beyond = vLocal.x - clamp(vLocal.x, 0.0, vSpan);
  float d = length(vec2(beyond, vLocal.y)) / width;
  float core = exp(-d * d * 2.4);
  float halo = exp(-d * d * 0.42);
  float lead = mix(1.0, pow(t, 1.7), stretched);
  float side = clamp(vLocal.y / width, -1.6, 1.6);
  vec3 fringe = mix(uTint, uWarm, smoothstep(-0.5, 1.4, side) * 0.55);
  float glow = halo * 0.5 + core * 1.15;
  vec3 tone = (fringe * halo * 0.5 + mix(fringe, uCore, 0.8) * core * 1.15) / max(glow, 0.0001);
  float alpha = glow * lead * vFade * uOpacity;
  gl_FragColor = vec4(tone * alpha, alpha);
}`;

const SCREEN_SIZE = { width: 1550, height: 1000 };
const WINDOW_RECT = { x: 262, y: 148, width: 1026, height: 644, radius: 26 };
const VELOSIG_CARDS = [
  {
    day: "Live",
    time: "2m ago",
    title: "r/SaaS — Pricing complaint",
    status: "94/100",
    lines: ["Competitor post engager verified via", "/team page + MX check (Priya Nair)"],
  },
  {
    day: "Live",
    time: "6m ago",
    title: "X Thread — Cold email burn",
    status: "Drafting",
    lines: ["90/10 value-first reply drafted in your", "voice; awaiting human approval"],
  },
  {
    day: "Today",
    time: "18m ago",
    title: "GitHub — Self-host migration",
    status: "Alerted",
    lines: ["Slack & Telegram webhook fired with", "verified founder domain & bio"],
  },
  {
    day: "Today",
    time: "41m ago",
    title: "HN — Ask HN: Intent radar",
    status: "Queued",
    lines: ["Waiting for Step 2 Smartlead & HubSpot", "1-click sync confirmation"],
  },
];

const VELOSIG_METRICS = [
  { value: "98.4", unit: "%", lines: ["MX & disposable email", "verification accuracy"] },
  { value: "4.2", unit: "min", lines: ["Median speed-to-lead", "Slack alert latency"] },
  { value: "90/10", unit: "mode", lines: ["Subreddit-safe drafts", "zero auto-spam"] },
];

function lerpRgb(a: number[], b: number[], t: number) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function rgbaStr(c: number[], alpha = 1) {
  return `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])} / ${alpha})`;
}

function paintVelosigScreen(
  canvas: HTMLCanvasElement,
  palette: { accent: number[]; base: number[]; mid: number[]; glow: number[]; haze: number[] },
  fontFamily: string
): [number, number, number] {
  const ctx = canvas.getContext("2d");
  if (!ctx) return [82, 229, 171];
  const scale = canvas.width / SCREEN_SIZE.width;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  const { width, height } = SCREEN_SIZE;
  const warmTop = [244, 196, 164];
  const warmMid = [214, 148, 126];
  const warmDeep = [84, 46, 54];
  const white = [255, 255, 255];
  const black = [0, 0, 0];

  // Wallpaper backdrop (emerald-jade aurora horizon)
  const sky = ctx.createLinearGradient(0, 0, 0, 0.66 * height);
  sky.addColorStop(0, rgbaStr(lerpRgb(palette.base, palette.mid, 0.45)));
  sky.addColorStop(0.52, rgbaStr(lerpRgb(palette.mid, palette.glow, 0.45)));
  sky.addColorStop(0.86, rgbaStr(lerpRgb(lerpRgb(palette.mid, palette.glow, 0.45), lerpRgb(palette.haze, warmTop, 0.62), 0.62)));
  sky.addColorStop(1, rgbaStr(lerpRgb(palette.haze, warmTop, 0.62)));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const sun = ctx.createRadialGradient(0.6 * width, 0.64 * height, 0, 0.6 * width, 0.64 * height, 0.52 * width);
  sun.addColorStop(0, rgbaStr(warmTop, 0.7));
  sun.addColorStop(0.3, rgbaStr(warmTop, 0.26));
  sun.addColorStop(1, rgbaStr(warmTop, 0));
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, width, 0.7 * height);

  // Foreground terrain silhouettes
  const ridge = ctx.createLinearGradient(0.62 * width, 0.5 * height, 0.98 * width, 0.94 * height);
  ridge.addColorStop(0, rgbaStr(lerpRgb(warmMid, palette.haze, 0.25)));
  ridge.addColorStop(0.45, rgbaStr(warmMid));
  ridge.addColorStop(1, rgbaStr(lerpRgb(warmMid, warmDeep, 0.72)));
  ctx.fillStyle = ridge;
  ctx.beginPath();
  ctx.moveTo(width, 0.455 * height);
  ctx.bezierCurveTo(0.9 * width, 0.49 * height, 0.79 * width, 0.6 * height, 0.66 * width, 0.735 * height);
  ctx.bezierCurveTo(0.61 * width, 0.79 * height, 0.58 * width, 0.84 * height, 0.6 * width, 0.88 * height);
  ctx.bezierCurveTo(0.72 * width, 0.93 * height, 0.88 * width, 0.9 * height, width, 0.93 * height);
  ctx.closePath();
  ctx.fill();

  const vig = ctx.createLinearGradient(0, 0, 0, height);
  vig.addColorStop(0, rgbaStr(black, 0.3));
  vig.addColorStop(0.4, rgbaStr(black, 0));
  vig.addColorStop(1, rgbaStr(black, 0.24));
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // Blurred window backdrop
  const { x: wx, y: wy, width: ww, height: wh, radius: wr } = WINDOW_RECT;
  const accent = lerpRgb(palette.accent, white, 0.12);
  ctx.save();
  ctx.shadowColor = rgbaStr(black, 0.5);
  ctx.shadowBlur = 80;
  ctx.shadowOffsetY = 36;
  ctx.fillStyle = rgbaStr(black, 0.65);
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, wr);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, wr);
  ctx.clip();
  ctx.fillStyle = rgbaStr(lerpRgb([14, 17, 16], palette.base, 0.35), 0.92);
  ctx.fillRect(wx, wy, ww, wh);
  ctx.fillStyle = rgbaStr(black, 0.22);
  ctx.fillRect(wx, wy, 76, wh);
  ctx.restore();

  ctx.strokeStyle = rgbaStr(white, 0.11);
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(wx + 0.6, wy + 0.6, ww - 1.2, wh - 1.2, wr);
  ctx.stroke();

  // Sidebar Velosig ring icon + nav glyphs
  const rx = wx + 38;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = rgbaStr(white, 0.92);
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(rx, wy + 46, 11, 0.08 * Math.PI, 1.72 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = rgbaStr(accent);
  ctx.beginPath();
  ctx.arc(rx + 7.5, wy + 46, 3.4, 0, 2 * Math.PI);
  ctx.fill();

  for (let i = 0; i < 4; i += 1) {
    const ny = wy + 132 + 58 * i;
    if (i === 0) {
      ctx.fillStyle = rgbaStr(accent, 0.16);
      ctx.beginPath();
      ctx.roundRect(rx - 21, ny - 21, 42, 42, 13);
      ctx.fill();
    }
    ctx.strokeStyle = i === 0 ? rgbaStr(accent) : rgbaStr(white, 0.42);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rx, ny, 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  const drawText = (
    text: string,
    tx: number,
    ty: number,
    opts: { size: number; weight?: number; color: string; align?: CanvasTextAlign }
  ) => {
    ctx.font = `${opts.weight ?? 400} ${opts.size}px ${fontFamily}`;
    ctx.textAlign = opts.align ?? "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = opts.color;
    ctx.fillText(text, tx, ty);
    return ctx.measureText(text).width;
  };

  const cx = wx + 112;
  const w1 = drawText("Good evening, ", cx, wy + 68, {
    size: 31,
    weight: 500,
    color: rgbaStr(white, 0.94),
  });
  drawText("Sravesh", cx + w1, wy + 68, {
    size: 31,
    weight: 500,
    color: rgbaStr(accent),
  });
  ctx.fillStyle = rgbaStr(accent);
  ctx.beginPath();
  ctx.roundRect(cx, wy + 86, 2.5, 15, 1.25);
  ctx.fill();
  drawText("4 high-intent buyers ready for review", cx + 12, wy + 98.5, {
    size: 13.5,
    color: rgbaStr(white, 0.52),
  });

  // Feed cards
  const feedTop = wy + 128;
  VELOSIG_CARDS.forEach((card, i) => {
    const cy = feedTop + 104 * i;
    const isActive = i === 1;
    const alpha = i === 3 ? 0.42 : 1;
    if (isActive) {
      ctx.fillStyle = rgbaStr(white, 0.075);
      ctx.beginPath();
      ctx.roundRect(cx - 14, cy, 628, 98, 18);
      ctx.fill();
      ctx.strokeStyle = rgbaStr(white, 0.07);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cx - 13.5, cy + 0.5, 627, 97, 18);
      ctx.stroke();
    }
    drawText(card.day, cx + 6, cy + 36, { size: 12.5, weight: 500, color: rgbaStr(white, 0.62 * alpha) });
    drawText(card.time, cx + 6, cy + 55, { size: 12, color: rgbaStr(white, 0.36 * alpha) });
    ctx.fillStyle = card.status === "Queued" ? rgbaStr(white, 0.22 * alpha) : rgbaStr(accent, 0.9 * alpha);
    ctx.beginPath();
    ctx.arc(cx + 108, cy + 32, 3.5, 0, Math.PI * 2);
    ctx.fill();

    const ox = cx + 134;
    ctx.fillStyle = rgbaStr(white, 0.16 * alpha);
    ctx.beginPath();
    ctx.roundRect(ox, cy + 22, 2, 20, 1);
    ctx.fill();
    const tw = drawText(card.title, ox + 12, cy + 38, {
      size: 16.5,
      weight: 500,
      color: rgbaStr(white, 0.93 * alpha),
    });
    drawText(card.status, ox + 24 + tw, cy + 38, {
      size: 13,
      weight: 500,
      color: card.status === "Queued" ? rgbaStr(white, 0.4 * alpha) : rgbaStr(accent, 0.95 * alpha),
    });
    card.lines.forEach((ln, li) => {
      drawText(ln, ox + 12, cy + 60 + 18 * li, { size: 13, color: rgbaStr(white, 0.46 * alpha) });
    });
  });

  // Bottom prompt bar inside window
  const barY = wy + wh - 76;
  ctx.fillStyle = rgbaStr(white, 0.07);
  ctx.beginPath();
  ctx.roundRect(cx - 14, barY, 628, 50, 25);
  ctx.fill();
  ctx.strokeStyle = rgbaStr(white, 0.09);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(cx - 13.5, barY + 0.5, 627, 49, 24.5);
  ctx.stroke();
  drawText("Ask Velosig to scan, verify or draft 90/10 replies", cx + 10, barY + 30, {
    size: 14.5,
    color: rgbaStr(white, 0.42),
  });
  ctx.fillStyle = rgbaStr(accent);
  ctx.beginPath();
  ctx.arc(cx + 628 - 39, barY + 25, 16, 0, Math.PI * 2);
  ctx.fill();

  // Right metrics cards
  const mx = wx + ww - 250;
  VELOSIG_METRICS.forEach((m, i) => {
    const my = feedTop + 162 * i;
    ctx.fillStyle = rgbaStr(white, 0.052);
    ctx.beginPath();
    ctx.roundRect(mx, my, 224, 150, 18);
    ctx.fill();
    const vw = drawText(m.value, mx + 20, my + 46, { size: 30, weight: 500, color: rgbaStr(white, 0.94) });
    drawText(m.unit, mx + 27 + vw, my + 46, { size: 14.5, color: rgbaStr(white, 0.62) });
    m.lines.forEach((ln, li) => {
      drawText(ln, mx + 20, my + 70 + 17 * li, { size: 12.5, color: rgbaStr(white, 0.42) });
    });
    const gx = mx + 20;
    const gy = my + 130;
    if (i === 0) {
      [0.35, 0.5, 0.42, 0.7, 0.58, 0.82, 0.66, 1, 0.9, 0.74, 0.5, 0.86].forEach((bar, bi) => {
        ctx.fillStyle = bi > 8 ? rgbaStr(white, 0.14) : rgbaStr(accent, 0.35 + 0.6 * bar);
        ctx.beginPath();
        ctx.roundRect(gx + 15.6 * bi, gy - 30 * bar, 9, 30 * bar, 3);
        ctx.fill();
      });
    } else if (i === 1) {
      const pts = [0.2, 0.32, 0.26, 0.5, 0.44, 0.68, 0.6, 0.92];
      ctx.strokeStyle = rgbaStr(accent, 0.95);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      pts.forEach((pt, pi) => {
        const px = gx + (pi / (pts.length - 1)) * 184;
        const py = gy - 30 * pt;
        if (pi === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    } else {
      for (let ai = 0; ai < 6; ai += 1) {
        ctx.fillStyle = rgbaStr(lerpRgb(palette.accent, warmMid, ai / 5), 0.9);
        ctx.beginPath();
        ctx.arc(gx + 13 + 21 * ai, gy - 13, 13, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });

  // Dock bar
  const dockY = height - 58;
  ctx.fillStyle = rgbaStr(lerpRgb([10, 11, 12], palette.base, 0.4), 0.62);
  ctx.fillRect(0, dockY, width, 58);
  ctx.fillStyle = rgbaStr(white, 0.06);
  ctx.fillRect(0, dockY, width, 1);
  const dockStart = width / 2 - 145.5;
  for (let i = 0; i < 6; i += 1) {
    const dx = dockStart + 51 * i;
    ctx.fillStyle = i === 3 ? rgbaStr(accent) : rgbaStr(white, 0.1);
    ctx.beginPath();
    ctx.roundRect(dx, dockY + 11, 36, 36, 10);
    ctx.fill();
  }
  drawText("Velosig Radar", 30, dockY + 26, { size: 12.5, weight: 500, color: rgbaStr(white, 0.86) });
  drawText("Live Signals", 30, dockY + 43, { size: 12.5, weight: 500, color: rgbaStr(white, 0.5) });
  drawText("Live", width - 30, dockY + 26, { size: 12.5, weight: 500, color: rgbaStr(white, 0.86), align: "right" });
  drawText("90/10 Mode", width - 30, dockY + 43, { size: 12.5, weight: 500, color: rgbaStr(white, 0.5), align: "right" });

  return [accent[0], accent[1], accent[2]];
}

let ltcReady = false;

export function MacBook3DStage({
  sectionRef,
  link,
  mode,
  reducedMotion,
}: {
  sectionRef: React.RefObject<HTMLElement | null>;
  link: React.MutableRefObject<StageLinkState>;
  mode: "open" | "close";
  reducedMotion: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const section = sectionRef.current;
    if (!host || !section) return;

    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      depth: true,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    });
    if (!gl) {
      section.dataset.scene = "unavailable";
      return;
    }

    const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
    if (!ltcReady) {
      RectAreaLightUniformsLib.init();
      ltcReady = true;
    }
    renderer.setClearColor(0, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    canvas.className = "absolute inset-0 size-full opacity-0 transition-opacity duration-1000";
    canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 240);

    const screenCanvas = document.createElement("canvas");
    const scaleFactor = host.clientWidth < 640 ? 1 : 1.4;
    screenCanvas.width = Math.round(SCREEN_SIZE.width * scaleFactor);
    screenCanvas.height = Math.round(SCREEN_SIZE.height * scaleFactor);
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    screenTex.minFilter = THREE.LinearMipmapLinearFilter;
    screenTex.generateMipmaps = true;

    // Build procedural MacBook Pro
    const disposablesGeom: THREE.BufferGeometry[] = [];
    const disposablesMat: THREE.Material[] = [];
    const trackG = <T extends THREE.BufferGeometry>(g: T) => (disposablesGeom.push(g), g);
    const trackM = <T extends THREE.Material>(m: T) => (disposablesMat.push(m), m);

    const lidInverse = new THREE.Matrix4();
    const displayCenterZ = (MAC.depth - MAC.hingeInset) / 2;
    const displayRect = new THREE.Vector4(
      0,
      displayCenterZ,
      (MAC.width - 2 * MAC.bezel) / 2,
      (MAC.depth - MAC.hingeInset - 2 * MAC.bezel) / 2
    );

    const addMirrorReflection = (mat: THREE.MeshStandardMaterial, strength: number) => {
      const mirrorVec = new THREE.Vector4(0.4 * strength, 2.4, 1.9, 0.7);
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uScreenMap = { value: screenTex };
        shader.uniforms.uLidInverse = { value: lidInverse };
        shader.uniforms.uDisplayRect = { value: displayRect };
        shader.uniforms.uMirror = { value: mirrorVec };
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vMirrorPosition;")
          .replace(
            "#include <project_vertex>",
            "#include <project_vertex>\nvMirrorPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;"
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
varying vec3 vMirrorPosition;
uniform sampler2D uScreenMap;
uniform mat4 uLidInverse;
uniform vec4 uDisplayRect;
uniform vec4 uMirror;`
          )
          .replace(
            "#include <emissivemap_fragment>",
            `#include <emissivemap_fragment>
{
  vec3 surface = inverseTransformDirection(normal, viewMatrix);
  vec3 gaze = normalize(vMirrorPosition - cameraPosition);
  vec3 bounce = reflect(gaze, surface);
  vec3 from = (uLidInverse * vec4(vMirrorPosition, 1.0)).xyz;
  vec3 along = (uLidInverse * vec4(bounce, 0.0)).xyz;
  if (along.y > 0.0001 && from.y < 0.0) {
    float reach = -from.y / along.y;
    vec2 hit = (from.xz + along.xz * reach - uDisplayRect.xy) / uDisplayRect.zw;
    vec2 edge = smoothstep(vec2(1.04), vec2(0.8), abs(hit));
    float inside = edge.x * edge.y;
    if (inside > 0.0) {
      float soft = uMirror.y + reach * uMirror.z + roughnessFactor * 3.0;
      vec3 image = textureLod(uScreenMap, hit * 0.5 + 0.5, soft).rgb;
      float grazing = pow(1.0 - max(dot(-gaze, surface), 0.0), 2.4);
      float amount = uMirror.x * mix(0.1, 1.0, grazing) * inside;
      totalEmissiveRadiance += image * amount / (1.0 + reach * reach * uMirror.w);
    }
  }
}`
          );
      };
      return mat;
    };

    const bodyMat = trackM(
      addMirrorReflection(
        new THREE.MeshStandardMaterial({
          color: DARK_FINISH.body,
          metalness: 0.78,
          roughness: DARK_FINISH.roughness,
        }),
        1
      )
    );
    const keyMat = trackM(
      addMirrorReflection(
        new THREE.MeshStandardMaterial({
          color: DARK_FINISH.keys,
          metalness: 0,
          roughness: 0.58,
        }),
        0.7
      )
    );
    const wellMat = trackM(
      new THREE.MeshStandardMaterial({
        color: DARK_FINISH.well,
        metalness: 0,
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -8,
      })
    );
    const glassMat = trackM(
      new THREE.MeshStandardMaterial({
        color: 0x020203,
        metalness: 0,
        roughness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -8,
      })
    );
    const padMat = trackM(
      addMirrorReflection(
        new THREE.MeshStandardMaterial({
          color: DARK_FINISH.pad,
          metalness: 0.7,
          roughness: 0.4,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -16,
        }),
        1.15
      )
    );
    const camMat = trackM(
      new THREE.MeshStandardMaterial({
        color: 0x0b0f18,
        metalness: 0.4,
        roughness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -24,
      })
    );
    const screenMat = trackM(
      new THREE.MeshStandardMaterial({
        color: 0,
        metalness: 0,
        roughness: 0.16,
        emissive: 0xffffff,
        emissiveMap: screenTex,
        emissiveIntensity: 1,
        envMapIntensity: DARK_FINISH.glare,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -16,
      })
    );

    const group = new THREE.Group();
    const baseMesh = new THREE.Mesh(
      trackG(
        new SlabBuilder()
          .addSlab({
            width: MAC.width,
            depth: MAC.depth,
            height: MAC.baseHeight,
            radius: MAC.cornerRadius,
            bottomEdge: 0.038,
            topEdge: 0.005,
            cornerSegments: 14,
            edgeSegments: 6,
          })
          .build()
      ),
      bodyMat
    );
    group.add(baseMesh);

    const wellCenterZ = -MAC.depth / 2 + WELL.back + WELL.depth / 2;
    const wellMesh = new THREE.Mesh(
      trackG(createRoundedPlateGeometry(WELL.width, WELL.depth, WELL.radius)),
      wellMat
    );
    wellMesh.position.set(0, MAC.baseHeight + 5e-4, wellCenterZ);
    group.add(wellMesh);

    // Keycaps
    const keys: Array<{ x: number; z: number; width: number; depth: number; label: string }> = [];
    const keyStartX = -(14.5 * KEY_UNIT) / 2;
    const keyStartZ = -MAC.depth / 2 + WELL.back + WELL.inset;
    const arrowH = (0.159 - 0.018) / 2;
    KEY_ROWS.forEach((row, rowIdx) => {
      const z = keyStartZ + 0.185 * (rowIdx + 0.5);
      let x = keyStartX;
      row.forEach(([units, label]) => {
        const w = units * KEY_UNIT;
        keys.push({ x: x + w / 2, z, width: w - 0.026, depth: 0.159, label });
        x += w;
      });
      if (rowIdx === KEY_ROWS.length - 1) {
        const downZ = z + 0.0795 - arrowH / 2;
        const upZ = z - 0.0795 + arrowH / 2;
        const aw = KEY_UNIT - 0.026;
        keys.push({ x: x + KEY_UNIT * 0.5, z: downZ, width: aw, depth: arrowH, label: "left" });
        keys.push({ x: x + KEY_UNIT * 1.5, z: upZ, width: aw, depth: arrowH, label: "up" });
        keys.push({ x: x + KEY_UNIT * 1.5, z: downZ, width: aw, depth: arrowH, label: "down" });
        keys.push({ x: x + KEY_UNIT * 2.5, z: downZ, width: aw, depth: arrowH, label: "right" });
      }
    });

    const keyBuilder = new SlabBuilder();
    keys.forEach((k) => {
      keyBuilder.addSlab({
        width: k.width,
        depth: k.depth,
        height: 0.012,
        radius: 0.022,
        bottomEdge: 2e-4,
        topEdge: 0.0035,
        x: k.x,
        y: MAC.baseHeight + 5e-4,
        z: k.z,
        cornerSegments: 3,
        edgeSegments: 2,
      });
    });
    group.add(new THREE.Mesh(trackG(keyBuilder.build()), keyMat));

    // Key legends canvas
    const legendCanvas = document.createElement("canvas");
    legendCanvas.width = Math.round(760 * WELL.width);
    legendCanvas.height = Math.round(760 * WELL.depth);
    const legendTex = new THREE.CanvasTexture(legendCanvas);
    legendTex.colorSpace = THREE.SRGBColorSpace;
    legendTex.flipY = false;
    legendTex.minFilter = THREE.LinearMipmapLinearFilter;
    legendTex.generateMipmaps = true;
    legendTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const legendMat = trackM(
      new THREE.MeshBasicMaterial({
        map: legendTex,
        transparent: true,
        opacity: DARK_FINISH.legendOpacity,
        depthWrite: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -16,
      })
    );
    const legendMesh = new THREE.Mesh(
      trackG(createRoundedPlateGeometry(WELL.width, WELL.depth, WELL.radius)),
      legendMat
    );
    legendMesh.position.set(0, MAC.baseHeight + 0.012 + 0.0011, wellCenterZ);
    legendMesh.renderOrder = 2;
    group.add(legendMesh);

    const paintLegends = (fontFamily: string) => {
      const lctx = legendCanvas.getContext("2d");
      if (!lctx) return;
      const sc = legendCanvas.width / WELL.width;
      const halfW = WELL.width / 2;
      const zOrigin = wellCenterZ - WELL.depth / 2;
      const arrows: Record<string, number> = {
        left: Math.PI,
        up: -Math.PI / 2,
        down: Math.PI / 2,
        right: 0,
      };
      lctx.clearRect(0, 0, legendCanvas.width, legendCanvas.height);
      lctx.fillStyle = "#ffffff";
      lctx.textBaseline = "alphabetic";
      keys.forEach((k) => {
        if (!k.label) return;
        const kx = (k.x + halfW) * sc;
        const kz = (k.z - zOrigin) * sc;
        const kw = k.width * sc;
        const kd = k.depth * sc;
        const arrowRot = arrows[k.label];
        if (arrowRot !== undefined) {
          const s = 0.2 * Math.min(kw, kd);
          lctx.save();
          lctx.translate(kx, kz);
          lctx.rotate(arrowRot);
          lctx.beginPath();
          lctx.moveTo(s, 0);
          lctx.lineTo(-0.7 * s, -0.85 * s);
          lctx.lineTo(-0.7 * s, 0.85 * s);
          lctx.closePath();
          lctx.fill();
          lctx.restore();
          return;
        }
        if (k.label.length === 1) {
          lctx.font = `500 ${0.36 * kd}px ${fontFamily}`;
          lctx.textAlign = "center";
          lctx.fillText(k.label, kx, kz + 0.13 * kd);
          return;
        }
        const isFn = /^F\d+$/.test(k.label);
        lctx.font = `500 ${kd * (isFn ? 0.2 : 0.19)}px ${fontFamily}`;
        if (isFn) {
          lctx.textAlign = "center";
          lctx.fillText(k.label, kx, kz + 0.34 * kd);
          return;
        }
        const pad = 0.15 * kd;
        lctx.textAlign = k.x < 0 ? "left" : "right";
        lctx.fillText(k.label, k.x < 0 ? kx - kw / 2 + pad : kx + kw / 2 - pad, kz + 0.34 * kd);
      });
      legendTex.needsUpdate = true;
    };

    // Trackpad
    const padZ = MAC.depth / 2 - 0.06 - 0.35;
    const padWell = new THREE.Mesh(trackG(createRoundedPlateGeometry(1.3, 0.7, 0.05)), wellMat);
    padWell.position.set(0, MAC.baseHeight + 4e-4, padZ);
    group.add(padWell);
    const padMesh = new THREE.Mesh(trackG(createRoundedPlateGeometry(1.292, 0.692, 0.046)), padMat);
    padMesh.position.set(0, MAC.baseHeight + 8e-4, padZ);
    group.add(padMesh);

    // Hinge
    const hingePos = new THREE.Vector3(0, MAC.baseHeight + MAC.hingeLift, -MAC.depth / 2 + MAC.hingeInset);
    const hingeCyl = new THREE.Mesh(
      trackG(new THREE.CylinderGeometry(0.03, 0.03, MAC.width - 0.5, 28, 1)),
      wellMat
    );
    hingeCyl.rotation.z = Math.PI / 2;
    hingeCyl.position.set(0, hingePos.y - 0.006, hingePos.z + 0.006);
    group.add(hingeCyl);

    // Lid
    const lidDepth = MAC.depth - MAC.hingeInset;
    const lidGroup = new THREE.Group();
    lidGroup.position.copy(hingePos);
    group.add(lidGroup);

    const lidSlab = new THREE.Mesh(
      trackG(
        new SlabBuilder()
          .addSlab({
            width: MAC.width,
            depth: lidDepth,
            height: MAC.lidHeight,
            radius: MAC.cornerRadius,
            bottomEdge: 0.004,
            topEdge: 0.016,
            z: lidDepth / 2,
            cornerSegments: 14,
            edgeSegments: 6,
          })
          .build()
      ),
      bodyMat
    );
    lidGroup.add(lidSlab);

    const glassPlate = new THREE.Mesh(
      trackG(
        createRoundedPlateGeometry(
          MAC.width - 2 * MAC.glassInset,
          lidDepth - 2 * MAC.glassInset,
          MAC.cornerRadius - MAC.glassInset,
          16
        )
      ),
      glassMat
    );
    glassPlate.rotation.z = Math.PI;
    glassPlate.position.set(0, -4e-4, lidDepth / 2);
    lidGroup.add(glassPlate);

    const dispW = MAC.width - 2 * MAC.bezel;
    const dispH = lidDepth - 2 * MAC.bezel;
    const screenGeom = trackG(createRoundedPlateGeometry(dispW, dispH, MAC.cornerRadius - MAC.bezel, 16));
    const uvAttr = screenGeom.getAttribute("uv");
    for (let i = 0; i < uvAttr.count; i += 1) {
      uvAttr.setX(i, 1 - uvAttr.getX(i));
    }
    const screenMesh = new THREE.Mesh(screenGeom, screenMat);
    screenMesh.rotation.z = Math.PI;
    screenMesh.position.set(0, -9e-4, displayCenterZ);
    lidGroup.add(screenMesh);

    const camMesh = new THREE.Mesh(trackG(new THREE.CircleGeometry(0.009, 24)), camMat);
    camMesh.rotation.x = Math.PI / 2;
    camMesh.position.set(0, -0.0012, lidDepth - MAC.bezel / 2);
    lidGroup.add(camMesh);

    const rectLight = new THREE.RectAreaLight(0xffffff, 1, dispW, dispH);
    rectLight.position.set(0, -0.004, displayCenterZ);
    rectLight.rotation.x = -Math.PI / 2;
    lidGroup.add(rectLight);

    const shadowMat = trackM(
      new THREE.ShaderMaterial({
        vertexShader: SHADOW_VERT,
        fragmentShader: SHADOW_FRAG,
        uniforms: {
          uOpacity: { value: 0 },
          uSpread: { value: 0.85 },
          uRadius: { value: MAC.cornerRadius },
          uHalf: { value: new THREE.Vector2(MAC.width / 2, MAC.depth / 2) },
        },
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const shadowMesh = new THREE.Mesh(
      trackG(createRoundedPlateGeometry(MAC.width + 2.2, MAC.depth + 2.2, 1.1)),
      shadowMat
    );
    shadowMesh.position.y = 5e-4;
    shadowMesh.renderOrder = -1;

    scene.add(group);
    scene.add(shadowMesh);

    // Light streaks
    let rngState = 71;
    const rand = () => ((rngState = (1664525 * rngState + 0x3c6ef35f) % 0x100000000) / 0x100000000);
    const seeds = new Float32Array(560);
    for (let i = 0; i < 140; i += 1) {
      let sx = 0;
      let sy = 0;
      for (let attempt = 0; attempt < 24; attempt += 1) {
        sx = (2 * rand() - 1) * 9;
        sy = (2 * rand() - 1) * 5.4;
        if (Math.abs(sx) > 1.8 || sy > 1.25) break;
      }
      seeds[4 * i] = sx;
      seeds[4 * i + 1] = sy;
      seeds[4 * i + 2] = rand();
      seeds[4 * i + 3] = rand();
    }
    const streakGeom = new THREE.InstancedBufferGeometry();
    streakGeom.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)
    );
    streakGeom.setIndex([0, 1, 2, 0, 2, 3]);
    streakGeom.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
    streakGeom.instanceCount = 140;

    const streakMat = new THREE.ShaderMaterial({
      vertexShader: STREAK_VERT,
      fragmentShader: STREAK_FRAG,
      uniforms: {
        uTravel: { value: 0 },
        uLength: { value: 0 },
        uSize: { value: 4.4 },
        uOpacity: { value: 0 },
        uTime: { value: 0 },
        uAxis: { value: new THREE.Vector2(0, 0) },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uCore: { value: new THREE.Color(1, 1, 1) },
        uTint: { value: new THREE.Color(0.4, 0.9, 0.7) },
        uWarm: { value: new THREE.Color(1, 0.8, 0.62) },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      premultipliedAlpha: true,
      toneMapped: false,
    });
    const streakMesh = new THREE.Mesh(streakGeom, streakMat);
    streakMesh.frustumCulled = false;
    streakMesh.renderOrder = 10;
    scene.add(streakMesh);

    // Environment & dynamic styling
    let envTex: THREE.Texture | null = null;
    let dirty = true;

    const readStageColor = (cssVar: string, srgb = false) => {
      const rgb = [0, 0, 0];
      cssColorToRgb(getComputedStyle(host).getPropertyValue(cssVar) || "#52e5ab", rgb, 0);
      const col = new THREE.Color();
      if (srgb) col.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
      else col.setRGB(rgb[0], rgb[1], rgb[2]);
      return col;
    };

    const refreshTextures = () => {
      const cs = getComputedStyle(host);
      const fontFamily = getComputedStyle(document.body).fontFamily || "Geist, system-ui, sans-serif";
      const to255 = (cssVar: string) => {
        const rgb = [0, 0, 0];
        cssColorToRgb(cs.getPropertyValue(cssVar) || "#030605", rgb, 0);
        return [Math.round(rgb[0] * 255), Math.round(rgb[1] * 255), Math.round(rgb[2] * 255)];
      };
      const avg = paintVelosigScreen(
        screenCanvas,
        {
          accent: to255("--night-accent"),
          base: to255("--night-base"),
          mid: to255("--night-mid"),
          glow: to255("--night-glow"),
          haze: to255("--night-haze"),
        },
        fontFamily
      );
      screenTex.needsUpdate = true;
      paintLegends(fontFamily);
      rectLight.color.setRGB(avg[0] / 255, avg[1] / 255, avg[2] / 255, THREE.SRGBColorSpace);

      const hazeCol = readStageColor("--stage-haze", true);
      const glowCol = readStageColor("--stage-glow", true);
      envTex?.dispose();
      const envScene = new THREE.Scene();
      const envCleanup: Array<{ dispose: () => void }> = [];
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(60, 32, 16),
        new THREE.MeshBasicMaterial({
          color: hazeCol.clone().multiplyScalar(0.035),
          side: THREE.BackSide,
        })
      );
      envScene.add(sphere);
      envCleanup.push(sphere.geometry, sphere.material);
      const lights: Array<{ pos: [number, number, number]; size: [number, number]; col: THREE.Color; power: number }> = [
        { pos: [0, 34, -8], size: [70, 46], col: hazeCol, power: 1.5 },
        { pos: [0, 16, -44], size: [90, 30], col: glowCol, power: 2.4 },
        { pos: [-42, 8, 6], size: [26, 34], col: hazeCol, power: 0.9 },
        { pos: [42, 8, 6], size: [26, 34], col: hazeCol, power: 0.9 },
        { pos: [0, 10, 46], size: [60, 20], col: hazeCol, power: 0.35 },
      ];
      lights.forEach(({ pos, size, col, power }) => {
        const panel = new THREE.Mesh(
          new THREE.PlaneGeometry(size[0], size[1]),
          new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(power), toneMapped: false })
        );
        panel.position.set(pos[0], pos[1], pos[2]);
        panel.lookAt(0, 0, 0);
        envScene.add(panel);
        envCleanup.push(panel.geometry, panel.material);
      });
      const pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(envScene, 0.05).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.5;
      pmrem.dispose();
      envCleanup.forEach((d) => d.dispose());

      const streakCol = readStageColor("--stage-streak");
      const coreCol = readStageColor("--stage-core");
      (streakMat.uniforms.uCore.value as THREE.Color).copy(coreCol);
      (streakMat.uniforms.uTint.value as THREE.Color).copy(streakCol);
      (streakMat.uniforms.uWarm.value as THREE.Color).setRGB(1, 0.8, 0.62);
      dirty = true;
    };

    const deg = (d: number) => (d * Math.PI) / 180;
    const clamp = (v: number, min = 0, max = 1) => Math.min(Math.max(v, min), max);
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const smoothstep = (e0: number, e1: number, x: number) => {
      const t = clamp((x - e0) / (e1 - e0));
      return t * t * (3 - 2 * t);
    };

    const pivot = new THREE.Vector3(0, MAC.baseHeight, -MAC.depth / 2);
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const lidTopLocal = new THREE.Vector3(0, MAC.lidHeight / 2, lidDepth);
    const deckCenterLocal = new THREE.Vector3(0, MAC.baseHeight, wellCenterZ + 0.12);

    let viewW = 1;
    let viewH = 1;
    let camDist = 8;
    let camAimY = 0.765;
    let targetP = reducedMotion ? 1 : 0;
    let smoothP = targetP;
    let scrollScreens = 0;
    let openVal = 0;
    let prevOpen = 0;
    let speedBoost = 0;
    let maxScroll = 0;
    let tiltX = 0;
    let tiltY = 0;
    let targetTiltX = 0;
    let targetTiltY = 0;
    let rafId = 0;
    let lastNow = 0;
    let inView = false;
    let firstFrame = false;

    const handleResize = () => {
      viewW = Math.max(host.clientWidth, 1);
      viewH = Math.max(host.clientHeight, 1);
      const dpr = clamp(Math.sqrt(6e6 / (viewW * viewH)), 1, Math.min(window.devicePixelRatio || 1, 2));
      renderer.setPixelRatio(dpr);
      renderer.setSize(viewW, viewH, false);
      camera.aspect = viewW / viewH;
      camera.updateProjectionMatrix();
      (streakMat.uniforms.uResolution.value as THREE.Vector2).set(viewW * dpr, viewH * dpr);
      const sizeScale = clamp((viewW * dpr) / dpr / 1500, 0.62, 1.25);
      streakMat.uniforms.uSize.value = 4.4 * dpr * sizeScale;

      const fillRatio = lerp(0.9, 0.437, clamp((viewW - 480) / 800));
      const aspect = lidDepth / MAC.width;
      const eff = Math.min(fillRatio, (0.53 * viewH) / (aspect * viewW));
      camDist = MAC.width / (2 * eff * Math.tan(deg(15.5)) * camera.aspect);
      camAimY = 0.51 + (0.5 * eff * viewW * aspect) / viewH;
      dirty = true;
    };

    const project = (v: THREE.Vector3, out: THREE.Vector3) => {
      out.copy(v).project(camera);
      out.x = (0.5 * out.x + 0.5) * viewW;
      out.y = (0.5 - 0.5 * out.y) * viewH;
      return out;
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(now - lastNow, 50);
      lastNow = now;

      if (!reducedMotion) {
        const rect = section.getBoundingClientRect();
        maxScroll = Math.max(section.offsetHeight - viewH, 1);
        const scrolled = clamp(-rect.top, 0, maxScroll);
        targetP = scrolled / maxScroll;
        const sc = scrolled / viewH;
        if (sc !== scrollScreens) {
          scrollScreens = sc;
          dirty = true;
        }
      }

      if (Math.abs(targetP - smoothP) > 15e-5) {
        smoothP += (targetP - smoothP) * (1 - Math.exp(-dt / 80));
        dirty = true;
      } else if (smoothP !== targetP) {
        smoothP = targetP;
        dirty = true;
      }

      if (Math.abs(targetTiltX - tiltX) > 0.002 || Math.abs(targetTiltY - tiltY) > 0.002) {
        const k = 1 - Math.exp(-dt / 320);
        tiltX += (targetTiltX - tiltX) * k;
        tiltY += (targetTiltY - tiltY) * k;
        dirty = true;
      }

      const vel = clamp((Math.abs(openVal - prevOpen) / Math.max(dt, 1)) * 900);
      prevOpen = openVal;
      speedBoost += (vel - speedBoost) * (1 - Math.exp(-dt / 260));

      const sEnv = reducedMotion ? 1 : smoothstep(0.24, 0.96, openVal);
      const sOpacity = reducedMotion ? (mode === "close" ? 0.35 : 0.85) : smoothstep(0.16, 0.78, openVal);
      const travelRate = reducedMotion ? 0 : lerp(0.7, 6, sEnv * sEnv) + 9 * speedBoost;

      if (sOpacity > 0.001) {
        streakMat.uniforms.uTravel.value += travelRate * dt * 0.001;
        streakMat.uniforms.uTime.value += 0.001 * dt;
        streakMat.uniforms.uLength.value = 2.3 * lerp(0.1, 1, sEnv) + 1.4 * speedBoost;
        dirty = dirty || !reducedMotion;
      }
      streakMat.uniforms.uOpacity.value = sOpacity;

      if (!dirty) return;
      dirty = false;

      openVal = mode === "close" ? 1 - smoothstep(0.06, 0.8, smoothP) : smoothstep(0, 0.68, smoothP);
      group.rotation.set(deg(tiltY), deg(tiltX), 0);
      lidGroup.rotation.x = -deg(lerp(5.4, 93, openVal));
      group.updateMatrixWorld(true);
      lidInverse.copy(lidGroup.matrixWorld).invert();
      rectLight.intensity = 8 * lerp(1.8, 0.6, openVal);

      const elev = deg(lerp(4.3, 17.5, openVal));
      const dist = camDist * lerp(1.25, 1, openVal);
      const aim = lerp(0.935, camAimY, openVal);
      camera.position.set(0, pivot.y + Math.sin(elev) * dist, pivot.z + Math.cos(elev) * dist);
      camera.near = Math.max(0.1, 0.0125 * dist);
      camera.updateProjectionMatrix();

      const pitch = Math.atan((aim - 0.5) * 2 * Math.tan(deg(15.5)));
      camera.rotation.set(pitch - elev, 0, 0);
      camera.updateMatrixWorld();

      const lidTopWorld = project(lidGroup.localToWorld(tmpB.copy(lidTopLocal)), tmpA);
      const lidX = lidTopWorld.x;
      const lidY = lidTopWorld.y;
      const lidW =
        2 * Math.abs(project(lidGroup.localToWorld(tmpB.set(MAC.width / 2, lidTopLocal.y, lidTopLocal.z)), tmpA).x - lidX);
      const hingeY = project(group.localToWorld(tmpB.copy(hingePos)), tmpA).y;
      const deckY = project(group.localToWorld(tmpB.copy(deckCenterLocal)), tmpA).y;

      const fadeFrom = project(group.localToWorld(tmpB.set(0, MAC.baseHeight, MAC.depth * -0.2)), tmpA).y;
      const fadeEnd = Math.max(
        project(group.localToWorld(tmpB.set(0, MAC.baseHeight, MAC.depth * 0.22)), tmpA).y,
        fadeFrom + 1
      );

      link.current.progress = openVal;
      link.current.originX = lidX;
      link.current.originY = lerp(hingeY, lidY, 0.5);

      const st = section.style;
      st.setProperty("--p", smoothP.toFixed(4));
      st.setProperty("--open", openVal.toFixed(4));
      st.setProperty("--lid-x", `${lidX.toFixed(1)}px`);
      st.setProperty("--lid-y", `${lidY.toFixed(1)}px`);
      st.setProperty("--lid-w", `${lidW.toFixed(1)}px`);
      st.setProperty("--deck-y", `${deckY.toFixed(1)}px`);
      st.setProperty("--fade-from", `${fadeFrom.toFixed(1)}px`);
      st.setProperty("--fade-span", `${(fadeEnd - fadeFrom).toFixed(1)}px`);
      st.setProperty("--fade", smoothstep(0.18, 0.62, openVal).toFixed(3));
      st.setProperty("--word", smoothstep(0.06, 0.52, openVal).toFixed(3));
      st.setProperty("--word-sink", lerp(0.46, 0.235, openVal).toFixed(3));

      const isOpenMode = mode === "open";
      st.setProperty("--watch", (isOpenMode ? smoothstep(0.66, 0.8, smoothP) : 0).toFixed(3));
      section.toggleAttribute("data-open", isOpenMode && smoothP > 0.66);
      if (!isOpenMode) {
        section.dataset.copy = smoothP > 0.5 ? "shown" : "hidden";
      }
      st.setProperty(
        "--copy",
        (isOpenMode ? 1 - smoothstep(0.08, 0.44, scrollScreens) : smoothstep(0.56, 0.86, smoothP)).toFixed(3)
      );
      st.setProperty("--hint", (1 - smoothstep(0, 0.07, scrollScreens)).toFixed(3));

      const tanHalfFov = Math.tan(deg(15.5));
      (streakMat.uniforms.uAxis.value as THREE.Vector2).set(
        ((link.current.originX / viewW) * 2 - 1) * tanHalfFov * camera.aspect,
        (1 - (link.current.originY / viewH) * 2) * tanHalfFov
      );

      renderer.render(scene, camera);
      if (!firstFrame) {
        firstFrame = true;
        canvas.classList.replace("opacity-0", "opacity-100");
        section.dataset.scene = "ready";
      }
    };

    const syncLoop = () => {
      if (inView && !document.hidden) {
        if (!rafId) {
          lastNow = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      } else {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        targetTiltX = (e.clientX / window.innerWidth - 0.5) * 4.8;
        targetTiltY = (e.clientY / window.innerHeight - 0.5) * 2.2;
      }
    };

    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(handleResize);
    });
    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry?.isIntersecting ?? false;
        syncLoop();
      },
      { rootMargin: "120px" }
    );
    const mo = new MutationObserver(refreshTextures);

    handleResize();
    refreshTextures();
    document.fonts?.ready?.then(() => {
      if (rafId || inView) refreshTextures();
    });

    ro.observe(host);
    io.observe(section);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-accent"] });
    document.addEventListener("visibilitychange", syncLoop);
    if (!reducedMotion) window.addEventListener("pointermove", onPointer, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      document.removeEventListener("visibilitychange", syncLoop);
      window.removeEventListener("pointermove", onPointer);
      envTex?.dispose();
      screenTex.dispose();
      legendTex.dispose();
      disposablesGeom.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
      streakGeom.dispose();
      streakMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      delete section.dataset.scene;
      delete section.dataset.copy;
    };
  }, [sectionRef, link, mode, reducedMotion]);

  return <div ref={hostRef} className="absolute inset-0" />;
}
