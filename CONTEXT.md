<!-- This file provides AI context and guidelines for this project. -->
# 00RESUME

Project overview and guidelines for AI assistants.

## Project Context & Architecture
- **Zero-build static ES modules**: Served directly via any static HTTP server (`vercel.json` enables `cleanUrls`). Do not introduce a bundler unless requested.
- **Entry & Default Data**: `index.html` holds the semantic app shell, SVG icon sprite, and `<script type="application/json" id="default-data">` canonical resume JSON.
- **Stylesheets (`src/styles/`)**:
  - `app.css`: Toolbar, Form/JSON/ATS editor panes, analyzer UI, modals, responsive tabs, zoombar.
  - `resume.css`: Pixel-identical `Original layout (A4)` baseline + 7 country formats, spacing density (`data-density`), font scale (`--resume-font-scale`), custom accent (`--resume-custom-ink`), and ATS Clean mode (`data-export-mode="ats"`).
  - `print.css`: `@page` and `@media print` rules for vector PDF export.
- **Application Modules (`src/`)**:
  - `utils.js`, `page-metrics.js`, `lint.js`, `analyzer.js`, `storage.js`, `ai-prompt.js`: Pure zero-DOM modules (unit-tested in Node 24).
  - `renderer.js`: `textContent`-only DOM renderer supporting all 8 layouts (`original` + 7 countries), Germany DE/EN headings, and optional signature line.
  - `form-editor.js`: Bidirectional structured Form Editor synced with JSON.
  - `docx-export.js`: Native `.docx` generator (`docx.js`) respecting active Letter/A4 page metrics, plus `.doc` HTML fallback.
  - `app.js`: Main UI coordinator.
- **Country Profiles (`resume-formats/`)**:
  - `countries/*.js`, `registry.js`, `shared/normalize-profile.js` — non-destructive presentation metadata and editorial guidance.
- **Standalone Artifact**: `Virendra_Phirke_Resume.html` is a separate static resume artifact; leave untouched unless explicitly targeted.
- **Tests**: Run `npm test` (`node --test tests/unit.test.mjs tests/dom-render.test.mjs`) and `npm run check`.
- **Offline PWA**: `manifest.webmanifest` and `sw.js` provide installability and network-first offline caching.
