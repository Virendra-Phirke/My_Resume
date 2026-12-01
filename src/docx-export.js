/**
 * Word (.docx) export using docx.js with dynamic page size/margins
 * and an offline HTML .doc fallback.
 */

import { resolveResumePresentation } from "../resume-formats/shared/normalize-profile.js";
import { getPageSpec } from "./page-metrics.js";
import {
  DEFAULT_HEADINGS,
  SECTION_ORDER,
  asList,
  asText,
  getFlatSkills,
  isObj,
  str
} from "./utils.js";

const DOCX_URLS = [
  "https://cdn.jsdelivr.net/npm/docx@9.15.0/dist/index.umd.cjs",
  "https://unpkg.com/docx@9.15.0/dist/index.umd.cjs"
];

let docxLibPromise = null;

export function loadDocxLib() {
  if (window.docx && typeof window.docx.Document === "function") {
    return Promise.resolve(window.docx);
  }
  if (docxLibPromise) return docxLibPromise;
  docxLibPromise = (async () => {
    for (const url of DOCX_URLS) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const code = await res.text();
        const mod = { exports: {} };
        const fn = new Function("module", "exports", code);
        fn(mod, mod.exports);
        if (mod.exports && typeof mod.exports.Document === "function") {
          window.docx = mod.exports;
          return window.docx;
        }
      } catch (_) {}
    }
    docxLibPromise = null;
    return null;
  })();
  return docxLibPromise;
}

export function resolveWordFontName(formatId, fontFamily = "default") {
  if (fontFamily === "calibri") return "Calibri";
  if (fontFamily === "arial") return "Arial";
  if (fontFamily === "georgia") return "Georgia";
  if (fontFamily === "system") return "Segoe UI";
  return formatId === "original" || formatId === "uk" ? "Calibri" : "Arial";
}

/**
 * Fallback HTML-based Word Document (.doc) using dynamic page size & margins.
 */
export function exportWordHtmlFallback(resumeEl, data, formatId, fileName, fontFamily = "default") {
  const title = str(data && data.name ? data.name : "Resume");
  const contentHtml = resumeEl.querySelector(".content")
    ? resumeEl.querySelector(".content").innerHTML
    : resumeEl.innerHTML;
  const fontName = resolveWordFontName(formatId, fontFamily);
  const pageSpec = getPageSpec(formatId);
  const sizeCss = `${pageSpec.widthPt.toFixed(1)}pt ${pageSpec.heightPt.toFixed(1)}pt`;
  const marginCss = pageSpec.marginsPt.map((m) => `${m.toFixed(2)}pt`).join(" ");

  const docHtml =
    '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
    '<head><meta charset="utf-8"><title>' +
    title.replace(/</g, "&lt;") +
    "</title>" +
    '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->' +
    "<style>" +
    `@page Section1 { size: ${sizeCss}; margin: ${marginCss}; mso-header-margin: 36pt; mso-footer-margin: 36pt; mso-paper-source: 0; }` +
    "div.Section1 { page: Section1; }" +
    `body { font-family: ${fontName}, sans-serif; font-size: 10pt; line-height: 1.25; color: #333333; }` +
    ".r-name { font-size: 18pt; font-weight: bold; color: #1F3864; }" +
    ".r-subtitle { font-size: 10.5pt; font-weight: bold; color: #374151; margin-bottom: 4pt; }" +
    ".r-h { font-size: 11pt; font-weight: bold; color: #1F3864; border-bottom: 1.5pt solid #1F3864; margin-top: 10pt; margin-bottom: 4pt; }" +
    ".r-proj-title { font-weight: bold; margin-top: 7pt; }" +
    ".r-tech { font-style: italic; color: #1F3864; margin-bottom: 3pt; }" +
    ".r-ul { margin: 2pt 0; padding-left: 18pt; }" +
    ".r-ul li { margin-bottom: 2pt; }" +
    ".r-skills-grid { margin: 2pt 0; padding-left: 18pt; }" +
    ".r-cgpa-badge { font-weight: bold; color: #1F3864; }" +
    ".r-personal-info-item { margin-bottom: 2pt; }" +
    "a { color: #1F3864; text-decoration: none; }" +
    "</style></head>" +
    '<body><div class="Section1">' +
    contentHtml +
    "</div></body></html>";

  const blob = new Blob(["\ufeff", docHtml], { type: "application/msword" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName("doc");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/**
 * Build and download a native .docx file matching the active country format,
 * page size (A4 or Letter), margins, and headings.
 */
export async function generateDocxBlob(
  docxLib,
  current,
  { formatId = "original", germanLang = "en", fontFamily = "default" } = {}
) {
  const presentation =
    formatId === "original"
      ? { data: current }
      : resolveResumePresentation(current, formatId, {
          localeVariant: formatId === "germany" ? germanLang : "en"
        });
  const d = presentation.data || current || {};
  const pageSpec = getPageSpec(formatId);
  const fontName = resolveWordFontName(formatId, fontFamily);
  const inkColor =
    formatId === "uk"
      ? "1e3a8a"
      : formatId === "canada"
        ? "0f4c5c"
        : formatId === "australia"
          ? "0d233a"
          : formatId === "germany"
            ? "1e293b"
            : formatId === "uae"
              ? "14243b"
              : "1F3864";

  const children = [];

  children.push(
    new docxLib.Paragraph({
      alignment:
        formatId === "original"
          ? docxLib.AlignmentType.CENTER
          : docxLib.AlignmentType.LEFT,
      children: [
        new docxLib.TextRun({
          text: d.name || "Resume",
          bold: true,
          size: 38,
          color: inkColor,
          font: fontName
        })
      ],
      spacing: { after: 30 }
    })
  );

  if (d.subtitle) {
    children.push(
      new docxLib.Paragraph({
        alignment:
          formatId === "original"
            ? docxLib.AlignmentType.CENTER
            : docxLib.AlignmentType.LEFT,
        children: [
          new docxLib.TextRun({
            text: d.subtitle,
            bold: true,
            size: 21,
            color: "374151",
            font: fontName
          })
        ],
        spacing: { after: 60 }
      })
    );
  }

  const c = d.contact || {};
  const contactItems = [
    c.location,
    c.phone,
    c.email,
    c.linkedin,
    c.github,
    c.website
  ].filter(Boolean);

  if (contactItems.length) {
    children.push(
      new docxLib.Paragraph({
        alignment:
          formatId === "original"
            ? docxLib.AlignmentType.CENTER
            : docxLib.AlignmentType.LEFT,
        children: [
          new docxLib.TextRun({
            text: contactItems.join("   |   "),
            size: 18,
            color: "374151",
            font: fontName
          })
        ],
        spacing: { after: 120 }
      })
    );
  }

  function addHeading(title) {
    children.push(
      new docxLib.Paragraph({
        children: [
          new docxLib.TextRun({
            text: String(title).toUpperCase(),
            bold: true,
            size: 22,
            color: inkColor,
            font: fontName
          })
        ],
        border: {
          bottom: {
            style: docxLib.BorderStyle.SINGLE,
            size: 12,
            color: inkColor,
            space: 2
          }
        },
        spacing: { before: 180, after: 70 }
      })
    );
  }

  const H = Object.assign({}, DEFAULT_HEADINGS, isObj(d.headings) ? d.headings : {});

  // Include Personal Info block for UAE / Germany when present
  if (
    (formatId === "uae" || formatId === "germany") &&
    isObj(d.personalInfo) &&
    Object.keys(d.personalInfo).length
  ) {
    addHeading(
      formatId === "uae"
        ? H.custom || "Professional Information"
        : germanLang === "de"
          ? "Persönliche Daten"
          : "Personal Information"
    );
    Object.entries(d.personalInfo).forEach(([k, v]) => {
      if (v == null || v === "") return;
      children.push(
        new docxLib.Paragraph({
          children: [
            new docxLib.TextRun({ text: k + ": ", bold: true, size: 20, font: fontName }),
            new docxLib.TextRun({ text: str(v), size: 20, font: fontName })
          ],
          spacing: { after: 35 }
        })
      );
    });
  }

  const W = {
    summary() {
      const summaryText = d.summary || d.profile;
      if (!summaryText) return;
      addHeading(H.summary || "Professional Summary");
      children.push(
        new docxLib.Paragraph({
          children: [
            new docxLib.TextRun({ text: asText(summaryText, " "), size: 20, font: fontName })
          ],
          spacing: { after: 90 }
        })
      );
    },
    skills() {
      const skillData = d.skills || d.technicalSkills;
      if (!asList(skillData).length && !isObj(skillData)) return;
      addHeading(H.skills || "Technical Skills");
      if (formatId === "uk" || formatId === "canada" || formatId === "australia") {
        getFlatSkills(skillData).forEach((sk) => {
          children.push(
            new docxLib.Paragraph({
              text: sk,
              bullet: { level: 0 },
              spacing: { after: 35 }
            })
          );
        });
      } else if (isObj(skillData) && !Array.isArray(skillData)) {
        Object.entries(skillData).forEach(([cat, val]) => {
          children.push(
            new docxLib.Paragraph({
              children: [
                new docxLib.TextRun({
                  text: str(cat).replace(/:\s*$/, "") + ": ",
                  bold: true,
                  size: 20,
                  font: fontName
                }),
                new docxLib.TextRun({ text: asText(val), size: 20, font: fontName })
              ],
              spacing: { after: 40 }
            })
          );
        });
      } else {
        asList(skillData).forEach((s) => {
          const lbl = isObj(s) ? s.label || s.category : "";
          const val = isObj(s) ? (s.value != null ? s.value : s.skills) : str(s);
          children.push(
            new docxLib.Paragraph({
              children: [
                ...(lbl
                  ? [
                      new docxLib.TextRun({
                        text: str(lbl).replace(/:\s*$/, "") + ": ",
                        bold: true,
                        size: 20,
                        font: fontName
                      })
                    ]
                  : []),
                new docxLib.TextRun({ text: asText(val), size: 20, font: fontName })
              ],
              spacing: { after: 40 }
            })
          );
        });
      }
    },
    experience() {
      const items = asList(d.experience || d.workExperience).filter(isObj);
      if (!items.length) return;
      addHeading(H.experience || "Work Experience");
      items.forEach((exp) => {
        children.push(
          new docxLib.Paragraph({
            tabStops: [
              { type: docxLib.TabStopType.RIGHT, position: docxLib.TabStopPosition.MAX }
            ],
            children: [
              new docxLib.TextRun({
                text: exp.role || exp.title || exp.position || "",
                bold: true,
                size: 21,
                font: fontName
              }),
              new docxLib.TextRun({
                children: [new docxLib.Tab(), exp.dates || exp.period || exp.duration || ""],
                size: 20,
                font: fontName
              })
            ],
            spacing: { before: 100, after: 20 }
          })
        );
        const sub = [exp.company || exp.employer || exp.organization, exp.location]
          .filter(Boolean)
          .join(", ");
        if (sub) {
          children.push(
            new docxLib.Paragraph({
              children: [
                new docxLib.TextRun({ text: sub, italics: true, size: 20, font: fontName })
              ],
              spacing: { after: 50 }
            })
          );
        }
        asList(
          exp.bullets || exp.responsibilities || exp.description || exp.achievements
        ).forEach((b) => {
          children.push(
            new docxLib.Paragraph({
              text: str(b),
              bullet: { level: 0 },
              spacing: { after: 40 }
            })
          );
        });
      });
    },
    projects() {
      const items = asList(d.projects).filter(isObj);
      if (!items.length) return;
      addHeading(H.projects || "Projects");
      items.forEach((p) => {
        const linkUrl = p.url || p.linkUrl;
        const linkText = p.link || p.website || p.github;
        children.push(
          new docxLib.Paragraph({
            children: [
              new docxLib.TextRun({
                text: p.title || p.name || "",
                bold: true,
                size: 21,
                font: fontName
              }),
              ...(linkText
                ? [
                    new docxLib.TextRun({ text: "   " }),
                    new docxLib.ExternalHyperlink({
                      children: [
                        new docxLib.TextRun({
                          text: linkText,
                          color: inkColor,
                          size: 19,
                          font: fontName
                        })
                      ],
                      link: linkUrl || "https://" + linkText
                    })
                  ]
                : [])
            ],
            spacing: { before: 120, after: 20 }
          })
        );
        const techStack = p.tech || p.technologies || p.stack || p.tools;
        if (techStack) {
          children.push(
            new docxLib.Paragraph({
              children: [
                new docxLib.TextRun({
                  text: asText(techStack, " · "),
                  italics: true,
                  color: inkColor,
                  size: 19,
                  font: fontName
                })
              ],
              spacing: { after: 50 }
            })
          );
        }
        asList(p.bullets || p.description || p.points).forEach((b) => {
          children.push(
            new docxLib.Paragraph({
              text: str(b),
              bullet: { level: 0 },
              spacing: { after: 40 }
            })
          );
        });
      });
    },
    education() {
      const items = asList(d.education).filter(isObj);
      if (!items.length) return;
      addHeading(H.education || "Education");
      items.forEach((e) => {
        children.push(
          new docxLib.Paragraph({
            tabStops: [
              { type: docxLib.TabStopType.RIGHT, position: docxLib.TabStopPosition.MAX }
            ],
            children: [
              new docxLib.TextRun({
                text: e.degree || e.title || "",
                bold: true,
                size: 21,
                font: fontName
              }),
              new docxLib.TextRun({
                children: [new docxLib.Tab(), e.year || e.dates || e.graduationYear || ""],
                size: 20,
                font: fontName
              })
            ],
            spacing: { before: 100, after: 20 }
          })
        );
        const inst = str(e.institution || e.school || e.university || e.college || "");
        const grade = str(e.grade || e.gpa || e.cgpa || "");
        children.push(
          new docxLib.Paragraph({
            children: [
              new docxLib.TextRun({ text: inst, italics: true, size: 20, font: fontName }),
              ...(grade
                ? [
                    new docxLib.TextRun({
                      text:
                        "   " +
                        (e.gradeLabel == null ? "CGPA: " : e.gradeLabel + " ") +
                        grade,
                      bold: true,
                      size: 20,
                      font: fontName
                    })
                  ]
                : [])
            ],
            spacing: { after: 50 }
          })
        );
      });
    },
    certifications() {
      const items = asList(d.certifications);
      if (!items.length) return;
      addHeading(H.certifications || "Certifications");
      items.forEach((cItem) => {
        const text = isObj(cItem)
          ? [cItem.name || cItem.title, cItem.issuer, cItem.year || cItem.date]
              .filter(Boolean)
              .join(" — ")
          : str(cItem);
        children.push(
          new docxLib.Paragraph({
            children: [
              new docxLib.TextRun({ text, bold: true, size: 20, font: fontName })
            ],
            bullet: { level: 0 },
            spacing: { after: 40 }
          })
        );
      });
    },
    github() {
      const g = d.github;
      if (!isObj(g) || !(g.link || g.text || g.url)) return;
      addHeading(H.github || "GitHub Profile");
      children.push(
        new docxLib.Paragraph({
          children: [
            ...(g.link
              ? [
                  new docxLib.ExternalHyperlink({
                    children: [
                      new docxLib.TextRun({
                        text: g.link,
                        bold: true,
                        color: inkColor,
                        size: 20,
                        font: fontName
                      })
                    ],
                    link: g.url || "https://" + g.link
                  })
                ]
              : []),
            ...(g.text
              ? [
                  new docxLib.TextRun({
                    text: (g.link ? "  —  " : "") + str(g.text),
                    size: 20,
                    font: fontName
                  })
                ]
              : [])
          ],
          spacing: { after: 80 }
        })
      );
    },
    languages() {
      const items = asList(d.languages);
      if (!items.length) return;
      addHeading(H.languages || "Languages");
      const langStr = items
        .map((l) => (isObj(l) ? l.name + (l.level ? " (" + l.level + ")" : "") : str(l)))
        .join("   |   ");
      children.push(
        new docxLib.Paragraph({
          children: [new docxLib.TextRun({ text: langStr, size: 20, font: fontName })],
          spacing: { after: 60 }
        })
      );
    },
    custom() {
      asList(d.custom).forEach((sec) => {
        if (!isObj(sec)) return;
        addHeading(sec.heading || sec.title || H.custom || "Additional Information");
        if (sec.text) {
          children.push(
            new docxLib.Paragraph({
              children: [
                new docxLib.TextRun({ text: asText(sec.text, " "), size: 20, font: fontName })
              ],
              spacing: { after: 60 }
            })
          );
        }
        asList(sec.rows).forEach((r) => {
          const lbl = isObj(r) ? r.label : "";
          const val = isObj(r) ? r.value : str(r);
          children.push(
            new docxLib.Paragraph({
              children: [
                ...(lbl
                  ? [
                      new docxLib.TextRun({
                        text: str(lbl).replace(/:\s*$/, "") + ": ",
                        bold: true,
                        size: 20,
                        font: fontName
                      })
                    ]
                  : []),
                new docxLib.TextRun({ text: asText(val), size: 20, font: fontName })
              ],
              spacing: { after: 40 }
            })
          );
        });
        asList(sec.bullets).forEach((b) => {
          children.push(
            new docxLib.Paragraph({
              text: str(b),
              bullet: { level: 0 },
              spacing: { after: 40 }
            })
          );
        });
      });
    }
  };

  const secOrder = asList(d.order).filter((k) => W[k]);
  const orderToUse = secOrder.length ? secOrder : SECTION_ORDER.filter((k) => W[k]);
  if (secOrder.length && !orderToUse.includes("custom") && W.custom) {
    orderToUse.push("custom");
  }
  orderToUse.forEach((k) => W[k]());

  if (formatId === "australia" || (formatId === "uk" && str(d.referees).trim())) {
    addHeading(H.referees || "Referees");
    children.push(
      new docxLib.Paragraph({
        children: [
          new docxLib.TextRun({
            text: str(d.referees || "Available upon request"),
            italics: true,
            size: 20,
            font: fontName
          })
        ],
        spacing: { after: 60 }
      })
    );
  }

  const doc = new docxLib.Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: pageSpec.dxa.width, height: pageSpec.dxa.height },
            margin: pageSpec.dxa.margin
          }
        },
        children
      }
    ]
  });

  return docxLib.Packer.toBlob(doc);
}
