/**
 * Client-side ATS bullet quality & Job Description keyword matcher.
 */

import { asList, asText, getFlatSkills, isObj, str } from "./utils.js";

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "can",
  "could", "do", "does", "done", "for", "from", "had", "has", "have", "having",
  "he", "her", "here", "his", "how", "i", "if", "in", "into", "is", "it", "its",
  "may", "might", "more", "most", "must", "my", "no", "not", "of", "on", "or",
  "other", "our", "out", "over", "own", "per", "she", "should", "so", "some",
  "such", "than", "that", "the", "their", "them", "then", "there", "these",
  "they", "this", "those", "through", "to", "too", "under", "up", "us", "use",
  "using", "very", "was", "we", "were", "what", "when", "where", "which",
  "while", "who", "will", "with", "would", "you", "your",
  // Common JD boilerplate
  "ability", "able", "about", "across", "apply", "application", "applications",
  "based", "best", "both", "build", "building", "candidate", "candidates",
  "collaborate", "company", "create", "day", "degree", "deliver", "demonstrated",
  "description", "design", "develop", "developer", "developing", "development",
  "different", "duties", "effectively", "end", "engineer", "engineering",
  "ensure", "environment", "equal", "etc", "excellent", "experience",
  "experienced", "familiarity", "fast", "full", "good", "great", "help",
  "high", "ideal", "including", "industry", "job", "join", "knowledge",
  "large", "level", "looking", "maintain", "make", "manage", "minimum",
  "modern", "multiple", "need", "new", "nice", "one", "opportunity", "part",
  "plus", "position", "practices", "preferred", "problem", "product", "products",
  "proven", "qualifications", "quality", "real", "related", "relevant",
  "required", "requirements", "responsibilities", "role", "roles", "scale",
  "seeking", "senior", "skills", "software", "solutions", "solving", "stack",
  "strong", "support", "system", "systems", "team", "teams", "technical",
  "technologies", "technology", "time", "tools", "understanding", "user",
  "users", "various", "well", "work", "working", "write", "written", "year",
  "years"
]);

const ACTION_VERBS = new Set([
  "accelerated", "achieved", "administered", "analysed", "analyzed",
  "architected", "automated", "built", "championed", "collaborated",
  "consolidated", "coordinated", "created", "decreased", "delivered",
  "deployed", "designed", "developed", "devised", "diagnosed", "directed",
  "drove", "eliminated", "enabled", "engineered", "enhanced", "established",
  "evaluated", "executed", "expanded", "expedited", "facilitated", "founded",
  "generated", "guided", "headed", "identified", "implemented", "improved",
  "increased", "influenced", "initiated", "innovated", "integrated",
  "introduced", "launched", "led", "maintained", "managed", "mentored",
  "migrated", "minimized", "modernized", "monitored", "negotiated",
  "optimised", "optimized", "orchestrated", "organised", "organized",
  "oversaw", "partnered", "pioneered", "planned", "presented", "prioritized",
  "produced", "programmed", "published", "re-architected", "rebuilt",
  "reduced", "refactored", "refined", "released", "remediated", "replaced",
  "researched", "resolved", "restructured", "revamped", "reviewed", "scaled",
  "secured", "shipped", "simplified", "solved", "spearheaded", "standardized",
  "streamlined", "strengthened", "structured", "supervised", "supported",
  "tested", "trained", "transformed", "tuned", "unified", "upgraded",
  "validated", "verified"
]);

const MULTI_WORD_TERMS = [
  "react.js", "next.js", "node.js", "express.js", "vue.js", "tailwind css",
  "rest api", "rest apis", "graphql", "postgresql", "ci/cd", "machine learning",
  "deep learning", "data analysis", "data science", "computer vision",
  "web performance", "unit testing", "e2e testing", "role-based access",
  "system design", "micro-frontends", "microservices", "cloud computing",
  "google cloud", "aws lambda", "react query", "spring boot", "ruby on rails"
];

/**
 * Collect all searchable resume text into one lowercase string.
 */
export function extractResumeText(d) {
  if (!isObj(d)) return "";
  const chunks = [
    d.name,
    d.subtitle,
    asText(d.summary || d.profile, " "),
    getFlatSkills(d.skills || d.technicalSkills).join(" ")
  ];

  asList(d.experience || d.workExperience).forEach((e) => {
    if (!isObj(e)) return;
    chunks.push(
      e.role || e.title,
      e.company || e.employer,
      asText(e.bullets || e.responsibilities || e.description, " ")
    );
  });

  asList(d.projects).forEach((p) => {
    if (!isObj(p)) return;
    chunks.push(
      p.title || p.name,
      asText(p.tech || p.technologies || p.stack, " "),
      asText(p.bullets || p.description, " ")
    );
  });

  asList(d.education).forEach((ed) => {
    if (!isObj(ed)) return;
    chunks.push(ed.degree || ed.title, ed.institution || ed.school);
  });

  asList(d.certifications).forEach((c) => {
    chunks.push(isObj(c) ? [c.name, c.title, c.issuer].join(" ") : str(c));
  });

  asList(d.languages).forEach((l) => {
    chunks.push(isObj(l) ? `${l.name || ""} ${l.level || ""}` : str(l));
  });

  asList(d.custom).forEach((sec) => {
    if (!isObj(sec)) return;
    chunks.push(
      sec.heading || sec.title,
      asText(sec.text, " "),
      asText(sec.bullets, " ")
    );
    asList(sec.rows).forEach((r) => {
      chunks.push(isObj(r) ? `${r.label || ""} ${r.value || ""}` : str(r));
    });
  });

  return chunks.filter(Boolean).join(" ").toLowerCase();
}

/**
 * Inspect resume bullets for action-verb openings and quantified impact.
 */
export function analyzeBullets(d) {
  const bullets = [];
  asList(d && (d.experience || d.workExperience)).forEach((e) => {
    if (isObj(e)) {
      asList(e.bullets || e.responsibilities || e.description || e.achievements).forEach(
        (b) => bullets.push(str(b).trim())
      );
    }
  });
  asList(d && d.projects).forEach((p) => {
    if (isObj(p)) {
      asList(p.bullets || p.description || p.points).forEach((b) =>
        bullets.push(str(b).trim())
      );
    }
  });

  const cleanBullets = bullets.filter(Boolean);
  let actionVerbCount = 0;
  let quantifiedCount = 0;

  cleanBullets.forEach((b) => {
    const firstWord = b
      .toLowerCase()
      .replace(/^[^a-z]+/, "")
      .split(/\s+/)[0];
    if (ACTION_VERBS.has(firstWord)) actionVerbCount++;
    if (/\d+(?:\.\d+)?\s*(?:%|\+|x|k|m|ms|s|sec|hrs|hours|days|users|clients|ms)/i.test(b) || /\$\d+/.test(b) || /\b\d{2,}\b/.test(b)) {
      quantifiedCount++;
    }
  });

  return {
    total: cleanBullets.length,
    actionVerbCount,
    quantifiedCount
  };
}

/**
 * Extract prioritized keywords from a job description and compare against resume text.
 */
export function analyzeJobDescription(d, jdText) {
  const raw = str(jdText).trim();
  const bulletStats = analyzeBullets(d);
  if (!raw) {
    return {
      hasJD: false,
      score: null,
      matched: [],
      missing: [],
      bulletStats
    };
  }

  const jdLower = raw.toLowerCase();
  const resumeText = extractResumeText(d);

  // Build normalized token set for exact token matching
  const resumeTokens = new Set(
    resumeText.split(/[^a-z0-9.+#/-]+/).filter(Boolean)
  );

  const candidates = new Map();

  // 1. Multi-word domain phrases
  MULTI_WORD_TERMS.forEach((phrase) => {
    if (jdLower.includes(phrase)) {
      candidates.set(phrase, 3);
    }
  });

  // 2. Single-word / tech tokens (allow +, #, ., / inside tokens like c++, c#, ci/cd)
  const words = jdLower.split(/[^a-z0-9.+#/-]+/).filter(Boolean);
  words.forEach((w) => {
    const clean = w.replace(/^[./-]+|[./-]+$/g, "");
    if (!clean || clean.length < 2) return;
    if (STOP_WORDS.has(clean)) return;
    if (/^\d+$/.test(clean)) return;
    const weight = /[+#./]|\d/.test(clean) ? 2 : 1;
    candidates.set(clean, (candidates.get(clean) || 0) + weight);
  });

  // Sort by frequency/weight and cap to top 32 keywords
  const sorted = [...candidates.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 32)
    .map(([kw]) => kw);

  const matched = [];
  const missing = [];

  sorted.forEach((kw) => {
    const isHit = kw.includes(" ")
      ? resumeText.includes(kw)
      : resumeTokens.has(kw) ||
        resumeText.includes(kw + ".js") ||
        resumeTokens.has(kw.replace(/\.js$/, ""));
    if (isHit) matched.push(kw);
    else missing.push(kw);
  });

  const score = sorted.length
    ? Math.round((matched.length / sorted.length) * 100)
    : 0;

  return {
    hasJD: true,
    score,
    matched,
    missing,
    bulletStats
  };
}

/**
 * Produce a linear plain-text reading order approximating what an ATS parser
 * extracts from the rendered DOM or canonical resume data.
 */
export function extractAtsReadingOrder(d, formatId = "original") {
  if (!isObj(d)) return "";
  const lines = [];
  if (d.name) lines.push(str(d.name));
  if (d.subtitle) lines.push(str(d.subtitle));

  const c = isObj(d.contact) ? d.contact : {};
  const contactLine = [c.location, c.phone, c.email, c.linkedin, c.github, c.website]
    .filter(Boolean)
    .join(" | ");
  if (contactLine) lines.push(contactLine);

  if ((formatId === "uae" || formatId === "germany") && isObj(d.personalInfo)) {
    const piEntries = Object.entries(d.personalInfo).filter(([, v]) => v);
    if (piEntries.length) {
      lines.push("", "PERSONAL INFORMATION");
      piEntries.forEach(([k, v]) => lines.push(`${k}: ${v}`));
    }
  }

  const sectionOrder = Array.isArray(d.order) && d.order.length
    ? d.order
    : ["summary", "skills", "experience", "projects", "education", "certifications", "github", "languages", "custom"];

  const emitSection = {
    summary() {
      const txt = d.summary || d.profile;
      if (!txt) return;
      lines.push("", "SUMMARY", asText(txt, " "));
    },
    skills() {
      const s = d.skills || d.technicalSkills;
      if (!asList(s).length && !isObj(s)) return;
      lines.push("", "SKILLS");
      if (isObj(s) && !Array.isArray(s)) {
        Object.entries(s).forEach(([k, v]) => lines.push(`${k}: ${asText(v)}`));
      } else {
        asList(s).forEach((item) => {
          if (isObj(item)) lines.push(`${item.label || item.category || "Skills"}: ${asText(item.value ?? item.skills)}`);
          else lines.push(str(item));
        });
      }
    },
    experience() {
      const list = asList(d.experience || d.workExperience).filter(isObj);
      if (!list.length) return;
      lines.push("", "EXPERIENCE");
      list.forEach((e) => {
        lines.push(`${e.role || e.title || ""} — ${e.company || e.employer || ""} (${e.dates || e.period || ""})`);
        asList(e.bullets || e.responsibilities || e.description).forEach((b) => lines.push(`• ${str(b)}`));
      });
    },
    projects() {
      const list = asList(d.projects).filter(isObj);
      if (!list.length) return;
      lines.push("", "PROJECTS");
      list.forEach((p) => {
        lines.push(`${p.title || p.name || ""}${p.tech ? ` [${asText(p.tech, ", ")}]` : ""}`);
        asList(p.bullets || p.description).forEach((b) => lines.push(`• ${str(b)}`));
      });
    },
    education() {
      const list = asList(d.education).filter(isObj);
      if (!list.length) return;
      lines.push("", "EDUCATION");
      list.forEach((e) => {
        lines.push(`${e.degree || e.title || ""} — ${e.institution || e.school || ""} (${e.year || e.dates || ""})`);
      });
    },
    certifications() {
      const list = asList(d.certifications);
      if (!list.length) return;
      lines.push("", "CERTIFICATIONS");
      list.forEach((cItem) => lines.push(`• ${isObj(cItem) ? [cItem.name || cItem.title, cItem.issuer, cItem.year].filter(Boolean).join(" — ") : str(cItem)}`));
    },
    github() {
      if (!isObj(d.github) || !(d.github.link || d.github.text || d.github.url)) return;
      lines.push("", "GITHUB", [d.github.link || d.github.url, d.github.text].filter(Boolean).join(" — "));
    },
    languages() {
      const list = asList(d.languages);
      if (!list.length) return;
      lines.push("", "LANGUAGES", list.map((l) => (isObj(l) ? `${l.name}${l.level ? ` (${l.level})` : ""}` : str(l))).join(" | "));
    },
    custom() {
      asList(d.custom).filter(isObj).forEach((sec) => {
        lines.push("", str(sec.heading || sec.title || "ADDITIONAL INFORMATION").toUpperCase());
        if (sec.text) lines.push(asText(sec.text, " "));
        asList(sec.rows).forEach((r) => lines.push(isObj(r) ? `${r.label}: ${r.value}` : str(r)));
        asList(sec.bullets).forEach((b) => lines.push(`• ${str(b)}`));
      });
    }
  };

  sectionOrder.forEach((k) => emitSection[k] && emitSection[k]());
  return lines.join("\n").trim();
}
