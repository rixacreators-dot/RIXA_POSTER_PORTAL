import type { AchievementCategory, DesignBrief, PosterContent } from "@/types/poster";
import { CATEGORIES } from "@/modules/poster-engine/catalog";
import { hashString, mulberry32, pick } from "@/modules/poster-engine/random";
import type { BriefDraft, LlmProvider, Usage } from "./types";

/* ------------------------------------------------------------------ */
/* Rule-based classifier (used in demo mode and as LLM fallback)       */
/* ------------------------------------------------------------------ */

const KEYWORDS: [AchievementCategory, RegExp][] = [
  ["international_awards", /\b(international|global|world|overseas|abroad|unesco|ieee fellow)\b/i],
  ["publications", /\b(publish|publication|journal|paper|book|chapter|patent|scopus|springer|elsevier)\b/i],
  ["research_achievement", /\b(research|grant|funded|project|laboratory|lab|discovery|phd|doctoral|thesis)\b/i],
  ["sports_achievement", /\b(sport|athlet|cricket|football|basketball|tournament|medal|marathon|chess|kabaddi|volleyball|olympiad)\b/i],
  ["competition_winners", /\b(winner|won|first place|1st|runner[- ]?up|hackathon|competition|contest|championship)\b/i],
  ["innovation_entrepreneurship", /\b(startup|start-up|innovation|entrepreneur|incubat|venture|product launch|prototype)\b/i],
  ["cultural_achievement", /\b(cultural|music|dance|drama|theatre|art|painting|singing|fest)\b/i],
  ["event_appreciation", /\b(event|conference|workshop|seminar|symposium|organi[sz]ed|coordinat|summit)\b/i],
  ["institutional_achievement", /\b(naac|nirf|accredit|ranking|ranked|institution|university achieved|nba)\b/i],
  ["awards_recognition", /\b(award|honou?r|recogni[sz]ed|felicitat|best teacher|excellence award)\b/i],
  ["professional_recognition", /\b(appointed|fellow|member of|board|committee|certified|keynote|chair)\b/i],
  ["student_achievement", /\b(student|scholar|intern|placement|placed|topper|rank holder|gold medal)\b/i],
  ["faculty_appreciation", /\b(faculty|professor|teacher|mentor|lecturer|hod|dean)\b/i],
  ["academic_achievement", /\b(academic|degree|graduat|exam|cgpa|university rank|distinction)\b/i],
];

export function classifyCategory(content: PosterContent): AchievementCategory {
  const haystack = [content.posterTitle, content.achievementTitle, content.achievementDescription, content.awardName, content.eventName, content.designation, content.additionalInfo]
    .filter(Boolean)
    .join(" \n ");
  const scores = new Map<AchievementCategory, number>();
  KEYWORDS.forEach(([cat, re], idx) => {
    const matches = haystack.match(new RegExp(re.source, "gi"));
    if (matches) scores.set(cat, (scores.get(cat) ?? 0) + matches.length * 10 - idx * 0.1);
  });
  const best = [...scores.entries()].sort((a, b) => b[1] - a[1])[0];
  return best?.[0] ?? "awards_recognition";
}

export function ruleBasedBrief(content: PosterContent, seed: string): DesignBrief {
  const category = classifyCategory(content);
  const def = CATEGORIES[category];
  const rng = mulberry32(hashString(seed));
  return {
    category,
    tone: "celebratory, proud, professional",
    kicker: pick(rng, def.kickers),
    appreciationLine: null,
    motifs: def.motifs,
    colorMood: "harmonious with the selected theme",
    source: "rules",
  };
}

/* ------------------------------------------------------------------ */
/* LLM brief with factual-safety sanitisation                          */
/* ------------------------------------------------------------------ */

const clean = (s: string, max: number) => s.replace(/[\u0000-\u001f<>{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * An LLM may not add facts. The kicker must be free of digits; the appreciation line
 * may only contain numbers that appear in the user's own details.
 */
export function sanitizeDraft(draft: BriefDraft, content: PosterContent, fallback: DesignBrief): { brief: DesignBrief; warnings: string[] } {
  const warnings: string[] = [];
  const source = JSON.stringify(content);
  const category = (Object.keys(CATEGORIES) as AchievementCategory[]).includes(draft.category as AchievementCategory)
    ? (draft.category as AchievementCategory)
    : fallback.category;

  let kicker = clean(draft.kicker, 32);
  if (!kicker || /\d/.test(kicker) || kicker.split(" ").length > 5) {
    kicker = fallback.kicker;
    warnings.push("The AI kicker was replaced because it contained unsupported details.");
  }

  let appreciationLine: string | null = clean(draft.appreciationLine ?? "", 140) || null;
  if (appreciationLine) {
    const numbers = appreciationLine.match(/\d+/g) ?? [];
    if (numbers.some((num) => !source.includes(num)) || appreciationLine.split(" ").length > 22) {
      appreciationLine = null;
      warnings.push("The AI appreciation line was removed because it referenced details not in the submission.");
    }
  }

  const motifs = (draft.motifs ?? []).map((m) => clean(m, 60)).filter(Boolean).slice(0, 5);
  return {
    brief: {
      category,
      tone: clean(draft.tone, 60) || fallback.tone,
      kicker,
      appreciationLine,
      motifs: motifs.length >= 2 ? motifs : fallback.motifs,
      colorMood: clean(draft.colorMood, 80) || fallback.colorMood,
      source: "llm",
    },
    warnings,
  };
}

export async function createDesignBrief(
  content: PosterContent,
  provider: LlmProvider | null,
  seed: string,
): Promise<{ brief: DesignBrief; usage: Usage; warnings: string[]; error?: string }> {
  const fallback = ruleBasedBrief(content, seed);
  if (!provider) return { brief: fallback, usage: {}, warnings: [] };
  try {
    const { draft, usage } = await provider.generateBrief(content);
    const { brief, warnings } = sanitizeDraft(draft, content, fallback);
    return { brief: { ...brief, provider: `${provider.id}:${provider.model}` }, usage, warnings };
  } catch (err) {
    const message = (err as Error).message;
    return {
      brief: fallback,
      usage: {},
      warnings: [`LLM brief failed (${message}). The rule-based brief engine was used instead.`],
      error: message,
    };
  }
}
