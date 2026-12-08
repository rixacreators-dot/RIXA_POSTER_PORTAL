import "server-only";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

/**
 * Background removal for person photos, on our own server (no paid API).
 * Uses MODNet portrait matting (ONNX, ~25 MB), downloaded once into .models/.
 * The person's pixels are never changed: only an alpha mask is added around them.
 */

const MODEL_URL = process.env.CUTOUT_MODEL_URL || "https://huggingface.co/Xenova/modnet/resolve/main/onnx/model.onnx";
const MODEL_PATH = path.join(process.cwd(), ".models", "modnet.onnx");
const INPUT_LONG_SIDE = 512;
const OUTPUT_LONG_SIDE = 1600;

type Ort = typeof import("onnxruntime-node");
let sessionPromise: Promise<{ ort: Ort; session: import("onnxruntime-node").InferenceSession }> | null = null;

async function ensureModel() {
  if (existsSync(MODEL_PATH)) return;
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`could not download the cutout model (${res.status})`);
  await mkdir(path.dirname(MODEL_PATH), { recursive: true });
  await writeFile(MODEL_PATH, new Uint8Array(await res.arrayBuffer()));
}

function getSession() {
  sessionPromise ??= (async () => {
    await ensureModel();
    const ort = await import("onnxruntime-node");
    // keep memory low: one thread, no pre-allocated arena (the app server shares a small machine)
    const session = await ort.InferenceSession.create(MODEL_PATH, {
      graphOptimizationLevel: "all",
      intraOpNumThreads: 1,
      interOpNumThreads: 1,
      enableCpuMemArena: false,
      enableMemPattern: false,
    });
    return { ort, session };
  })().catch((err) => {
    sessionPromise = null; // allow a retry on the next generation
    throw err;
  });
  return sessionPromise;
}

const to32 = (n: number) => Math.max(32, Math.round(n / 32) * 32);

export type Cutout = { png: Buffer; width: number; height: number };

/** Returns a transparent PNG of the person, trimmed to them, or null when no person is found. */
export async function cutoutPerson(bytes: Uint8Array): Promise<Cutout | null> {
  const { ort, session } = await getSession();
  const base = sharp(bytes).rotate(); // respect EXIF orientation
  const meta = await base.metadata();
  const w0 = meta.autoOrient?.width ?? meta.width ?? 0;
  const h0 = meta.autoOrient?.height ?? meta.height ?? 0;
  if (!w0 || !h0) return null;

  // model input: long side 512, both sides multiples of 32, normalised to [-1, 1]
  const k = INPUT_LONG_SIDE / Math.max(w0, h0);
  const iw = to32(w0 * k);
  const ih = to32(h0 * k);
  const rgb = await base.clone().resize(iw, ih, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const plane = iw * ih;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    input[i] = rgb[i * 3] / 127.5 - 1;
    input[plane + i] = rgb[i * 3 + 1] / 127.5 - 1;
    input[2 * plane + i] = rgb[i * 3 + 2] / 127.5 - 1;
  }
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, ih, iw]) });
  const matte = out[session.outputNames[0]].data as Float32Array;

  let sum = 0;
  const mask = Buffer.alloc(plane);
  for (let i = 0; i < plane; i++) {
    const a = Math.min(1, Math.max(0, matte[i]));
    sum += a;
    mask[i] = Math.round(a * 255);
  }
  if (sum / plane < 0.04) return null; // nobody in the photo

  // full-resolution output (capped), with the mask scaled up and softened slightly
  const ko = Math.min(1, OUTPUT_LONG_SIDE / Math.max(w0, h0));
  const ow = Math.round(w0 * ko);
  const oh = Math.round(h0 * ko);
  const alpha = await sharp(mask, { raw: { width: iw, height: ih, channels: 1 } }).resize(ow, oh, { kernel: "cubic" }).blur(0.6).linear(1.3, -75).extractChannel(0).raw().toBuffer(); // tighten the edge to drop the old background's halo
  const color = await base.clone().resize(ow, oh, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const png = await sharp(color, { raw: { width: ow, height: oh, channels: 3 } })
    .joinChannel(alpha, { raw: { width: ow, height: oh, channels: 1 } })
    .png()
    .toBuffer();
  // trim the transparent margin so the composer can stand the person on the footer band
  const trimmed = await sharp(png).trim({ threshold: 10 }).png({ compressionLevel: 8 }).toBuffer({ resolveWithObject: true });
  return { png: trimmed.data, width: trimmed.info.width, height: trimmed.info.height };
}
