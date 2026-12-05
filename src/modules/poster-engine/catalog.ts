import type {
  AchievementCategory,
  FormatPreset,
  StylePreference,
  ThemePalette,
} from "@/types/poster";

/* ------------------------------------------------------------------ */
/* Formats                                                             */
/* ------------------------------------------------------------------ */

export const FORMATS: Record<Exclude<FormatPreset, "custom">, { label: string; width: number; height: number; print?: boolean }> = {
  instagram_portrait: { label: "Instagram Portrait (1080 × 1350)", width: 1080, height: 1350 },
  instagram_square: { label: "Instagram Square (1080 × 1080)", width: 1080, height: 1080 },
  instagram_story: { label: "Instagram Story (1080 × 1920)", width: 1080, height: 1920 },
  // A4 at 150 dpi keeps the editor responsive; export multiplies to 300 dpi.
  a4_portrait: { label: "A4 Portrait (210 × 297 mm)", width: 1240, height: 1754, print: true },
  a4_landscape: { label: "A4 Landscape (297 × 210 mm)", width: 1754, height: 1240, print: true },
};

export const DEFAULT_FORMAT = { preset: "instagram_portrait" as const, width: 1080, height: 1350 };

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

export const CATEGORIES: Record<AchievementCategory, { label: string; kickers: string[]; motifs: string[] }> = {
  academic_achievement: {
    label: "Academic Achievement",
    kickers: ["Academic Excellence", "Congratulations", "A Scholarly Milestone"],
    motifs: ["open books", "laurel wreath", "graduation cap silhouette", "abstract knowledge network"],
  },
  research_achievement: {
    label: "Research Achievement",
    kickers: ["Research Excellence", "Breakthrough", "Celebrating Discovery"],
    motifs: ["molecular structures", "data visualisation lines", "microscope abstraction", "neural network nodes"],
  },
  faculty_appreciation: {
    label: "Faculty Appreciation",
    kickers: ["With Gratitude", "Faculty Excellence", "Inspiring Minds"],
    motifs: ["warm light rays", "abstract lecture hall", "paper planes", "rising steps"],
  },
  student_achievement: {
    label: "Student Achievement",
    kickers: ["Proud Moment", "Rising Star", "Congratulations"],
    motifs: ["stars and sparkles", "upward arrows", "confetti", "launching rocket abstraction"],
  },
  awards_recognition: {
    label: "Awards and Recognition",
    kickers: ["Award Winner", "Honoured & Recognised", "Congratulations"],
    motifs: ["trophy silhouette", "golden ribbons", "spotlight beams", "medal shapes"],
  },
  international_awards: {
    label: "International Awards",
    kickers: ["Global Recognition", "On The World Stage", "International Honour"],
    motifs: ["globe wireframe", "world map dots", "flight paths", "golden laurels"],
  },
  publications: {
    label: "Publications",
    kickers: ["Published", "New Publication", "Research In Print"],
    motifs: ["layered paper pages", "ink strokes", "journal spines", "typographic texture"],
  },
  sports_achievement: {
    label: "Sports Achievement",
    kickers: ["Champion", "Victory", "Sporting Excellence"],
    motifs: ["dynamic motion streaks", "stadium lights", "speed lines", "podium"],
  },
  institutional_achievement: {
    label: "Institutional Achievement",
    kickers: ["A Proud Milestone", "Institutional Excellence", "Together We Rise"],
    motifs: ["campus architecture lines", "columns and arches", "skyline silhouette", "rising bars"],
  },
  event_appreciation: {
    label: "Event Appreciation",
    kickers: ["Thank You", "Event Highlights", "With Appreciation"],
    motifs: ["stage lights", "bokeh", "ribbons", "abstract crowd lights"],
  },
  professional_recognition: {
    label: "Professional Recognition",
    kickers: ["Professional Excellence", "Recognised", "Congratulations"],
    motifs: ["clean geometric lines", "abstract skyline", "subtle grid", "glass panels"],
  },
  innovation_entrepreneurship: {
    label: "Innovation and Entrepreneurship",
    kickers: ["Innovation Spotlight", "Idea To Impact", "Building The Future"],
    motifs: ["light bulb abstraction", "circuit traces", "rocket trails", "hexagon grid"],
  },
  cultural_achievement: {
    label: "Cultural Achievement",
    kickers: ["Cultural Excellence", "Celebrating Art", "Bravo"],
    motifs: ["flowing brush strokes", "musical waves", "dance motion ribbons", "kolam-inspired patterns"],
  },
  competition_winners: {
    label: "Competition Winners",
    kickers: ["Winners", "First Place", "Congratulations Champions"],
    motifs: ["trophy", "podium steps", "confetti burst", "bold star shapes"],
  },
};

/* ------------------------------------------------------------------ */
/* Typography                                                          */
/* ------------------------------------------------------------------ */

export type TypographySet = {
  name: string;
  heading: { family: string; weight: number; uppercase?: boolean; spacing?: number; italic?: boolean };
  name_: { family: string; weight: number; uppercase?: boolean; spacing?: number; italic?: boolean };
  body: { family: string; weight: number };
  kicker: { family: string; weight: number; spacing: number };
  /** average glyph width as a fraction of font size — used for fit estimates */
  widthFactor: number;
};

export const TYPOGRAPHY: Record<string, TypographySet> = {
  modern_sans: {
    name: "Modern Sans Serif",
    heading: { family: "Montserrat", weight: 800 },
    name_: { family: "Montserrat", weight: 800, uppercase: true, spacing: 20 },
    body: { family: "Inter", weight: 400 },
    kicker: { family: "Montserrat", weight: 600, spacing: 300 },
    widthFactor: 0.6,
  },
  elegant_serif: {
    name: "Elegant Serif",
    heading: { family: "Playfair Display", weight: 700, italic: true },
    name_: { family: "Playfair Display", weight: 700 },
    body: { family: "Cormorant Garamond", weight: 500 },
    kicker: { family: "Cormorant Garamond", weight: 600, spacing: 400 },
    widthFactor: 0.52,
  },
  bold_display: {
    name: "Bold Display",
    heading: { family: "Archivo Black", weight: 400, uppercase: true },
    name_: { family: "Archivo Black", weight: 400, uppercase: true, spacing: -10 },
    body: { family: "Inter", weight: 500 },
    kicker: { family: "Inter", weight: 700, spacing: 250 },
    widthFactor: 0.68,
  },
  condensed: {
    name: "Condensed Typography",
    heading: { family: "Bebas Neue", weight: 400, uppercase: true, spacing: 40 },
    name_: { family: "Bebas Neue", weight: 400, uppercase: true, spacing: 30 },
    body: { family: "Oswald", weight: 300 },
    kicker: { family: "Oswald", weight: 500, spacing: 350 },
    widthFactor: 0.42,
  },
  geometric: {
    name: "Geometric Typography",
    heading: { family: "Space Grotesk", weight: 700 },
    name_: { family: "Space Grotesk", weight: 700, spacing: -20 },
    body: { family: "Poppins", weight: 400 },
    kicker: { family: "Space Grotesk", weight: 500, spacing: 300 },
    widthFactor: 0.58,
  },
  editorial: {
    name: "Editorial Typography",
    heading: { family: "DM Serif Display", weight: 400, italic: true },
    name_: { family: "DM Serif Display", weight: 400 },
    body: { family: "Inter", weight: 400 },
    kicker: { family: "Inter", weight: 600, spacing: 350 },
    widthFactor: 0.5,
  },
};

/** Fonts the renderer must load before drawing (Google Fonts families). */
export const FONT_FAMILIES = [
  "Inter:wght@300;400;500;600;700",
  "Montserrat:wght@500;600;700;800",
  "Playfair+Display:ital,wght@0,700;1,700",
  "Cormorant+Garamond:wght@500;600",
  "Archivo+Black",
  "Bebas+Neue",
  "Oswald:wght@300;500",
  "Space+Grotesk:wght@500;700",
  "Poppins:wght@400;600",
  "DM+Serif+Display:ital@0;1",
];

export const EDITOR_FONTS = [
  "Inter", "Montserrat", "Playfair Display", "Cormorant Garamond", "Archivo Black",
  "Bebas Neue", "Oswald", "Space Grotesk", "Poppins", "DM Serif Display",
];

/* ------------------------------------------------------------------ */
/* Layouts & visual elements                                           */
/* ------------------------------------------------------------------ */

export const LAYOUTS: Record<string, { name: string; needsPhoto: boolean }> = {
  centered: { name: "Centered Composition", needsPhoto: false },
  diagonal: { name: "Diagonal Composition", needsPhoto: false },
  asymmetric: { name: "Asymmetric Layout", needsPhoto: false },
  split_screen: { name: "Split Screen", needsPhoto: false },
  editorial_grid: { name: "Editorial Grid", needsPhoto: false },
  large_typography: { name: "Large Typography", needsPhoto: false },
  portrait_focus: { name: "Portrait Focus", needsPhoto: true },
  magazine_cover: { name: "Magazine Cover", needsPhoto: false },
  floating_elements: { name: "Floating Elements", needsPhoto: false },
  geometric_frame: { name: "Geometric Frame", needsPhoto: false },
  layered: { name: "Layered Composition", needsPhoto: false },
  dynamic_typography: { name: "Dynamic Typography", needsPhoto: false },
};

export const ELEMENTS: Record<string, string> = {
  abstract_shapes: "Abstract Shapes",
  light_trails: "Light Trails",
  objects_3d: "3D Objects",
  geometric_patterns: "Geometric Patterns",
  particles: "Particle Effects",
  gradient_mesh: "Gradient Mesh",
  metallic_textures: "Metallic Textures",
  cinematic_lighting: "Cinematic Lighting",
  architectural: "Architectural Elements",
};

/* ------------------------------------------------------------------ */
/* Themes                                                              */
/* ------------------------------------------------------------------ */

export type ThemeDefinition = {
  key: string;
  name: string;
  description: string;
  styles: StylePreference[];
  palette: ThemePalette;
  /** blend the organization's brand colours into accents */
  brandAware?: boolean;
  layouts: string[];
  typography: string[];
  elements: string[];
  /** category affinity, 0..1 */
  categories: Partial<Record<AchievementCategory, number>>;
  artDirection: string;
};

export const THEMES: ThemeDefinition[] = [
  {
    key: "luxury_gold",
    name: "Luxury Gold",
    description: "Black lacquer, brushed gold and ceremonial restraint.",
    styles: ["luxury", "metallic_3d"],
    palette: { background: ["#0b0b0f", "#1a1610", "#0b0b0f"], surface: "#14120d", text: "#f8f3e6", muted: "#cbbf9f", accent: "#d4af37", accent2: "#f6e27a", dark: true },
    layouts: ["centered", "geometric_frame", "portrait_focus", "layered", "asymmetric"],
    typography: ["elegant_serif", "editorial", "condensed"],
    elements: ["metallic_textures", "cinematic_lighting", "particles", "architectural"],
    categories: { awards_recognition: 1, international_awards: 1, competition_winners: 0.8, institutional_achievement: 0.7, faculty_appreciation: 0.6 },
    artDirection: "opulent black and gold, brushed metal, soft golden bokeh, ceremonial atmosphere",
  },
  {
    key: "royal_blue",
    name: "Royal Blue",
    description: "Deep sapphire with silver highlights — institutional and confident.",
    styles: ["luxury", "corporate"],
    palette: { background: ["#06123a", "#0d2a7a", "#081a52"], surface: "#0a1d5c", text: "#ffffff", muted: "#b8c6f0", accent: "#e8c766", accent2: "#7fa7ff", dark: true },
    brandAware: true,
    layouts: ["centered", "split_screen", "portrait_focus", "geometric_frame", "editorial_grid"],
    typography: ["modern_sans", "elegant_serif", "geometric"],
    elements: ["light_trails", "architectural", "gradient_mesh", "geometric_patterns"],
    categories: { institutional_achievement: 1, academic_achievement: 0.9, faculty_appreciation: 0.9, professional_recognition: 0.8, research_achievement: 0.6 },
    artDirection: "deep royal blue gradients, silver light streaks, prestigious university atmosphere",
  },
  {
    key: "neon_futuristic",
    name: "Neon Futuristic",
    description: "Electric cyan and magenta on midnight — tech-forward energy.",
    styles: ["futuristic", "creative_experimental"],
    palette: { background: ["#05010f", "#140a3a", "#020617"], surface: "#0f0a2e", text: "#f0f9ff", muted: "#a5b4fc", accent: "#22d3ee", accent2: "#e879f9", dark: true },
    layouts: ["diagonal", "dynamic_typography", "floating_elements", "asymmetric", "large_typography"],
    typography: ["geometric", "condensed", "bold_display"],
    elements: ["light_trails", "particles", "geometric_patterns", "objects_3d"],
    categories: { innovation_entrepreneurship: 1, research_achievement: 0.8, competition_winners: 0.8, student_achievement: 0.7 },
    artDirection: "neon cyan and magenta light, futuristic grid horizon, holographic glow, sci-fi atmosphere",
  },
  {
    key: "cinematic_dark",
    name: "Cinematic Dark",
    description: "Film-poster drama: deep shadows, amber key light.",
    styles: ["cinematic"],
    palette: { background: ["#050505", "#18120c", "#020202"], surface: "#111111", text: "#fafafa", muted: "#a3a3a3", accent: "#f59e0b", accent2: "#ef4444", dark: true },
    layouts: ["portrait_focus", "large_typography", "magazine_cover", "layered", "asymmetric"],
    typography: ["condensed", "bold_display", "editorial"],
    elements: ["cinematic_lighting", "light_trails", "particles"],
    categories: { sports_achievement: 1, competition_winners: 0.9, cultural_achievement: 0.8, event_appreciation: 0.8, awards_recognition: 0.6 },
    artDirection: "cinematic movie poster lighting, volumetric haze, warm amber rim light, dramatic shadows",
  },
  {
    key: "minimal_white",
    name: "Minimal White",
    description: "Generous whitespace, one confident accent.",
    styles: ["minimal"],
    palette: { background: ["#ffffff", "#f8fafc", "#f1f5f9"], surface: "#ffffff", text: "#0f172a", muted: "#64748b", accent: "#2563eb", accent2: "#0f172a", dark: false },
    brandAware: true,
    layouts: ["centered", "asymmetric", "editorial_grid", "split_screen", "portrait_focus"],
    typography: ["modern_sans", "geometric", "editorial"],
    elements: ["abstract_shapes", "geometric_patterns"],
    categories: { publications: 0.9, professional_recognition: 0.9, academic_achievement: 0.7, research_achievement: 0.7 },
    artDirection: "minimal clean white studio, soft paper texture, gentle shadow, lots of negative space",
  },
  {
    key: "abstract_geometry",
    name: "Abstract Geometry",
    description: "Bauhaus-inspired blocks, circles and bold primaries.",
    styles: ["abstract", "creative_experimental"],
    palette: { background: ["#fef3c7", "#fde68a", "#fef3c7"], surface: "#fffbeb", text: "#111827", muted: "#4b5563", accent: "#dc2626", accent2: "#1d4ed8", dark: false },
    layouts: ["asymmetric", "geometric_frame", "floating_elements", "editorial_grid", "diagonal"],
    typography: ["bold_display", "geometric", "modern_sans"],
    elements: ["abstract_shapes", "geometric_patterns"],
    categories: { student_achievement: 0.8, innovation_entrepreneurship: 0.8, cultural_achievement: 0.7, publications: 0.6 },
    artDirection: "bauhaus abstract geometric composition, flat circles and rectangles, primary colours, paper grain",
  },
  {
    key: "glassmorphism",
    name: "Glassmorphism",
    description: "Frosted panels floating over luminous gradients.",
    styles: ["futuristic", "minimal"],
    palette: { background: ["#312e81", "#7c3aed", "#0ea5e9"], surface: "rgba(255,255,255,0.14)", text: "#ffffff", muted: "#e0e7ff", accent: "#fde68a", accent2: "#67e8f9", dark: true },
    layouts: ["floating_elements", "centered", "layered", "portrait_focus", "split_screen"],
    typography: ["geometric", "modern_sans"],
    elements: ["gradient_mesh", "abstract_shapes", "particles"],
    categories: { innovation_entrepreneurship: 0.8, student_achievement: 0.8, professional_recognition: 0.6, research_achievement: 0.6 },
    artDirection: "soft glowing gradient orbs in violet and cyan, frosted glass shapes, dreamy depth of field",
  },
  {
    key: "editorial_magazine",
    name: "Editorial Magazine",
    description: "Cover-story typography with a print-magazine attitude.",
    styles: ["editorial"],
    palette: { background: ["#f5f0e8", "#ece4d6", "#f5f0e8"], surface: "#fffaf2", text: "#1c1917", muted: "#57534e", accent: "#b91c1c", accent2: "#1c1917", dark: false },
    layouts: ["magazine_cover", "editorial_grid", "portrait_focus", "large_typography", "asymmetric"],
    typography: ["editorial", "elegant_serif", "condensed"],
    elements: ["geometric_patterns", "abstract_shapes"],
    categories: { publications: 1, faculty_appreciation: 0.8, cultural_achievement: 0.7, professional_recognition: 0.7, research_achievement: 0.6 },
    artDirection: "high-end print magazine aesthetic, warm paper tones, subtle halftone texture",
  },
  {
    key: "swiss_typography",
    name: "Swiss Typography",
    description: "International Typographic Style: grid, red, black, precise.",
    styles: ["minimal", "editorial"],
    palette: { background: ["#f4f4f0", "#f4f4f0", "#e9e9e4"], surface: "#ffffff", text: "#111111", muted: "#555555", accent: "#e30613", accent2: "#111111", dark: false },
    layouts: ["editorial_grid", "large_typography", "asymmetric", "dynamic_typography", "split_screen"],
    typography: ["modern_sans", "geometric", "bold_display"],
    elements: ["geometric_patterns", "abstract_shapes"],
    categories: { publications: 0.8, research_achievement: 0.8, academic_achievement: 0.7, competition_winners: 0.6 },
    artDirection: "swiss modernist poster, strict grid, flat red and black geometry, off-white paper",
  },
  {
    key: "metallic_3d",
    name: "3D Metallic",
    description: "Chrome and titanium forms with studio reflections.",
    styles: ["metallic_3d", "futuristic", "luxury"],
    palette: { background: ["#0f172a", "#334155", "#0b1120"], surface: "#1e293b", text: "#f8fafc", muted: "#cbd5e1", accent: "#e2e8f0", accent2: "#94a3b8", dark: true },
    layouts: ["layered", "floating_elements", "centered", "diagonal", "portrait_focus"],
    typography: ["bold_display", "geometric", "condensed"],
    elements: ["objects_3d", "metallic_textures", "cinematic_lighting"],
    categories: { awards_recognition: 0.8, innovation_entrepreneurship: 0.8, international_awards: 0.7, sports_achievement: 0.6 },
    artDirection: "glossy chrome 3D abstract shapes, studio reflections, titanium and silver, dark backdrop",
  },
  {
    key: "gradient_fusion",
    name: "Gradient Fusion",
    description: "Vivid, flowing colour fields — optimistic and modern.",
    styles: ["abstract", "futuristic", "creative_experimental"],
    palette: { background: ["#ff6b6b", "#c026d3", "#4f46e5"], surface: "rgba(255,255,255,0.16)", text: "#ffffff", muted: "#fce7f3", accent: "#fef08a", accent2: "#ffffff", dark: true },
    layouts: ["dynamic_typography", "floating_elements", "centered", "diagonal", "large_typography"],
    typography: ["geometric", "bold_display", "modern_sans"],
    elements: ["gradient_mesh", "abstract_shapes", "light_trails"],
    categories: { student_achievement: 0.9, event_appreciation: 0.8, cultural_achievement: 0.8, innovation_entrepreneurship: 0.6 },
    artDirection: "fluid vibrant gradient waves, coral magenta indigo, silky abstract flow",
  },
  {
    key: "corporate_premium",
    name: "Corporate Premium",
    description: "Navy, slate and brand colour — boardroom polish.",
    styles: ["corporate", "minimal"],
    palette: { background: ["#0b1530", "#13244d", "#0b1530"], surface: "#ffffff", text: "#ffffff", muted: "#cbd5e1", accent: "#38bdf8", accent2: "#f1f5f9", dark: true },
    brandAware: true,
    layouts: ["split_screen", "editorial_grid", "portrait_focus", "asymmetric", "centered"],
    typography: ["modern_sans", "geometric"],
    elements: ["geometric_patterns", "architectural", "abstract_shapes"],
    categories: { professional_recognition: 1, institutional_achievement: 0.8, faculty_appreciation: 0.7, publications: 0.6 },
    artDirection: "premium corporate abstract, navy architectural glass facade, subtle light reflections",
  },
  {
    key: "experimental_art",
    name: "Experimental Art",
    description: "Collage energy, unexpected colour, expressive marks.",
    styles: ["creative_experimental", "abstract"],
    palette: { background: ["#111827", "#3f1d38", "#0f172a"], surface: "#1f2937", text: "#fdf4ff", muted: "#f0abfc", accent: "#a3e635", accent2: "#fb7185", dark: true },
    layouts: ["dynamic_typography", "asymmetric", "diagonal", "layered", "large_typography"],
    typography: ["bold_display", "condensed", "editorial"],
    elements: ["abstract_shapes", "particles", "light_trails", "geometric_patterns"],
    categories: { cultural_achievement: 1, student_achievement: 0.7, event_appreciation: 0.7, innovation_entrepreneurship: 0.6 },
    artDirection: "experimental mixed-media collage, expressive paint strokes, acid green and pink accents",
  },
  {
    key: "elegant_academic",
    name: "Elegant Academic",
    description: "Ivory, burgundy and crest-like ornament — heritage scholarship.",
    styles: ["luxury", "corporate", "editorial"],
    palette: { background: ["#fbf7ef", "#f3ead7", "#fbf7ef"], surface: "#fffdf8", text: "#2b1b17", muted: "#6b4f45", accent: "#7f1d1d", accent2: "#b08d57", dark: false },
    brandAware: true,
    layouts: ["centered", "geometric_frame", "portrait_focus", "editorial_grid", "split_screen"],
    typography: ["elegant_serif", "editorial"],
    elements: ["architectural", "geometric_patterns", "metallic_textures"],
    categories: { academic_achievement: 1, faculty_appreciation: 1, research_achievement: 0.8, publications: 0.8, institutional_achievement: 0.7 },
    artDirection: "classic academic heritage, ivory parchment, gothic arches, subtle gold filigree",
  },
  {
    key: "modern_pop_art",
    name: "Modern Pop Art",
    description: "Halftones, punchy colour blocks and comic-book confidence.",
    styles: ["creative_experimental", "abstract"],
    palette: { background: ["#facc15", "#fde047", "#facc15"], surface: "#ffffff", text: "#111111", muted: "#1f2937", accent: "#ec4899", accent2: "#2563eb", dark: false },
    layouts: ["dynamic_typography", "diagonal", "floating_elements", "magazine_cover", "large_typography"],
    typography: ["bold_display", "condensed"],
    elements: ["geometric_patterns", "abstract_shapes", "particles"],
    categories: { sports_achievement: 0.8, student_achievement: 0.8, competition_winners: 0.8, event_appreciation: 0.7 },
    artDirection: "modern pop art, halftone dots, bold flat colour blocks, comic burst shapes",
  },
];

export const THEME_MAP = Object.fromEntries(THEMES.map((t) => [t.key, t])) as Record<string, ThemeDefinition>;

export const STYLE_OPTIONS: { value: StylePreference; label: string; hint: string }[] = [
  { value: "auto", label: "AI Auto Select", hint: "Let the engine choose per concept" },
  { value: "luxury", label: "Luxury", hint: "Gold, sapphire, ceremonial" },
  { value: "minimal", label: "Minimal", hint: "Whitespace and precision" },
  { value: "futuristic", label: "Futuristic", hint: "Neon, glass, tech" },
  { value: "cinematic", label: "Cinematic", hint: "Film-poster drama" },
  { value: "editorial", label: "Editorial", hint: "Magazine typography" },
  { value: "abstract", label: "Abstract", hint: "Shapes and colour fields" },
  { value: "corporate", label: "Corporate", hint: "Boardroom polish" },
  { value: "metallic_3d", label: "3D Metallic", hint: "Chrome and studio light" },
  { value: "creative_experimental", label: "Creative Experimental", hint: "Bold and unexpected" },
];
