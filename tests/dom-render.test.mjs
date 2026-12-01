import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

/**
 * Minimal DOM shim for executing browser DOM modules (renderer.js, form-editor.js)
 * in Node 24 without external dependencies.
 */
function installDomShim() {
  class FakeNode {
    constructor(nodeType, tagName = "") {
      this.nodeType = nodeType;
      this.tagName = tagName.toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.attributes = new Map();
      this.dataset = {};
      this.style = {};
      this._textContent = "";
      this._value = "";
      this.checked = false;
      this.open = false;
      this.type = "";
      this.listeners = new Map();
    }
    get className() {
      return this.attributes.get("class") || "";
    }
    set className(val) {
      this.attributes.set("class", String(val || ""));
    }
    get textContent() {
      if (this.nodeType === 3) return this._textContent;
      if (this.children.length === 0) return this._textContent;
      return this.children.map((c) => c.textContent).join("");
    }
    set textContent(val) {
      this.children = [];
      this._textContent = val == null ? "" : String(val);
    }
    get value() {
      return this._value;
    }
    set value(v) {
      this._value = v == null ? "" : String(v);
    }
    setAttribute(k, v) {
      this.attributes.set(k, String(v));
    }
    getAttribute(k) {
      return this.attributes.get(k) || null;
    }
    appendChild(child) {
      if (child) {
        child.parentNode = this;
        this.children.push(child);
      }
      return child;
    }
    append(...nodes) {
      nodes.forEach((n) => {
        if (n != null) {
          this.appendChild(
            typeof n === "string" ? globalThis.document.createTextNode(n) : n
          );
        }
      });
    }
    replaceChildren(...nodes) {
      this.children = [];
      this.append(...nodes);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatchEvent(evt) {
      const list = this.listeners.get(evt.type) || [];
      list.forEach((fn) => fn(evt));
    }
    click() {
      if (typeof this.onclick === "function") this.onclick({ target: this });
    }
    querySelectorAll(selector) {
      const results = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (matchesSimpleSelector(ch, selector)) results.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return results;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  function matchesSimpleSelector(node, selector) {
    if (node.nodeType !== 1) return false;
    if (selector.startsWith(".")) {
      const cls = selector.slice(1);
      return node.className.split(/\s+/).includes(cls);
    }
    if (selector === "details.form-card[open]") {
      return node.tagName === "DETAILS" && node.className.includes("form-card") && node.open;
    }
    return node.tagName === selector.toUpperCase();
  }

  globalThis.document = {
    createElement: (tag) => new FakeNode(1, tag),
    createElementNS: (_ns, tag) => new FakeNode(1, tag),
    createTextNode: (txt) => {
      const n = new FakeNode(3);
      n._textContent = String(txt);
      return n;
    }
  };
}

installDomShim();

const { renderResume } = await import("../src/renderer.js");
const { renderFormEditor } = await import("../src/form-editor.js");

const rootDir = path.resolve(import.meta.dirname, "..");
const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
const match = /<script type="application\/json" id="default-data">\s*([\s\S]*?)\s*<\/script>/.exec(
  html
);
const DEFAULT_DATA = JSON.parse(match[1]);

test("renderResume renders all 8 layouts with expected structural classes", () => {
  const expectedMarkers = {
    original: ".r-contact",
    us: ".r-header-us",
    uk: ".r-header-uk",
    canada: ".r-header-canada",
    australia: ".r-banner--australia",
    germany: ".r-two-column--germany",
    uae: ".r-two-column--uae",
    india: ".r-header-india"
  };

  for (const [formatId, marker] of Object.entries(expectedMarkers)) {
    const container = globalThis.document.createElement("article");
    renderResume(container, DEFAULT_DATA, { formatId });
    assert.ok(
      container.querySelector(marker),
      `Expected ${marker} when rendering format '${formatId}'`
    );
    assert.ok(
      container.textContent.includes("VIRENDRA PHIRKE"),
      `Candidate name missing for '${formatId}'`
    );
  }
});

test("renderResume supports Germany DE headings and Ort, Datum signature line", () => {
  const container = globalThis.document.createElement("article");
  renderResume(container, { ...DEFAULT_DATA, signatureLocation: "Berlin" }, {
    formatId: "germany",
    germanLang: "de",
    showGermanSignature: true
  });

  const text = container.textContent;
  assert.ok(text.includes("Berufserfahrung"));
  assert.ok(text.includes("Ausbildung"));
  assert.ok(text.includes("Berlin,"));
  assert.ok(container.querySelector(".r-signature-line"));
});

test("renderResume sanitizes unsafe URLs and respects explicit section visibility", () => {
  const container = globalThis.document.createElement("article");
  const unsafe = {
    ...DEFAULT_DATA,
    contact: { ...DEFAULT_DATA.contact, website: "evil", websiteUrl: "javascript:alert(1)" },
    order: ["summary", "skills"] // explicitly hides 'custom' and 'projects'
  };
  renderResume(container, unsafe, { formatId: "us" });
  const links = container.querySelectorAll("a");
  assert.ok(links.every((a) => !String(a.href || "").startsWith("javascript:")));
  assert.ok(!container.textContent.includes("Key Achievements"));
  assert.ok(!container.textContent.includes("QuizMaster"));

  // Every rendered section block exposes keyboard focusability + aria-label
  const sections = container.querySelectorAll(".r-section-block");
  assert.ok(sections.length >= 2);
  sections.forEach((sec) => {
    assert.equal(sec.getAttribute("tabindex"), "0");
    assert.ok(sec.getAttribute("aria-label").startsWith("Edit "));
  });
});

test("renderFormEditor builds all 12 cards, duplicates items, and toggles section visibility", () => {
  const container = globalThis.document.createElement("div");
  let latest = null;
  renderFormEditor(container, DEFAULT_DATA, (updated) => {
    latest = updated;
  });

  const cards = container.querySelectorAll(".form-card");
  assert.equal(cards.length, 12);

  // Trigger duplicate experience button
  const dupBtns = container
    .querySelectorAll("button")
    .filter((b) => b.textContent === "⧉");
  assert.ok(dupBtns.length >= 2);
  dupBtns[0].click();
  assert.equal(latest.experience.length, DEFAULT_DATA.experience.length + 1);

  // Toggle first section checkbox off inside Section Order & Visibility
  const checkboxes = container
    .querySelectorAll("input")
    .filter((i) => i.type === "checkbox");
  assert.equal(checkboxes.length, 9);
  checkboxes[0].checked = false;
  checkboxes[0].dispatchEvent({ type: "change" });
  assert.ok(Array.isArray(latest.order));
  assert.ok(!latest.order.includes("summary"));
});
