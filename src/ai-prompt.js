/**
 * Builds country-aware AI tailoring prompts using resume-formats guidance.
 */

import { getFormatGuidanceSummary } from "../resume-formats/shared/normalize-profile.js";

/**
 * Construct an executive resume tailoring prompt containing the active
 * country's formatting conventions, schema template, current JSON, and JD.
 */
export function buildTailoringPrompt({
  formatId = "original",
  currentJson = "",
  jobDescription = ""
} = {}) {
  const countryBlock =
    formatId === "original"
      ? "Target Layout: Original A4 ATS-friendly single-column resume."
      : getFormatGuidanceSummary(formatId);

  const jdText = String(jobDescription || "").trim() ||
    "<Paste the Job Description or Target Role requirements here>";

  return [
    "Act as an expert executive resume writer and ATS specialist.",
    "Rewrite and tailor my resume for the target job description provided below.",
    "Return ONLY a single valid JSON object (no markdown formatting, no code backticks, no conversational preamble or outro) adhering precisely to the schema below.",
    "",
    "=== ACTIVE COUNTRY FORMAT & CONVENTIONS ===",
    countryBlock,
    "",
    "=== REQUIREMENTS & BEST PRACTICES ===",
    "1. Truthful & Impact-Driven: Preserve real employers, dates, and degrees. Quantify achievements (metrics, %, performance gains).",
    "2. Length & Formatting: Respect the active country target length above. Write 3–4 impactful, active-verb bullets per project or job.",
    "3. Project Integrity: Each project MUST include its title, live link/URL (if available), tech stack, and 2–4 outcome-oriented bullets.",
    "4. Country & ATS Compatibility: Preserve \"personalInfo\" (Nationality, Visa Status, Notice Period) for UAE/Germany formats; \"referees\" for UK/Australia; clean categorized \"skills\".",
    "5. Pure JSON: Return ONLY parseable JSON so it can be loaded directly into the resume builder.",
    "",
    "=== JSON SCHEMA TEMPLATE ===",
    "{",
    '  "name": "CANDIDATE NAME",',
    '  "subtitle": "Target Role Title",',
    '  "contact": {',
    '    "location": "City, Country",',
    '    "email": "email@example.com",',
    '    "phone": "+1 234 567 8900",',
    '    "website": "example.com",',
    '    "websiteUrl": "https://example.com",',
    '    "github": "github.com/username",',
    '    "githubUrl": "https://github.com/username",',
    '    "linkedin": "linkedin.com/in/username",',
    '    "linkedinUrl": "https://linkedin.com/in/username"',
    "  },",
    '  "personalInfo": {',
    '    "Nationality": "Your Nationality",',
    '    "Visa Status": "Your Visa Status",',
    '    "Notice Period": "Immediate / 30 Days"',
    "  },",
    '  "summary": "2–3 sentence high-impact summary tailored to the target role.",',
    '  "skills": [',
    '    { "label": "Programming Languages", "value": "TypeScript, JavaScript, Python" },',
    '    { "label": "Frontend Development", "value": "React.js, Next.js, Tailwind CSS" }',
    "  ],",
    '  "experience": [',
    "    {",
    '      "role": "Role / Job Title",',
    '      "company": "Company Name",',
    '      "location": "City, Country",',
    '      "dates": "Jan 2024 – Present",',
    '      "bullets": [',
    '        "Accomplished [X] as measured by [Y] by doing [Z]."',
    "      ]",
    "    }",
    "  ],",
    '  "projects": [',
    "    {",
    '      "title": "Project Name — Brief One-Line Tagline",',
    '      "link": "demo.example.com",',
    '      "url": "https://demo.example.com",',
    '      "tech": "React.js · Node.js · PostgreSQL",',
    '      "bullets": [',
    '        "Built and deployed X achieving Y."',
    "      ]",
    "    }",
    "  ],",
    '  "education": [',
    "    {",
    '      "degree": "B.E. in Computer Science Engineering",',
    '      "year": "2026",',
    '      "institution": "University / College Name, City",',
    '      "gradeLabel": "CGPA:",',
    '      "grade": "8.21"',
    "    }",
    "  ],",
    '  "certifications": ["Certification Name (Issuer)"],',
    '  "languages": [{ "name": "English", "level": "Fluent" }],',
    '  "custom": [{ "heading": "Key Achievements", "bullets": ["Measurable achievement."] }],',
    '  "referees": "Available upon request"',
    "}",
    "",
    "=== CURRENT RESUME DATA ===",
    currentJson,
    "",
    "=== TARGET ROLE / JOB DESCRIPTION ===",
    jdText
  ].join("\n");
}

/**
 * Construct a country-aware cover letter prompt using the active format's
 * tone, spelling convention, and candidate resume JSON.
 */
export function buildCoverLetterPrompt({
  formatId = "original",
  currentJson = "",
  jobDescription = ""
} = {}) {
  const countryBlock =
    formatId === "original"
      ? "Target Region: International standard English cover letter (concise, 3–4 paragraphs)."
      : getFormatGuidanceSummary(formatId);

  const jdText =
    String(jobDescription || "").trim() ||
    "<Paste the Job Description or Target Role requirements here>";

  return [
    "Act as an executive career coach and hiring specialist.",
    "Write a tailored, high-impact cover letter for the target job description below using ONLY verified facts from my resume JSON.",
    "",
    "=== ACTIVE COUNTRY CONVENTIONS ===",
    countryBlock,
    "",
    "=== COVER LETTER GUIDELINES ===",
    "1. Structure: Hook (why this role/company), Proof (2–3 quantified achievements mapped to JD needs), Close (call to action).",
    "2. Tone & Spelling: Match the active country's spelling convention (US vs British/Indian/Australian English; formal 'Sie' if writing in German).",
    "3. Length: 250–350 words (single page), crisp and free of clichés.",
    "4. Truthfulness: Do not invent companies, metrics, or credentials not present in the resume JSON.",
    "",
    "=== CANDIDATE RESUME JSON ===",
    currentJson,
    "",
    "=== TARGET JOB DESCRIPTION ===",
    jdText
  ].join("\n");
}
