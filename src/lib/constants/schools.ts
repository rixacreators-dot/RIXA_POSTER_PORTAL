/** Schools offered in the "Add school" dropdown (Administration → Organizations). */
export const SCHOOL_OPTIONS = [
  "Quantum Science Computing & AI",
  "Engineering and Emerging Technology",
  "School of Law",
  "School of Business",
  "School of Commerce",
  "Applied Bioscience & Food Tech",
  "School of Liberal Arts and Science",
  "Fashion Design, Media & Performing Arts",
  "Behavioural Science & Psychology",
] as const;

export type DepartmentGroup = { label: string; departments: readonly string[] };

/**
 * Department dropdown options per school. Schools not listed here get a
 * free-text department name instead of a dropdown.
 */
export const DEPARTMENT_OPTIONS: Record<string, readonly DepartmentGroup[]> = {
  "Quantum Science Computing & AI": [
    {
      label: "B.Sc. Programmes (UG · 3 years)",
      departments: [
        "B.Sc. Artificial Intelligence and Machine Learning",
        "B.Sc. Computer Science (Artificial Intelligence & Data Science)",
        "B.Sc. Computer Science with Cyber Security",
        "B.Sc. Computer Science",
        "B.Sc. Computer Technology (Generative AI)",
        "B.Sc. Digital and Cyber Forensic Science",
        "B.Sc. Information Technology",
      ],
    },
    {
      label: "BCA Programmes (UG · 3 years)",
      departments: ["BCA Artificial Intelligence", "BCA (Bachelor of Computer Applications)"],
    },
    {
      label: "Postgraduate Programmes (PG · 2 years)",
      departments: ["M.Sc. Artificial Intelligence & Data Science", "M.Sc. Computer Science", "M.Sc. Data Science and Business Analysis"],
    },
    {
      label: "Doctoral Programmes (Ph.D.)",
      departments: ["Ph.D. Computer Science & Information"],
    },
  ],
  "Fashion Design, Media & Performing Arts": [
    {
      label: "B.Sc. Programmes (UG · 3 years)",
      departments: ["B.Sc. Fashion Design", "B.Sc. Visual Communication"],
    },
    {
      label: "Postgraduate Programmes (PG · 2 years)",
      departments: ["M.A. Journalism and Mass Communication"],
    },
    {
      label: "Doctoral Programmes (Ph.D.)",
      departments: ["Ph.D. Visual Communication", "Ph.D. Costume Design & Fashion", "Ph.D. Journalism"],
    },
  ],
};

/** Loose key for matching school names: ignores case, "&" vs "and", a leading "School of" and punctuation. */
const schoolKey = (name: string) =>
  name.toLowerCase().replace(/&/g, " and ").replace(/^\s*school of\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Preset department groups for a school, or null for a free-text department name. */
export function departmentOptionsFor(schoolName: string | null | undefined): readonly DepartmentGroup[] | null {
  if (!schoolName) return null;
  const wanted = schoolKey(schoolName);
  const key = Object.keys(DEPARTMENT_OPTIONS).find((k) => schoolKey(k) === wanted);
  return key ? DEPARTMENT_OPTIONS[key] : null;
}
