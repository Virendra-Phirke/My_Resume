import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { RESUME_FORMATS, RESUME_FORMAT_OPTIONS } from "../resume-formats/registry.js";
import {
  getResumeFormat,
  resolveResumePresentation,
  getFormatGuidanceSummary
} from "../resume-formats/shared/normalize-profile.js";
import {
  cleanJsonText,
  parseJsonRelaxed,
  formatResumeJSON,
  getFlatSkills,
  sanitizeUrl,
  encodeSharePayload,
  decodeSharePayload,
  normalizeResumeUrls
} from "../src/utils.js";
import { getPageSpec, lengthToPt, parseMargins, ptToDxa } from "../src/page-metrics.js";
import { resolveWordFontName } from "../src/docx-export.js";
import { lint, evaluateCountryCompliance } from "../src/lint.js";
import { analyzeJobDescription, analyzeBullets, extractAtsReadingOrder } from "../src/analyzer.js";
import { createProfileStore } from "../src/storage.js";
import { buildTailoringPrompt, buildCoverLetterPrompt } from "../src/ai-prompt.js";
import { ROLE_PRESETS } from "../src/templates.js";
import { diffProfiles } from "../src/diff.js";

test("all 7 country profiles resolve and unknown IDs fall back safely", () => {
  const ids = ["us", "uk", "canada", "australia", "germany", "uae", "india"];
  assert.equal(RESUME_FORMAT_OPTIONS.length, ids.length);
  for (const id of ids) {
    const fmt = getResumeFormat(id);
    assert.equal(fmt.id, id);
    assert.ok(fmt.page.width);
    assert.ok(fmt.sections.order.length > 0);
  }
  const fallback = getResumeFormat("nonexistent-country");
  assert.equal(fallback.id, "india");
});

test("resolveResumePresentation does not mutate source JSON and respects overrides", () => {
  const original = {
    name: "Jane Doe",
    order: ["projects", "skills"],
    headings: {
      summary: "PROFESSIONAL SUMMARY", // baseline => overridden by country default
      skills: "MY CUSTOM STACK" // custom => preserved
    }
  };
  const snapshot = JSON.stringify(original);
  const res = resolveResumePresentation(original, "uk");

  assert.equal(JSON.stringify(original), snapshot);
  assert.deepEqual(res.data.order, ["projects", "skills"]);
  assert.equal(res.data.headings.summary, "Personal Profile");
  assert.equal(res.data.headings.skills, "MY CUSTOM STACK");
});

test("resolveResumePresentation applies German headingsDE when localeVariant is 'de'", () => {
  const res = resolveResumePresentation({ name: "Max Mustermann" }, "germany", {
    localeVariant: "de"
  });
  assert.equal(res.data.headings.experience, "Berufserfahrung");
  assert.equal(res.data.headings.education, "Ausbildung");
  assert.equal(res.data.headings.languages, "Sprachkenntnisse");
});

test("utils: JSON cleaning, relaxed parsing, formatting, skill flattening, URL sanitization", () => {
  const raw = '```json\n{"name":"Alex","skills":{"Lang":"Python, TypeScript"},}\n```';
  assert.ok(cleanJsonText(raw).startsWith('{"name"'));
  const { data } = parseJsonRelaxed(raw);
  assert.equal(data.name, "Alex");
  assert.deepEqual(getFlatSkills(data.skills), ["Python", "TypeScript"]);
  assert.ok(formatResumeJSON(data).includes('\n\n  "skills":'));
  assert.equal(sanitizeUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeUrl("https://example.com"), "https://example.com");
  assert.equal(sanitizeUrl("mailto:test@example.com"), "mailto:test@example.com");
});

test("page-metrics: Letter vs A4 dimensions, margins, and printable height", () => {
  assert.equal(Math.round(lengthToPt("8.5in")), 612);
  assert.deepEqual(parseMargins("1in 0.5in"), [72, 36, 72, 36]);
  assert.equal(ptToDxa(72), 1440);

  const usSpec = getPageSpec("us");
  assert.equal(usSpec.size, "Letter");
  assert.equal(usSpec.dxa.width, 12240);
  assert.equal(usSpec.dxa.height, 15840);
  assert.ok(usSpec.printableHeightPt < usSpec.heightPt);

  const origSpec = getPageSpec("original");
  assert.equal(origSpec.size, "A4");
  assert.equal(origSpec.dxa.width, 11906);
  assert.equal(origSpec.dxa.height, 16838);
});

test("lint: accepts object-form skills and evaluates country compliance", () => {
  const doc = {
    name: "Test User",
    contact: { email: "a@b.com", phone: "123456", linkedin: "li" },
    skills: { Frontend: "React, TypeScript" },
    education: [{ degree: "B.E.", grade: "8.5" }]
  };
  assert.deepEqual(lint(doc), []);

  const bad = { ...doc, skils: [], experience: "not-an-array" };
  const warns = lint(bad);
  assert.equal(warns.length, 2);

  const usCheck = evaluateCountryCompliance(doc, "us", {
    hasPhoto: true,
    estimatedPages: 2,
    exportMode: "visual"
  });
  assert.ok(usCheck.warn.some((w) => w.includes("1 page")));
  assert.ok(usCheck.warn.some((w) => w.includes("omits photos")));
});

test("analyzer: matches JD keywords and counts quantified action bullets", () => {
  const doc = {
    summary: "Full stack engineer experienced with React.js, TypeScript, and PostgreSQL.",
    skills: [{ label: "Tech", value: "React.js, TypeScript, Node.js, PostgreSQL" }],
    experience: [
      {
        role: "SWE",
        bullets: [
          "Built REST APIs reducing latency by 40% across 10k+ users.",
          "Worked on general tasks."
        ]
      }
    ]
  };
  const bStats = analyzeBullets(doc);
  assert.equal(bStats.total, 2);
  assert.equal(bStats.actionVerbCount, 1);
  assert.equal(bStats.quantifiedCount, 1);

  const jd = "Looking for React.js, TypeScript, PostgreSQL, Docker, and Kubernetes experience.";
  const match = analyzeJobDescription(doc, jd);
  assert.equal(match.hasJD, true);
  assert.ok(match.matched.includes("react.js"));
  assert.ok(match.matched.includes("typescript"));
  assert.ok(match.missing.includes("docker"));
  assert.ok(match.score > 0 && match.score < 100);
});

test("storage: preserves user edits when default template updates and manages profiles", () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v))
  };

  const store1 = createProfileStore('{"name":"Original"}', mockStorage);
  store1.updateActive({ json: '{"name":"User Edited"}', formatId: "us" });

  // Simulate template changing on disk: user edits must NOT be wiped
  const store2 = createProfileStore('{"name":"Updated Default v2"}', mockStorage);
  assert.equal(store2.getActiveProfile().json, '{"name":"User Edited"}');
  assert.equal(store2.getActiveProfile().formatId, "us");
  assert.equal(store2.hasNewerDefaultTemplate(), true);

  const p2 = store2.createProfile("Germany Role");
  assert.equal(store2.listProfiles().length, 2);
  store2.renameProfile(p2.id, "Berlin SWE");
  assert.equal(store2.getActiveProfile().name, "Berlin SWE");
  assert.equal(store2.deleteProfile(p2.id), true);
  assert.equal(store2.listProfiles().length, 1);

  // Undo snapshot check
  store2.pushSnapshot('{"name":"v1"}');
  store2.pushSnapshot('{"name":"v2"}');
  assert.equal(store2.canUndo(), true);
  assert.equal(store2.undoSnapshot(), '{"name":"v1"}');
});

test("ai-prompt: injects active country guidance and JD", () => {
  const summary = getFormatGuidanceSummary("germany");
  assert.ok(summary.includes("Germany"));
  const prompt = buildTailoringPrompt({
    formatId: "germany",
    currentJson: '{"name":"Max"}',
    jobDescription: "Senior TypeScript Engineer"
  });
  assert.ok(prompt.includes("Germany (Lebenslauf)"));
  assert.ok(prompt.includes("Senior TypeScript Engineer"));
});

test("index.html and src/app.js DOM IDs, SVG symbols, and stylesheet links resolve cleanly", () => {
  const rootDir = path.resolve(import.meta.dirname, "..");
  const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(rootDir, "src", "app.js"), "utf8");
  const renderer = fs.readFileSync(path.join(rootDir, "src", "renderer.js"), "utf8");

  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const usedIds = [...app.matchAll(/\$\("([^"]+)"\)/g)].map((m) => m[1]);
  const missingIds = [...new Set(usedIds)].filter(
    (id) => !ids.has(id) && id !== "dynamic-page-rule"
  );
  assert.deepEqual(missingIds, []);

  // Verify every SVG symbol referenced via #i-... exists in index.html
  const symbols = new Set([...html.matchAll(/<symbol id="(i-[^"]+)"/g)].map((m) => m[1]));
  const usedIcons = [
    ...[...html.matchAll(/href="#(i-[^"]+)"/g)].map((m) => m[1]),
    ...[...renderer.matchAll(/createContactItem\("(i-[^"]+)"/g)].map((m) => m[1])
  ];
  const missingIcons = [...new Set(usedIcons)].filter((icon) => !symbols.has(icon));
  assert.deepEqual(missingIcons, []);

  // Verify linked stylesheets exist on disk
  const cssLinks = [...html.matchAll(/href="\.\/(src\/styles\/[^"]+)"/g)].map((m) => m[1]);
  assert.equal(cssLinks.length, 3);
  cssLinks.forEach((rel) => {
    assert.ok(fs.existsSync(path.join(rootDir, rel)), `Missing stylesheet: ${rel}`);
  });
});

test("Phase 5: ATS reading order, cover letter prompt, and profile backup export/import", () => {
  const doc = {
    name: "Jane Doe",
    subtitle: "Backend Engineer",
    contact: { email: "jane@example.com", location: "Berlin, Germany" },
    personalInfo: { Nationality: "Indian", "Visa Status": "EU Blue Card" },
    summary: "Distributed systems engineer.",
    experience: [{ role: "SWE", company: "Acme", dates: "2024", bullets: ["Scaled API 3x"] }],
    custom: [{ heading: "Awards", rows: [{ label: "Hackathon", value: "1st Place" }], bullets: ["Won 2025"] }]
  };

  const atsText = extractAtsReadingOrder(doc, "uae");
  assert.ok(atsText.includes("Jane Doe"));
  assert.ok(atsText.includes("EU Blue Card"));
  assert.ok(atsText.includes("AWARDS"));
  assert.ok(atsText.includes("Hackathon: 1st Place"));

  const clPrompt = buildCoverLetterPrompt({
    formatId: "germany",
    currentJson: JSON.stringify(doc),
    jobDescription: "Looking for Go and Kubernetes engineer."
  });
  assert.ok(clPrompt.includes("COVER LETTER GUIDELINES"));
  assert.ok(clPrompt.includes("Germany (Lebenslauf)"));
  assert.ok(clPrompt.includes("Kubernetes"));

  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v))
  };
  const s1 = createProfileStore('{"name":"Base"}', mockStorage);
  s1.createProfile("Germany CV");
  const backup = s1.exportAllBackup();

  const mem2 = new Map();
  const mockStorage2 = {
    getItem: (k) => (mem2.has(k) ? mem2.get(k) : null),
    setItem: (k, v) => mem2.set(k, String(v))
  };
  const s2 = createProfileStore('{"name":"Base"}', mockStorage2);
  const result = s2.importBackup(backup, { replace: true });
  assert.equal(result.importedCount, 2);
  assert.equal(s2.listProfiles().length, 2);
  assert.throws(() => s2.importBackup("{}"), /Invalid backup/);
});

test("Phase 6: Share payload roundtrip with Unicode and Word font resolution", () => {
  const payload = {
    formatId: "germany",
    fontFamily: "georgia",
    data: { name: "Jörg Müller — Dev 🇩🇪", summary: "Built CI/CD pipelines." }
  };
  const encoded = encodeSharePayload(payload);
  assert.ok(!encoded.includes("+") && !encoded.includes("/") && !encoded.includes("="));
  const decoded = decodeSharePayload(encoded);
  assert.deepEqual(decoded, payload);

  assert.equal(resolveWordFontName("us", "default"), "Arial");
  assert.equal(resolveWordFontName("uk", "default"), "Calibri");
  assert.equal(resolveWordFontName("us", "georgia"), "Georgia");
  assert.equal(resolveWordFontName("india", "system"), "Segoe UI");
});

test("Phase 7: Role starter presets pass schema lint with zero warnings", () => {
  assert.ok(ROLE_PRESETS.length >= 3);
  for (const preset of ROLE_PRESETS) {
    assert.ok(preset.id && preset.label && preset.data);
    assert.deepEqual(lint(preset.data), [], `Preset ${preset.id} had lint warnings`);
  }
});

test("Phase 8: diffProfiles detects changes and lint flags non-https URL fields", () => {
  const base = {
    name: "Jane",
    skills: [{ label: "Tech", value: "Python, SQL" }],
    experience: [{ role: "Analyst", company: "A", bullets: ["One"] }]
  };
  const target = {
    name: "Jane Doe",
    skills: [{ label: "Tech", value: "Python, TypeScript" }],
    experience: [{ role: "Senior Analyst", company: "A", bullets: ["One"] }]
  };
  const diff = diffProfiles(base, target);
  assert.equal(diff.identical, false);
  assert.ok(diff.changes.some((c) => c.section === "Name"));
  assert.ok(diff.changes.some((c) => c.section === "Skills Added" && c.detail.includes("TypeScript")));
  assert.ok(diff.changes.some((c) => c.section === "Skills Removed" && c.detail.includes("SQL")));
  assert.ok(diff.changes.some((c) => c.section === "Experience Added"));

  const urlWarns = lint({
    contact: { websiteUrl: "example.com" },
    projects: [{ title: "App", url: "app.dev" }]
  });
  assert.equal(urlWarns.length, 2);
  assert.ok(urlWarns[0].includes("https://"));
});

test("Phase 9: normalizeResumeUrls fixes bare domains while skipping unsafe schemes", () => {
  const input = {
    contact: {
      websiteUrl: "itsvirendra.in",
      linkedinUrl: "https://linkedin.com/in/vp",
      githubUrl: "javascript:alert(1)"
    },
    github: { url: "github.com/vp" },
    projects: [{ title: "P1", url: "demo.app/live" }]
  };
  const { data, fixedCount } = normalizeResumeUrls(input);
  assert.equal(fixedCount, 3);
  assert.equal(data.contact.websiteUrl, "https://itsvirendra.in");
  assert.equal(data.contact.linkedinUrl, "https://linkedin.com/in/vp");
  assert.equal(data.contact.githubUrl, "javascript:alert(1)");
  assert.equal(data.github.url, "https://github.com/vp");
  assert.equal(data.projects[0].url, "https://demo.app/live");
  assert.deepEqual(lint({ contact: { websiteUrl: data.contact.websiteUrl } }), []);
});
