/**
 * Page dimension and margin conversion utilities shared across preview,
 * page-break guides, print rules, and Word (.docx/.doc) export.
 */

import { RESUME_FORMATS } from "../resume-formats/registry.js";

export const ORIGINAL_PAGE = Object.freeze({
  size: "A4",
  width: "210mm",
  height: "297mm",
  margins: "43.15pt 57.6pt 39.6pt 57.6pt"
});

/**
 * Convert a CSS length string (pt, mm, cm, in, px) into points.
 */
export function lengthToPt(value) {
  const match = String(value).trim().match(/^([0-9.]+)(pt|mm|cm|in|px)$/i);
  if (!match) {
    throw new Error("Unsupported page measurement: " + value);
  }
  const n = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (unit === "pt") return n;
  if (unit === "in") return n * 72;
  if (unit === "cm") return (n * 72) / 2.54;
  if (unit === "mm") return (n * 72) / 25.4;
  return n * 0.75;
}

/**
 * Parse 1–4 CSS margin values into [top, right, bottom, left] in points.
 */
export function parseMargins(value) {
  const parts = String(value).trim().split(/\s+/).map(lengthToPt);
  if (parts.length === 1) return [parts[0], parts[0], parts[0], parts[0]];
  if (parts.length === 2) return [parts[0], parts[1], parts[0], parts[1]];
  if (parts.length === 3) return [parts[0], parts[1], parts[2], parts[1]];
  if (parts.length === 4) return parts;
  throw new Error("Page margins must use one to four CSS lengths.");
}

/**
 * Convert points to WordprocessingML twips / dxa (1 pt = 20 dxa).
 */
export function ptToDxa(pt) {
  return Math.round(Number(pt) * 20);
}

/**
 * Resolve page dimensions, CSS variables, printable height, and dxa metrics
 * for either 'original' or any registered country profile.
 */
export function getPageSpec(formatId = "original") {
  const validId =
    formatId === "original" ||
    Object.prototype.hasOwnProperty.call(RESUME_FORMATS, formatId)
      ? formatId
      : "original";
  const profile = validId === "original" ? null : RESUME_FORMATS[validId];
  const page = profile ? profile.page : ORIGINAL_PAGE;
  const marginsPt = parseMargins(page.margins);
  const widthPt = lengthToPt(page.width);
  const heightPt = lengthToPt(page.height);
  const printableHeightPt = Math.max(1, heightPt - marginsPt[0] - marginsPt[2]);

  return {
    id: validId,
    size: page.size,
    width: page.width,
    height: page.height,
    margins: page.margins,
    widthPt,
    heightPt,
    marginsPt,
    printableHeightPt,
    dxa: {
      width: ptToDxa(widthPt),
      height: ptToDxa(heightPt),
      margin: {
        top: ptToDxa(marginsPt[0]),
        right: ptToDxa(marginsPt[1]),
        bottom: ptToDxa(marginsPt[2]),
        left: ptToDxa(marginsPt[3])
      }
    }
  };
}
