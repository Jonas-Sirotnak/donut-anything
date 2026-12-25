"use client";

import { useEffect, useRef } from "react";
import { POINTS, type Cloud } from "@/lib/cloud";

const RAMP = ".,-~:;=!*#$@"; // the same twelve characters as donut.c
const ASPECT = 0.6; // width of a character cell relative to its height
const DISTANCE = 3.4; // camera distance, with every shape scaled to radius 1
const MORPH_MS = 1500;
const TAU = Math.PI * 2;

interface Props {
  cloud: Cloud | null;
  /** The donut tumbles like the original, while other shapes turn so you can recognise them. */
  tumble: boolean;
  color: boolean;
}

const copy = (c: Cloud): Cloud => ({ pos: c.pos.slice(), nor: c.nor.slice(), col: c.col.slice() });

export default function AsciiStage({ cloud, tumble, color }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const props = useRef({ cloud, tumble, color });

  useEffect(() => {
    props.current = { cloud, tumble, color };
  }, [cloud, tumble, color]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const font = getComputedStyle(canvas).fontFamily;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let cols = 0;
    let rows = 0;
    let cell = 12;
    let scale = 1;
    let depth = new Float32Array(0);
    let shade = new Float32Array(0);
    let winner = new Int32Array(0);

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const radius = Math.min(w, h) * 0.47;
      cell = Math.max(7, (radius * 2) / 62);
      cols = Math.ceil(w / (cell * ASPECT));
      rows = Math.ceil(h / cell);
      scale = radius * Math.sqrt(DISTANCE * DISTANCE - 1);
      depth = new Float32Array(cols * rows);
      shade = new Float32Array(cols * rows);
      winner = new Int32Array(cols * rows);
      ctx.font = `${cell * 1.02}px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
    };
    resize();

    // What is on screen right now, and what it is turning into.
    let shown: Cloud | null = null;
    let from: Cloud | null = null;
    let target: Cloud | null = null;
    let morphStart = 0;

    let yaw = 0;
    let pitch = 0.9;
    let roll = 0;
    let spin = 0;
    let dragging: { x: number; y: number } | null = null;

    const morph = (now: number) => {
      if (!shown || !from || !target) return;
      const t = calm ? 1 : Math.min(1, (now - morphStart) / MORPH_MS);
      for (let n = 0; n < POINTS; n++) {
        const i = n * 3;
        // Points leave in a wave from bottom to top, swelling outwards on the way.
        const local = Math.min(1, Math.max(0, t * 1.5 - (n / POINTS) * 0.5));
        const k = local * local * (3 - 2 * local);
        const swell = 1 + Math.sin(local * Math.PI) * (0.1 + 0.25 * ((n * 0.618034) % 1));
        for (let a = i; a < i + 3; a++) {
          shown.pos[a] = (from.pos[a] + (target.pos[a] - from.pos[a]) * k) * (t === 1 ? 1 : swell);
          shown.nor[a] = from.nor[a] + (target.nor[a] - from.nor[a]) * k;
          shown.col[a] = from.col[a] + (target.col[a] - from.col[a]) * k;
        }
      }
      if (t === 1) from = null;
    };

    const draw = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      ctx.clearRect(0, 0, w, h);
      if (!shown) return;
      const { pos, nor, col } = shown;
      depth.fill(0);
      winner.fill(-1);

      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const cr = Math.cos(roll), sr = Math.sin(roll);
      // Yaw around y, then pitch around x, then roll around z.
      const m00 = cr * cy - sr * sp * sy, m01 = -sr * cp, m02 = cr * sy + sr * sp * cy;
      const m10 = sr * cy + cr * sp * sy, m11 = cr * cp, m12 = sr * sy - cr * sp * cy;
      const m20 = -cp * sy, m21 = sp, m22 = cp * cy;
      const cellW = cell * ASPECT;
      // The donut keeps the light from donut.c, while other shapes get a softer one.
      const lightY = props.current.tumble ? Math.SQRT1_2 : 0.5;
      const lightZ = props.current.tumble ? Math.SQRT1_2 : 0.866;

      for (let i = 0; i < POINTS * 3; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        const inv = 1 / (m20 * x + m21 * y + m22 * z + DISTANCE);
        const c = Math.floor((w / 2 + (m00 * x + m01 * y + m02 * z) * inv * scale) / cellW);
        const r = Math.floor((h / 2 - (m10 * x + m11 * y + m12 * z) * inv * scale) / cell);
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const o = r * cols + c;
        if (inv <= depth[o]) continue;
        depth[o] = inv;
        winner[o] = i;
        const nx = nor[i], ny = nor[i + 1], nz = nor[i + 2];
        const vy = m10 * nx + m11 * ny + m12 * nz;
        const vz = m20 * nx + m21 * ny + m22 * nz;
        // Light from above and behind the viewer. Visible surfaces always face us.
        shade[o] = (vz > 0 ? -1 : 1) * (vy * lightY - vz * lightZ);
      }

      const useColor = props.current.color;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const o = r * cols + c;
          let source = o;
          // Random sampling can miss a cell, leaving a pinhole or showing the far side through it.
          // Either way the cell sits well behind both of its neighbours, so borrow from one.
          const behind = depth[o] + 0.035;
          if (c > 0 && c < cols - 1 && depth[o - 1] > behind && depth[o + 1] > behind) source = o - 1;
          else if (winner[o] < 0) continue;
          const i = winner[source];
          const light = Math.max(0, shade[source]);
          const red = col[i], green = col[i + 1], blue = col[i + 2];
          const tone = 0.55 + (0.5 * (0.3 * red + 0.59 * green + 0.11 * blue)) / 255;
          const level = Math.min(11, Math.floor((0.1 + 0.95 * light) * tone * 12));
          if (useColor) {
            const lit = 0.5 + 0.55 * light;
            const q = (v: number) => Math.min(255, Math.round((v * lit) / 12) * 12);
            ctx.fillStyle = `rgb(${q(red)},${q(green)},${q(blue)})`;
          } else {
            const v = Math.min(255, 110 + Math.round(light * 12) * 12);
            ctx.fillStyle = `rgb(${v},${v},${v})`;
          }
          ctx.fillText(RAMP[level], (c + 0.5) * cellW, (r + 0.5) * cell);
        }
      }
    };

    /** Ease an angle to a resting value, going the short way round. */
    const settle = (angle: number, rest: number, dt: number) => {
      const turn = (((angle - rest + Math.PI) % TAU) + TAU) % TAU;
      return angle - (turn - Math.PI) * Math.min(1, dt * 2.5);
    };

    // Resizing wipes the canvas, so redraw at once instead of flashing blank until the next frame.
    const observer = new ResizeObserver(() => {
      resize();
      draw();
    });
    observer.observe(canvas);

    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const next = props.current.cloud;
      if (next && next !== target) {
        spin = 0;
        if (shown) from = copy(shown);
        else shown = copy(next);
        target = next;
        morphStart = now;
      }
      morph(now);

      if (!dragging) {
        yaw += spin * dt;
        spin *= Math.exp(-dt * 2);
        if (props.current.tumble) {
          if (!calm) {
            yaw = settle(yaw, 0, dt);
            pitch += dt * 1.1;
            roll += dt * 0.55;
          }
        } else {
          // Arrive facing forwards, then linger on the front and hurry past the back.
          if (from) yaw = settle(yaw, -0.6, dt * 1.6);
          else if (!calm) yaw += dt * (1.15 - 0.6 * Math.cos(yaw));
          pitch = settle(pitch, -0.28, dt);
          roll = settle(roll, 0, dt);
        }
      }
      draw();
    };
    frame = requestAnimationFrame(loop);

    const down = (e: PointerEvent) => {
      dragging = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = (e.clientX - dragging.x) * 0.01;
      yaw -= dx;
      pitch -= (e.clientY - dragging.y) * 0.01;
      spin = Math.max(-8, Math.min(8, -dx * 40));
      dragging = { x: e.clientX, y: e.clientY };
    };
    const up = () => {
      dragging = null;
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, []);

  return <canvas ref={canvasRef} className="stage" aria-hidden="true" />;
}
