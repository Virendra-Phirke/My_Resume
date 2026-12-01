import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { generateDocxBlob } from "../src/docx-export.js";

function createMockDocxLib() {
  class Paragraph {
    constructor(opts) {
      this.opts = opts;
    }
  }
  class TextRun {
    constructor(opts) {
      this.opts = opts;
    }
  }
  class ExternalHyperlink {
    constructor(opts) {
      this.opts = opts;
    }
  }
  class Tab {}
  class Document {
    constructor(opts) {
      this.opts = opts;
    }
  }
  return {
    Paragraph,
    TextRun,
    ExternalHyperlink,
    Tab,
    Document,
    AlignmentType: { CENTER: "center", LEFT: "left" },
    BorderStyle: { SINGLE: "single" },
    TabStopType: { RIGHT: "right" },
    TabStopPosition: { MAX: 9026 },
    Packer: {
      toBlob: async (doc) => doc
    }
  };
}

const rootDir = path.resolve(import.meta.dirname, "..");
const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
const match = /<script type="application\/json" id="default-data">\s*([\s\S]*?)\s*<\/script>/.exec(
  html
);
const DEFAULT_DATA = JSON.parse(match[1]);

function collectParagraphTexts(doc) {
  const children = doc.opts.sections[0].children;
  return children
    .map((p) => {
      const o = p.opts || {};
      if (o.text) return o.text;
      if (Array.isArray(o.children)) {
        return o.children
          .map((c) => {
            if (c.opts && c.opts.text) return c.opts.text;
            if (c.opts && Array.isArray(c.opts.children)) {
              return c.opts.children.map((sub) => (sub.opts ? sub.opts.text || "" : "")).join("");
            }
            return "";
          })
          .join("");
      }
      return "";
    })
    .filter(Boolean);
}

test("generateDocxBlob emits Letter page metrics for US and respects fontFamily", async () => {
  const mockDocx = createMockDocxLib();
  const doc = await generateDocxBlob(mockDocx, DEFAULT_DATA, {
    formatId: "us",
    fontFamily: "georgia"
  });
  const page = doc.opts.sections[0].properties.page;
  assert.equal(page.size.width, 12240);
  assert.equal(page.size.height, 15840);
  const firstRun = doc.opts.sections[0].children[0].opts.children[0].opts;
  assert.equal(firstRun.font, "Georgia");
});

test("generateDocxBlob emits A4 metrics, UAE personalInfo, Germany DE headings, Australia referees, and custom rows", async () => {
  const mockDocx = createMockDocxLib();
  const sample = {
    ...DEFAULT_DATA,
    custom: [
      {
        heading: "Key Metrics",
        rows: [{ label: "Throughput", value: "10k req/s" }],
        bullets: ["Maintained 99.99% SLA"]
      }
    ]
  };

  const uaeDoc = await generateDocxBlob(mockDocx, sample, { formatId: "uae" });
  assert.equal(uaeDoc.opts.sections[0].properties.page.size.width, 11906);
  const uaeTexts = collectParagraphTexts(uaeDoc);
  assert.ok(uaeTexts.some((t) => t.includes("Nationality: Indian")));
  assert.ok(uaeTexts.some((t) => t.includes("Throughput: 10k req/s")));

  const deDoc = await generateDocxBlob(mockDocx, sample, {
    formatId: "germany",
    germanLang: "de"
  });
  const deTexts = collectParagraphTexts(deDoc);
  assert.ok(deTexts.includes("BERUFSERFAHRUNG"));
  assert.ok(deTexts.includes("AUSBILDUNG"));

  const auDoc = await generateDocxBlob(mockDocx, sample, { formatId: "australia" });
  const auTexts = collectParagraphTexts(auDoc);
  assert.ok(auTexts.includes("REFEREES"));
  assert.ok(auTexts.includes("Available upon request"));
});
