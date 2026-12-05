import type { AchievementCategory, DesignDirection, StylePreference } from "@/types/poster";
import { LAYOUTS, THEMES, TYPOGRAPHY, type ThemeDefinition } from "./catalog";
import { hashString, mulberry32, shuffle, type Rng } from "./random";

/**
 * Combination-based design variation engine.
 *
 * Every candidate is a coherent (theme × layout × typography) triple drawn only from
 * each theme's declared compatibility lists, so incompatible styles are never mixed.
 * Candidates are scored by category affinity and style match, then penalised for
 * (a) appearing in the organization's recent generation history and
 * (b) repeating a theme, layout or typography already chosen in this batch.
 */

export type VariationInput = {
  category: AchievementCategory;
  style: StylePreference;
  count: number;
  /** signatures (theme|layout|typography) of recent designs, newest first */
  recentSignatures: string[];
  hasPersonPhoto: boolean;
  seed: string;
  /** theme keys disabled by an administrator */
  disabledThemes?: string[];
  /** a template pins the first concept to its direction */
  pinned?: { themeKey: string; layoutKey: string; typographyKey: string } | null;
};

type Candidate = { theme: ThemeDefinition; layoutKey: string; typographyKey: string; signature: string };

export const signatureOf = (theme: string, layout: string, typography: string) => `${theme}|${layout}|${typography}`;

function candidatePool(input: VariationInput): Candidate[] {
  const themes = THEMES.filter((t) => !input.disabledThemes?.includes(t.key));
  const pool: Candidate[] = [];
  for (const theme of themes) {
    for (const layoutKey of theme.layouts) {
      if (LAYOUTS[layoutKey]?.needsPhoto && !input.hasPersonPhoto) continue;
      for (const typographyKey of theme.typography) {
        if (!TYPOGRAPHY[typographyKey]) continue;
        pool.push({ theme, layoutKey, typographyKey, signature: signatureOf(theme.key, layoutKey, typographyKey) });
      }
    }
  }
  return pool;
}

function baseScore(c: Candidate, input: VariationInput): number {
  const affinity = c.theme.categories[input.category] ?? 0.25;
  if (input.style === "auto") return affinity * 3;
  const styleMatch = c.theme.styles.includes(input.style) ? 1 : 0;
  // An explicit style dominates; category affinity orders within the style.
  return styleMatch * 10 + affinity * 2;
}

function historyPenalty(signature: string, theme: string, layout: string, recent: string[]): number {
  let penalty = 0;
  recent.forEach((sig, idx) => {
    const recency = idx < 8 ? 1 : idx < 24 ? 0.45 : 0.15;
    if (sig === signature) penalty += 6 * recency;
    const [t, l] = sig.split("|");
    if (t === theme && l === layout) penalty += 2 * recency;
    else if (l === layout) penalty += 0.5 * recency;
    else if (t === theme) penalty += 0.35 * recency;
  });
  return penalty;
}

function pickElements(theme: ThemeDefinition, rng: Rng, usedCombos: Set<string>): string[] {
  const n = theme.elements.length >= 3 ? (rng() > 0.5 ? 3 : 2) : theme.elements.length;
  for (let attempt = 0; attempt < 6; attempt++) {
    const chosen = shuffle(rng, theme.elements).slice(0, n).sort();
    const key = `${theme.key}:${chosen.join(",")}`;
    if (!usedCombos.has(key) || attempt === 5) {
      usedCombos.add(key);
      return chosen;
    }
  }
  return theme.elements.slice(0, n);
}

export function selectDirections(input: VariationInput): DesignDirection[] {
  const rng = mulberry32(hashString(input.seed));
  const pool = candidatePool(input);
  if (pool.length === 0) throw new Error("No compatible design directions are enabled.");

  const usedThemes = new Map<string, number>();
  const usedLayouts = new Map<string, number>();
  const usedTypography = new Map<string, number>();
  const usedSignatures = new Set<string>();
  const usedElementCombos = new Set<string>();
  const directions: DesignDirection[] = [];

  const pin = input.pinned;
  const pinned = pin ? pool.find((c) => c.theme.key === pin.themeKey && c.layoutKey === pin.layoutKey && c.typographyKey === pin.typographyKey) : undefined;

  for (let i = 0; i < input.count; i++) {
    if (i === 0 && pinned) {
      usedSignatures.add(pinned.signature);
      usedThemes.set(pinned.theme.key, 1);
      usedLayouts.set(pinned.layoutKey, 1);
      usedTypography.set(pinned.typographyKey, 1);
      directions.push({
        themeKey: pinned.theme.key,
        layoutKey: pinned.layoutKey,
        typographyKey: pinned.typographyKey,
        elements: pickElements(pinned.theme, rng, usedElementCombos),
        signature: pinned.signature,
        seed: Math.floor(rng() * 2 ** 31),
      });
      continue;
    }
    let best: Candidate | null = null;
    let bestScore = -Infinity;
    for (const c of pool) {
      if (usedSignatures.has(c.signature)) continue;
      let score = baseScore(c, input);
      score -= historyPenalty(c.signature, c.theme.key, c.layoutKey, input.recentSignatures);
      score -= (usedLayouts.get(c.layoutKey) ?? 0) * 7; // distinct composition per concept
      score -= (usedThemes.get(c.theme.key) ?? 0) * 4;
      score -= (usedTypography.get(c.typographyKey) ?? 0) * 1.5;
      score += rng() * 2.5; // controlled exploration
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (!best) break;
    usedSignatures.add(best.signature);
    usedThemes.set(best.theme.key, (usedThemes.get(best.theme.key) ?? 0) + 1);
    usedLayouts.set(best.layoutKey, (usedLayouts.get(best.layoutKey) ?? 0) + 1);
    usedTypography.set(best.typographyKey, (usedTypography.get(best.typographyKey) ?? 0) + 1);

    directions.push({
      themeKey: best.theme.key,
      layoutKey: best.layoutKey,
      typographyKey: best.typographyKey,
      elements: pickElements(best.theme, rng, usedElementCombos),
      signature: best.signature,
      seed: Math.floor(rng() * 2 ** 31),
    });
  }
  return directions;
}
