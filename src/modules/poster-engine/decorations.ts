import type { ShapeProps, ThemePalette } from "@/types/poster";
import { mix, withAlpha } from "./color";
import { pick, range, type Rng } from "./random";

type Deco = { name: string; props: ShapeProps };

const transparent = (hex: string) => withAlpha(hex, 0);

/**
 * Procedural visual elements. Each returns low-contrast shapes that sit between the
 * background and the content, so they never compete with text legibility.
 */
export function buildDecorations(
  elements: string[],
  W: number,
  H: number,
  p: ThemePalette,
  rng: Rng,
): Deco[] {
  const out: Deco[] = [];
  const S = Math.min(W, H);

  for (const el of elements) {
    switch (el) {
      case "gradient_mesh": {
        for (let i = 0; i < 3; i++) {
          const d = range(rng, 0.6, 1.1) * S;
          const color = [p.accent, p.accent2, p.background[1]][i % 3];
          out.push({
            name: "Gradient orb",
            props: {
              shape: "circle", left: range(rng, -0.3, 0.8) * W, top: range(rng, -0.3, 0.8) * H,
              width: d, height: d, opacity: p.dark ? 0.55 : 0.35,
              fill: { type: "radial", colors: [withAlpha(color, 0.9), transparent(color)] },
            },
          });
        }
        break;
      }
      case "abstract_shapes": {
        const n = 3 + Math.floor(rng() * 3);
        for (let i = 0; i < n; i++) {
          const d = range(rng, 0.12, 0.42) * S;
          const kind = pick(rng, ["circle", "ring", "triangle", "rect"] as const);
          const edgeX = rng() > 0.5 ? range(rng, -0.15, 0.12) : range(rng, 0.75, 1.0);
          const color = pick(rng, [p.accent, p.accent2]);
          out.push({
            name: "Abstract shape",
            props: {
              shape: kind, left: edgeX * W, top: range(rng, -0.05, 0.95) * H, width: d, height: d,
              angle: kind === "circle" || kind === "ring" ? 0 : range(rng, -30, 30),
              opacity: range(rng, 0.14, 0.32),
              fill: kind === "ring" ? undefined : color,
              stroke: kind === "ring" ? color : undefined,
              strokeWidth: kind === "ring" ? Math.max(4, d * 0.06) : undefined,
              rx: kind === "rect" ? d * 0.18 : undefined,
            },
          });
        }
        break;
      }
      case "light_trails": {
        const n = 4 + Math.floor(rng() * 4);
        const baseAngle = range(rng, -38, -18);
        for (let i = 0; i < n; i++) {
          const color = i % 2 ? p.accent2 : p.accent;
          out.push({
            name: "Light trail",
            props: {
              shape: "rect", left: range(rng, -0.4, 0.2) * W, top: range(rng, 0.15, 1.05) * H,
              width: range(rng, 0.9, 1.6) * W, height: range(rng, 2, 7), angle: baseAngle + range(rng, -4, 4),
              opacity: range(rng, 0.45, 0.9),
              fill: { type: "linear", angle: 0, colors: [transparent(color), withAlpha(color, 0.95), transparent(color)] },
            },
          });
        }
        break;
      }
      case "particles": {
        const n = 45 + Math.floor(rng() * 30);
        for (let i = 0; i < n; i++) {
          const r = range(rng, 1.5, 5.5);
          out.push({
            name: "Particle",
            props: {
              shape: "circle", left: rng() * W, top: rng() * H, width: r * 2, height: r * 2,
              fill: rng() > 0.6 ? p.accent : p.dark ? "#ffffff" : p.muted, opacity: range(rng, 0.15, 0.75),
            },
          });
        }
        break;
      }
      case "geometric_patterns": {
        const cols = 8;
        const rows = 6;
        const gap = S * 0.035;
        const ox = rng() > 0.5 ? W - cols * gap - S * 0.05 : S * 0.05;
        const oy = rng() > 0.5 ? H - rows * gap - S * 0.08 : S * 0.16;
        const r = Math.max(2, gap * 0.14);
        for (let c = 0; c < cols; c++) {
          for (let rr = 0; rr < rows; rr++) {
            out.push({
              name: "Pattern dot",
              props: { shape: "circle", left: ox + c * gap, top: oy + rr * gap, width: r * 2, height: r * 2, fill: p.accent, opacity: 0.35 },
            });
          }
        }
        // a few diagonal hatch lines on the opposite corner
        for (let i = 0; i < 6; i++) {
          out.push({
            name: "Hatch line",
            props: {
              shape: "rect", left: (ox > W / 2 ? S * 0.02 : W - S * 0.3) + i * S * 0.035, top: oy > H / 2 ? S * 0.12 : H - S * 0.32,
              width: 3, height: S * 0.22, angle: 30, fill: p.accent2, opacity: 0.28,
            },
          });
        }
        break;
      }
      case "metallic_textures": {
        const metal = { type: "linear" as const, angle: 0, colors: [mix(p.accent, "#000000", 0.35), p.accent2, p.accent, mix(p.accent, "#ffffff", 0.5), mix(p.accent, "#000000", 0.3)] };
        out.push({ name: "Metallic band", props: { shape: "rect", left: 0, top: 0, width: W, height: Math.max(6, H * 0.008), fill: metal, opacity: 1 } });
        out.push({ name: "Metallic band", props: { shape: "rect", left: 0, top: H - Math.max(6, H * 0.008), width: W, height: Math.max(6, H * 0.008), fill: metal, opacity: 1 } });
        out.push({
          name: "Metallic sheen",
          props: {
            shape: "rect", left: -W * 0.2, top: H * range(rng, 0.2, 0.5), width: W * 1.6, height: H * 0.18, angle: -24,
            fill: { type: "linear", angle: 90, colors: [transparent(p.accent2), withAlpha(p.accent2, 0.25), transparent(p.accent2)] }, opacity: 0.6,
          },
        });
        break;
      }
      case "cinematic_lighting": {
        out.push({
          name: "Key light",
          props: {
            shape: "circle", left: W * range(rng, -0.1, 0.5), top: -H * 0.35, width: S * 1.3, height: S * 1.3, opacity: 0.55,
            fill: { type: "radial", colors: [withAlpha(p.dark ? "#ffffff" : p.accent, 0.5), transparent("#ffffff")] },
          },
        });
        out.push({
          name: "Vignette",
          props: {
            shape: "rect", left: 0, top: 0, width: W, height: H, opacity: p.dark ? 0.8 : 0.25,
            fill: { type: "radial", colors: ["rgba(0,0,0,0)", "rgba(0,0,0,0)", "rgba(0,0,0,0.85)"], stops: [0, 0.55, 1] },
          },
        });
        break;
      }
      case "architectural": {
        const cols = 5;
        const colW = W * 0.035;
        const span = W * 0.8;
        const baseY = H * 0.72;
        for (let i = 0; i < cols; i++) {
          out.push({
            name: "Column",
            props: { shape: "rect", left: W * 0.1 + (span / (cols - 1)) * i - colW / 2, top: baseY, width: colW, height: H * 0.28, fill: p.accent, opacity: 0.08 },
          });
        }
        const archW = S * 0.55;
        const pts: { x: number; y: number }[] = [];
        for (let a = 0; a <= 24; a++) {
          const t = Math.PI - (Math.PI * a) / 24;
          pts.push({ x: archW / 2 + (archW / 2) * Math.cos(t), y: archW / 2 - (archW / 2) * Math.sin(t) });
        }
        pts.push({ x: archW, y: archW * 1.2 }, { x: 0, y: archW * 1.2 });
        out.push({
          name: "Arch",
          props: {
            shape: "polygon", left: rng() > 0.5 ? W - archW * 0.75 : -archW * 0.25, top: H * 0.08, width: archW, height: archW * 1.2,
            points: pts, fill: undefined, stroke: p.accent, strokeWidth: 3, opacity: 0.22,
          },
        });
        break;
      }
      case "objects_3d": {
        const n = 2 + Math.floor(rng() * 2);
        for (let i = 0; i < n; i++) {
          const s = range(rng, 0.09, 0.2) * S;
          const x = (rng() > 0.5 ? range(rng, 0.72, 0.9) : range(rng, 0.02, 0.15)) * W;
          const y = range(rng, 0.1, 0.85) * H;
          const h = s * 0.5;
          const top = [{ x: s / 2, y: 0 }, { x: s, y: h / 2 }, { x: s / 2, y: h }, { x: 0, y: h / 2 }];
          const left = [{ x: 0, y: h / 2 }, { x: s / 2, y: h }, { x: s / 2, y: h + s * 0.6 }, { x: 0, y: h / 2 + s * 0.6 }];
          const right = [{ x: s / 2, y: h }, { x: s, y: h / 2 }, { x: s, y: h / 2 + s * 0.6 }, { x: s / 2, y: h + s * 0.6 }];
          const face = (pts: { x: number; y: number }[], color: string, name: string) =>
            out.push({ name, props: { shape: "polygon", left: x, top: y, width: s, height: h + s * 0.6, points: pts, fill: color, opacity: 0.85 } });
          face(top, mix(p.accent, "#ffffff", 0.35), "Cube top");
          face(left, mix(p.accent, "#000000", 0.15), "Cube side");
          face(right, mix(p.accent, "#000000", 0.45), "Cube side");
        }
        break;
      }
    }
  }
  return out;
}
