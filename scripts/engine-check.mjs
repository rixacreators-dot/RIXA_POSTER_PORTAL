/**
 * Offline check of the design engine (no database, no AI, no browser):
 * variation uniqueness, history avoidance, layout validity, text fact-safety.
 * Run: node scripts/engine-check.mjs
 */
import { createJiti } from "jiti";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jiti = createJiti(import.meta.url, { alias: { "@": path.join(root, "src") } });
const { selectDirections } = await jiti.import("../src/modules/poster-engine/variation-engine.ts");
const { composePoster } = await jiti.import("../src/modules/poster-engine/composer.ts");
const { ruleBasedBrief, classifyCategory } = await jiti.import("../src/modules/ai/design-brief.ts");
const { FORMATS, STYLE_OPTIONS } = await jiti.import("../src/modules/poster-engine/catalog.ts");

let failures = 0;
const check = (ok, msg) => { if (!ok) { failures++; console.log("  FAIL", msg); } };

const content = {
  posterTitle: "Congratulations", personName: "Dr. A. Priya", designation: "Associate Professor",
  achievementTitle: "Best Research Paper Award", achievementDescription: "Awarded for her paper on federated learning for healthcare.",
  awardName: "IEEE Best Paper", eventName: "ICMLA 2026", achievementDate: "2026-11-20",
  organizationName: "Sample University", schoolName: "School of Computing", departmentName: "Computer Science and Engineering", additionalInfo: "",
};
const branding = { organizationLogoUrl: "https://x.supabase.co/logo.png", schoolLogoUrl: null, departmentLogoUrl: null, primaryColor: "#1e3a8a", secondaryColor: "#7c3aed", accentColor: "#f59e0b", logoPosition: "top_left", brandingLocked: true };
const withPhoto = { personPhotos: ["https://x.supabase.co/p.jpg"], achievementPhotos: [], eventPhotos: [], supportingPhotos: [], extraLogos: [] };
const noPhoto = { ...withPhoto, personPhotos: [] };

console.log("category:", classifyCategory(content));
const brief = ruleBasedBrief(content, "seed-1");

// 1. uniqueness within a batch, across styles and sizes
for (const style of STYLE_OPTIONS.map((s) => s.value)) {
  for (const count of [4, 6, 8]) {
    const d = selectDirections({ category: brief.category, style, count, recentSignatures: [], hasPersonPhoto: true, seed: `${style}-${count}` });
    check(d.length === count, `${style}/${count}: got ${d.length} directions`);
    check(new Set(d.map((x) => x.signature)).size === d.length, `${style}/${count}: duplicate signature`);
    const layouts = new Set(d.map((x) => x.layoutKey)).size;
    check(layouts >= Math.min(count, 4), `${style}/${count}: only ${layouts} distinct layouts`);
  }
}

// 2. history avoidance: 10 consecutive generations, compare repeat rate with/without history
let history = [];
let repeats = 0;
for (let run = 0; run < 10; run++) {
  const d = selectDirections({ category: brief.category, style: "auto", count: 6, recentSignatures: history, hasPersonPhoto: true, seed: `run-${run}` });
  repeats += d.filter((x) => history.slice(0, 40).includes(x.signature)).length;
  history = [...d.map((x) => x.signature), ...history].slice(0, 40);
}
console.log(`history: ${repeats} repeated signatures across 10 runs × 6 concepts (window 40)`);
check(repeats <= 6, `too many repeats with history: ${repeats}`);

// 3. no photo → no photo-dependent layouts
const np = selectDirections({ category: brief.category, style: "auto", count: 8, recentSignatures: [], hasPersonPhoto: false, seed: "np" });
check(!np.some((x) => x.layoutKey === "portrait_focus"), "portrait_focus chosen without a photo");

// 4. compose every direction in every format; validate geometry, branding and fact-safety
const sourceText = Object.values(content).join(" ").toLowerCase();
let composed = 0;
for (const [fmtKey, fmt] of Object.entries(FORMATS)) {
  for (const assets of [withPhoto, noPhoto]) {
    const dirs = selectDirections({ category: brief.category, style: "auto", count: 8, recentSignatures: [], hasPersonPhoto: assets.personPhotos.length > 0, seed: fmtKey });
    for (const direction of dirs) {
      const doc = composePoster({ width: fmt.width, height: fmt.height, direction, brief, content, branding, assets, artworkUrl: null });
      composed++;
      const tag = `${fmtKey}/${direction.signature}`;
      check(doc.layers[0]?.type === "background", `${tag}: first layer is not the background`);
      const logo = doc.layers.find((l) => l.role === "official_logo");
      check(!!logo, `${tag}: official logo missing`);
      if (logo) {
        check(logo.locked === true, `${tag}: official logo not locked though branding is locked`);
        check(logo.props.fit === "contain", `${tag}: logo is not 'contain' (could distort)`);
      }
      const name = doc.layers.find((l) => l.role === "person_name");
      check(!!name, `${tag}: person name missing`);
      for (const l of doc.layers) {
        if (l.type === "background") continue;
        const p = l.props;
        const bleeds = l.role === "decoration" || l.role === "watermark"; // translucent art may bleed off-canvas by design
        const w = p.width ?? 0;
        const h = p.height ?? 0;
        // a -90° rotation (about the top-left origin) turns width into upward extent
        const box = p.angle === -90 ? { x0: p.left, y0: p.top - w, x1: p.left + h, y1: p.top } : { x0: p.left, y0: p.top, x1: p.left + w, y1: p.top + h };
        if (!bleeds) check(box.x0 >= -1 && box.y0 >= -1 && box.x1 <= fmt.width + 1 && box.y1 <= fmt.height + 1, `${tag}: ${l.name} outside canvas (${Math.round(box.x0)},${Math.round(box.y0)} → ${Math.round(box.x1)},${Math.round(box.y1)})`);
        if (l.type === "text") {
          check(p.fontSize >= 10, `${tag}: ${l.name} font too small (${p.fontSize})`);
          // every digit sequence in poster text must come from the user's input (no invented numbers)
          for (const num of (p.text.match(/\d+/g) ?? [])) check(sourceText.includes(num), `${tag}: ${l.name} contains invented number ${num}`);
        }
      }
    }
  }
}
console.log(`composed ${composed} posters across ${Object.keys(FORMATS).length} formats`);
console.log(failures ? `\n${failures} check(s) failed` : "\nall engine checks passed");
process.exit(failures ? 1 : 0);
