/**
 * Schema validation and country-aware readiness linting.
 */

import { RESUME_FORMATS } from "../resume-formats/registry.js";
import { KNOWN_KEYS, asList, isObj, str } from "./utils.js";

/**
 * Return concise schema warnings for typos/type errors (preserves object skills).
 */
export function lint(d) {
  const warnings = [];
  if (!isObj(d)) return ["Top-level resume data must be an object."];

  Object.keys(d).forEach((k) => {
    if (!KNOWN_KEYS.has(k)) {
      warnings.push("unknown key “" + k + "” (ignored)");
    }
  });

  ["experience", "projects", "education", "certifications", "languages", "custom"].forEach(
    (k) => {
      if (d[k] != null && !Array.isArray(d[k])) {
        warnings.push("“" + k + "” should be a list [ … ]");
      }
    }
  );

  if (d.skills != null && !Array.isArray(d.skills) && !isObj(d.skills)) {
    warnings.push("“skills” should be a list [ … ] or categorized object { … }");
  }

  const checkUrlField = (val, label) => {
    const s = str(val).trim();
    if (s && !/^https?:\/\//i.test(s)) {
      warnings.push(`${label} should start with https:// to stay clickable in PDF`);
    }
  };
  if (isObj(d.contact)) {
    ["websiteUrl", "linkedinUrl", "githubUrl", "portfolioUrl"].forEach((k) =>
      checkUrlField(d.contact[k], `contact.${k}`)
    );
  }
  if (isObj(d.github)) checkUrlField(d.github.url, "github.url");
  asList(d.projects).forEach((p, i) => {
    if (isObj(p) && (p.url || p.linkUrl)) {
      checkUrlField(p.url || p.linkUrl, `projects[${i}].url`);
    }
  });

  return warnings;
}

/**
 * Evaluate resume content against the selected country profile's guidance.
 * Returns { ok: string[], warn: string[] } without mutating resume data.
 */
export function evaluateCountryCompliance(
  d,
  formatId = "original",
  { hasPhoto = false, estimatedPages = 1, exportMode = "visual" } = {}
) {
  const ok = [];
  const warn = [];

  if (!isObj(d)) return { ok, warn };

  if (formatId === "original") {
    if (estimatedPages <= 1) ok.push("Fits cleanly on 1 A4 page.");
    else warn.push(`Currently ${estimatedPages} pages; consider Compact density if aiming for 1 page.`);
    return { ok, warn };
  }

  const profile = RESUME_FORMATS[formatId];
  if (!profile) return { ok, warn };

  const g = profile.guidance || {};

  // Page count check
  if (g.targetLength) {
    if (estimatedPages <= g.targetLength) {
      ok.push(
        `Length (${estimatedPages} page${estimatedPages > 1 ? "s" : ""}) fits ${profile.label}'s ${g.targetLength}-page target.`
      );
    } else {
      warn.push(
        `${profile.label} (${profile.documentName}) recommends ≤ ${g.targetLength} page${g.targetLength > 1 ? "s" : ""}, currently ${estimatedPages}.`
      );
    }
  }

  // Photo guidance check
  if (g.photo === false) {
    if (hasPhoto && exportMode !== "ats") {
      warn.push(
        `${profile.label} normally omits photos for anti-discrimination/ATS compliance (switch to ATS Clean mode or remove photo).`
      );
    } else {
      ok.push(`Photo omitted — aligns with ${profile.label} norms.`);
    }
  } else if (hasPhoto || exportMode === "visual") {
    if (g.photo === "optional" || g.photo === "optional-common") {
      ok.push(
        hasPhoto
          ? `Photo included — common for ${profile.label} applications.`
          : `Photo is optional for ${profile.label}; you can upload a headshot if desired.`
      );
    }
  }

  // UAE Professional Information check
  if (formatId === "uae") {
    const pi = isObj(d.personalInfo) ? d.personalInfo : {};
    const keys = Object.keys(pi).map((k) => k.toLowerCase());
    const missing = ["nationality", "visa", "notice"].filter(
      (req) => !keys.some((k) => k.includes(req))
    );
    if (missing.length) {
      warn.push(
        `UAE CVs typically include Nationality, Visa Status, and Notice Period in personalInfo.`
      );
    } else {
      ok.push("UAE Professional Information block (Nationality, Visa, Notice Period) is present.");
    }
  }

  // Australia Referees check
  if (formatId === "australia") {
    if (str(d.referees).trim()) {
      ok.push("Referees notice is included for Australian resume conventions.");
    } else {
      warn.push("Australian resumes typically include a Referees note (e.g. 'Available upon request').");
    }
  }

  // India CGPA check
  if (formatId === "india") {
    const edu = asList(d.education).filter(isObj);
    const hasGrade = edu.some((e) => str(e.grade || e.cgpa || e.gpa).trim());
    if (edu.length && !hasGrade) {
      warn.push("Indian recruiters usually expect CGPA or percentage under Education.");
    } else if (hasGrade) {
      ok.push("Education includes CGPA/percentage as expected in India.");
    }
  }

  // Contact essentials check
  const c = isObj(d.contact) ? d.contact : {};
  if (!str(c.email).trim() || !str(c.phone).trim()) {
    warn.push("Include both email and phone in contact details.");
  }
  if (!str(c.linkedin || c.linkedinUrl).trim()) {
    warn.push("Adding a LinkedIn profile link strengthens recruiter trust.");
  }

  return { ok, warn };
}
