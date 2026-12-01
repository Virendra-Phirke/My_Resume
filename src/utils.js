/**
 * Pure data, JSON parsing/formatting, and sanitization helpers.
 */

export const SECTION_ORDER = [
  "summary",
  "skills",
  "experience",
  "projects",
  "education",
  "certifications",
  "github",
  "languages",
  "custom"
];

export const DEFAULT_HEADINGS = {
  summary: "PROFESSIONAL SUMMARY",
  skills: "TECHNICAL SKILLS",
  experience: "WORK EXPERIENCE",
  projects: "PROJECTS",
  education: "EDUCATION",
  certifications: "CERTIFICATIONS",
  github: "GITHUB PROFILE",
  languages: "LANGUAGES"
};

export const KNOWN_KEYS = new Set([
  "name",
  "subtitle",
  "contact",
  "personalInfo",
  "referees",
  "signatureLocation",
  "headings",
  "order",
  "summary",
  "profile",
  "skills",
  "technicalSkills",
  "experience",
  "workExperience",
  "projects",
  "education",
  "certifications",
  "github",
  "languages",
  "custom",
  "achievements"
]);

export const str = (v) => (v == null ? "" : String(v));
export const arr = (v) => (Array.isArray(v) ? v : []);
export const isObj = (v) => Boolean(v && typeof v === "object" && !Array.isArray(v));
export const asList = (v) =>
  Array.isArray(v)
    ? v.filter((x) => x != null && x !== "")
    : v == null || v === ""
      ? []
      : [v];
export const asText = (v, sep) =>
  Array.isArray(v) ? v.join(sep == null ? ", " : sep) : str(v);

/**
 * Validate external URLs to allow only http(s) or mailto links.
 */
export function sanitizeUrl(url) {
  if (!url) return null;
  const trimmed = String(url).trim();
  return /^(https?:\/\/|mailto:)/i.test(trimmed) ? trimmed : null;
}

/**
 * Flatten categorized or plain skills into a single array of skill strings.
 */
export function getFlatSkills(skills) {
  const list = [];
  if (isObj(skills) && !Array.isArray(skills)) {
    Object.values(skills).forEach((val) => {
      asText(val)
        .split(/[,·]+/)
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((x) => list.push(x));
    });
    return list;
  }

  asList(skills).forEach((s) => {
    if (isObj(s) && (s.value != null || s.skills != null)) {
      asText(s.value != null ? s.value : s.skills)
        .split(/[,·]+/)
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((x) => list.push(x));
    } else if (isObj(s) && s.name) {
      list.push(str(s.name));
    } else if (s != null && s !== "") {
      str(s)
        .split(/[,·]+/)
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((x) => list.push(x));
    }
  });
  return list;
}

/**
 * Strip markdown code fences (```json ... ```) pasted from AI responses.
 */
export function cleanJsonText(raw) {
  if (!raw) return "";
  let cleaned = String(raw).trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\r?\n?/, "")
      .replace(/\r?\n?```$/, "")
      .trim();
  }
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)\s*```/.exec(cleaned);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  return cleaned;
}

/**
 * Parse JSON while tolerating markdown fences and trailing commas.
 */
export function parseJsonRelaxed(raw) {
  const cleaned = cleanJsonText(raw);
  try {
    return { data: JSON.parse(cleaned), cleaned };
  } catch (firstErr) {
    try {
      const noTrailingCommas = cleaned.replace(/,(\s*[\]}])/g, "$1");
      return { data: JSON.parse(noTrailingCommas), cleaned: noTrailingCommas };
    } catch (_) {
      throw firstErr;
    }
  }
}

/**
 * Pretty-print resume JSON with blank lines separating top-level keys.
 */
export function formatResumeJSON(raw) {
  const { data } =
    typeof raw === "string" ? parseJsonRelaxed(raw) : { data: raw };
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Top level must be a JSON object { … }");
  }

  const jsonStr = JSON.stringify(data, null, 2);
  const lines = jsonStr.split("\n");
  const formatted = [];
  let isFirstTopKey = true;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^  "[a-zA-Z0-9_-]+":/.test(line)) {
      if (!isFirstTopKey) {
        formatted.push("");
      }
      isFirstTopKey = false;
    }
    formatted.push(line);
  }

  return formatted.join("\n");
}

/**
 * Encode a JSON-serializable object into URL-safe Base64 (UTF-8 safe).
 */
export function encodeSharePayload(payload) {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Decode a URL-safe Base64 share payload back into an object.
 */
export function decodeSharePayload(encoded) {
  const b64 = String(encoded || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

/**
 * Safely prepend https:// to URL fields missing a protocol (skipping unsafe schemes).
 * Returns { data: clonedResumeData, fixedCount }.
 */
export function normalizeResumeUrls(source) {
  if (!isObj(source)) return { data: source, fixedCount: 0 };
  const data = structuredClone(source);
  let fixedCount = 0;

  const fixField = (obj, key) => {
    if (!isObj(obj) || typeof obj[key] !== "string") return;
    const raw = obj[key].trim();
    if (!raw) return;
    if (/^(https?:\/\/|mailto:)/i.test(raw)) return;
    if (/^(javascript|data|vbscript|file):/i.test(raw)) return;
    if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(raw)) {
      obj[key] = "https://" + raw;
      fixedCount++;
    }
  };

  if (isObj(data.contact)) {
    ["websiteUrl", "linkedinUrl", "githubUrl", "portfolioUrl"].forEach((k) =>
      fixField(data.contact, k)
    );
  }
  if (isObj(data.github)) fixField(data.github, "url");
  if (Array.isArray(data.projects)) {
    data.projects.forEach((p) => {
      fixField(p, "url");
      fixField(p, "linkUrl");
    });
  }

  return { data, fixedCount };
}
