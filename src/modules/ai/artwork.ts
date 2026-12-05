import type { DesignBrief, DesignDirection } from "@/types/poster";
import { ELEMENTS, THEME_MAP } from "@/modules/poster-engine/catalog";
import type { ImageAspect } from "./types";

/**
 * Background artwork prompt. Artwork is purely decorative: the engine typesets all
 * text, logos and photographs as separate editable layers on top of it.
 */
export function buildArtworkPrompt(direction: DesignDirection, brief: DesignBrief): string {
  const theme = THEME_MAP[direction.themeKey];
  const elements = direction.elements.map((e) => ELEMENTS[e]?.toLowerCase()).filter(Boolean).join(", ");
  return [
    `Abstract background artwork for a premium university appreciation poster.`,
    `Art direction: ${theme.artDirection}.`,
    `Visual elements: ${elements}.`,
    `Motifs: ${brief.motifs.slice(0, 4).join(", ")}.`,
    `Mood: ${brief.tone}; colour atmosphere: ${brief.colorMood}.`,
    `Composition: leave calm negative space for typography in the ${direction.layoutKey.includes("split") ? "left half" : "centre and lower third"}.`,
    `Strictly no text, no letters, no numbers, no logos, no emblems, no flags, no people, no faces, no hands.`,
    `High-end editorial quality, rich depth, clean edges.`,
  ].join(" ");
}

export function aspectFor(width: number, height: number): ImageAspect {
  const r = width / height;
  if (r > 1.15) return "landscape";
  if (r < 0.65) return "story";
  if (r < 0.9) return "portrait";
  return "square";
}
