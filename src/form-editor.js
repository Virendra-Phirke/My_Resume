/**
 * Bidirectional structured Form Editor synced with the canonical resume JSON.
 */

import { SECTION_ORDER, asList, isObj, str } from "./utils.js";

function makeEl(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = String(text);
  return n;
}

function makeField(labelText, value, onInput, { multiline = false, full = false, placeholder = "" } = {}) {
  const wrap = makeEl("div", "form-field" + (full ? " full" : ""));
  const lbl = makeEl("label", "", labelText);
  const ctrl = multiline ? document.createElement("textarea") : document.createElement("input");
  if (!multiline) ctrl.type = "text";
  ctrl.value = str(value);
  if (placeholder) ctrl.placeholder = placeholder;
  ctrl.addEventListener("input", () => onInput(ctrl.value));
  wrap.append(lbl, ctrl);
  return wrap;
}

function moveItem(arr, index, delta) {
  const next = index + delta;
  if (next < 0 || next >= arr.length) return;
  const [item] = arr.splice(index, 1);
  arr.splice(next, 0, item);
}

/**
 * Render the structured form editor into `container` for `sourceData`.
 * Calls `onChange(updatedData)` whenever the user edits any field.
 */
export function renderFormEditor(container, sourceData, onChange) {
  const data = structuredClone(isObj(sourceData) ? sourceData : {});
  const emit = () => onChange(structuredClone(data));
  const rerenderAndEmit = () => {
    emit();
    renderFormEditor(container, data, onChange);
  };

  // Track which <details> cards are open so edits/rerenders preserve state
  const openCards = new Set(
    [...container.querySelectorAll("details.form-card[open]")].map(
      (d) => d.dataset.card
    )
  );
  const defaultOpen = openCards.size === 0 ? new Set(["basics", "summary"]) : openCards;

  const formRoot = makeEl("div", "form-editor");

  function makeCard(id, title, bodyBuilder) {
    const details = makeEl("details", "form-card");
    details.dataset.card = id;
    if (defaultOpen.has(id)) details.open = true;
    const summary = makeEl("summary", "", title);
    const body = makeEl("div", "form-card-body");
    bodyBuilder(body);
    details.append(summary, body);
    formRoot.appendChild(details);
  }

  // 1. Basics & Contact
  makeCard("basics", "Basics & Contact", (body) => {
    if (!isObj(data.contact)) data.contact = {};
    const grid = makeEl("div", "form-grid");
    grid.append(
      makeField("Full Name", data.name, (v) => { data.name = v; emit(); }),
      makeField("Role Subtitle", data.subtitle, (v) => { data.subtitle = v; emit(); }),
      makeField("Location", data.contact.location, (v) => { data.contact.location = v; emit(); }),
      makeField("Email", data.contact.email, (v) => { data.contact.email = v; emit(); }),
      makeField("Phone", data.contact.phone, (v) => { data.contact.phone = v; emit(); }),
      makeField("Website Label", data.contact.website, (v) => { data.contact.website = v; emit(); }),
      makeField("Website URL", data.contact.websiteUrl, (v) => { data.contact.websiteUrl = v; emit(); }),
      makeField("LinkedIn Label", data.contact.linkedin, (v) => { data.contact.linkedin = v; emit(); }),
      makeField("LinkedIn URL", data.contact.linkedinUrl, (v) => { data.contact.linkedinUrl = v; emit(); }),
      makeField("GitHub Label", data.contact.github, (v) => { data.contact.github = v; emit(); }),
      makeField("GitHub URL", data.contact.githubUrl, (v) => { data.contact.githubUrl = v; emit(); })
    );
    body.appendChild(grid);
  });

  // 2. Summary
  makeCard("summary", "Summary / Career Objective", (body) => {
    body.appendChild(
      makeField(
        "Summary",
        data.summary || data.profile || "",
        (v) => {
          data.summary = v;
          delete data.profile;
          emit();
        },
        { multiline: true, full: true }
      )
    );
  });

  // 3. Skills
  makeCard("skills", "Skills", (body) => {
    if (!Array.isArray(data.skills)) {
      if (isObj(data.skills)) {
        data.skills = Object.entries(data.skills).map(([label, value]) => ({
          label,
          value: Array.isArray(value) ? value.join(", ") : str(value)
        }));
      } else {
        data.skills = [];
      }
    }
    data.skills.forEach((sk, idx) => {
      const item = isObj(sk) ? sk : { label: "Skills", value: str(sk) };
      data.skills[idx] = item;
      const box = makeEl("div", "form-item");
      const head = makeEl("div", "form-item-head");
      head.append(makeEl("strong", "", item.label || "Skill Group"));
      const btns = makeEl("div", "form-item-btns");
      const up = makeEl("button", "btn xs", "↑");
      up.type = "button";
      up.onclick = () => { moveItem(data.skills, idx, -1); rerenderAndEmit(); };
      const dn = makeEl("button", "btn xs", "↓");
      dn.type = "button";
      dn.onclick = () => { moveItem(data.skills, idx, 1); rerenderAndEmit(); };
      const rm = makeEl("button", "btn xs danger", "✕");
      rm.type = "button";
      rm.onclick = () => { data.skills.splice(idx, 1); rerenderAndEmit(); };
      btns.append(up, dn, rm);
      head.append(btns);

      const grid = makeEl("div", "form-grid");
      grid.append(
        makeField("Category", item.label, (v) => { item.label = v; emit(); }),
        makeField("Skills (comma-separated)", item.value, (v) => { item.value = v; emit(); })
      );
      box.append(head, grid);
      body.appendChild(box);
    });
    const addBtn = makeEl("button", "btn sm", "+ Add Skill Category");
    addBtn.type = "button";
    addBtn.onclick = () => {
      data.skills.push({ label: "New Category", value: "Skill A, Skill B" });
      rerenderAndEmit();
    };
    body.appendChild(addBtn);
  });

  // Helper for Experience / Projects bullet lists
  function appendBulletEditor(parent, bulletsArr) {
    const wrap = makeEl("div", "form-field full");
    wrap.append(makeEl("label", "", "Bullets"));
    bulletsArr.forEach((b, bIdx) => {
      const row = makeEl("div", "form-row-inline");
      const inp = document.createElement("input");
      inp.type = "text";
      inp.value = str(b);
      inp.addEventListener("input", () => { bulletsArr[bIdx] = inp.value; emit(); });
      const del = makeEl("button", "btn xs danger", "✕");
      del.type = "button";
      del.onclick = () => { bulletsArr.splice(bIdx, 1); rerenderAndEmit(); };
      row.append(inp, del);
      wrap.append(row);
    });
    const addB = makeEl("button", "btn xs", "+ Add Bullet");
    addB.type = "button";
    addB.style.alignSelf = "flex-start";
    addB.onclick = () => { bulletsArr.push("Quantified achievement or outcome."); rerenderAndEmit(); };
    wrap.append(addB);
    parent.appendChild(wrap);
  }

  // 4. Experience
  makeCard("experience", "Work Experience", (body) => {
    if (!Array.isArray(data.experience)) data.experience = [];
    data.experience.forEach((exp, idx) => {
      if (!Array.isArray(exp.bullets)) exp.bullets = asList(exp.bullets);
      const box = makeEl("div", "form-item");
      const head = makeEl("div", "form-item-head");
      head.append(makeEl("strong", "", exp.role || exp.company || `Role #${idx + 1}`));
      const btns = makeEl("div", "form-item-btns");
      const up = makeEl("button", "btn xs", "↑");
      up.type = "button";
      up.onclick = () => { moveItem(data.experience, idx, -1); rerenderAndEmit(); };
      const dn = makeEl("button", "btn xs", "↓");
      dn.type = "button";
      dn.onclick = () => { moveItem(data.experience, idx, 1); rerenderAndEmit(); };
      const dup = makeEl("button", "btn xs", "⧉");
      dup.type = "button";
      dup.title = "Duplicate experience item";
      dup.onclick = () => { data.experience.splice(idx + 1, 0, structuredClone(exp)); rerenderAndEmit(); };
      const rm = makeEl("button", "btn xs danger", "✕");
      rm.type = "button";
      rm.onclick = () => { data.experience.splice(idx, 1); rerenderAndEmit(); };
      btns.append(up, dn, dup, rm);
      head.append(btns);

      const grid = makeEl("div", "form-grid");
      grid.append(
        makeField("Role / Title", exp.role, (v) => { exp.role = v; emit(); }),
        makeField("Company", exp.company, (v) => { exp.company = v; emit(); }),
        makeField("Location", exp.location, (v) => { exp.location = v; emit(); }),
        makeField("Dates", exp.dates, (v) => { exp.dates = v; emit(); })
      );
      box.append(head, grid);
      appendBulletEditor(box, exp.bullets);
      body.appendChild(box);
    });
    const addBtn = makeEl("button", "btn sm", "+ Add Experience");
    addBtn.type = "button";
    addBtn.onclick = () => {
      data.experience.push({
        role: "Role Title",
        company: "Company",
        location: "City",
        dates: "Jan 2025 – Present",
        bullets: ["Built feature X improving Y by Z%."]
      });
      rerenderAndEmit();
    };
    body.appendChild(addBtn);
  });

  // 5. Projects
  makeCard("projects", "Projects", (body) => {
    if (!Array.isArray(data.projects)) data.projects = [];
    data.projects.forEach((p, idx) => {
      if (!Array.isArray(p.bullets)) p.bullets = asList(p.bullets);
      const box = makeEl("div", "form-item");
      const head = makeEl("div", "form-item-head");
      head.append(makeEl("strong", "", p.title || `Project #${idx + 1}`));
      const btns = makeEl("div", "form-item-btns");
      const up = makeEl("button", "btn xs", "↑");
      up.type = "button";
      up.onclick = () => { moveItem(data.projects, idx, -1); rerenderAndEmit(); };
      const dn = makeEl("button", "btn xs", "↓");
      dn.type = "button";
      dn.onclick = () => { moveItem(data.projects, idx, 1); rerenderAndEmit(); };
      const dup = makeEl("button", "btn xs", "⧉");
      dup.type = "button";
      dup.title = "Duplicate project item";
      dup.onclick = () => { data.projects.splice(idx + 1, 0, structuredClone(p)); rerenderAndEmit(); };
      const rm = makeEl("button", "btn xs danger", "✕");
      rm.type = "button";
      rm.onclick = () => { data.projects.splice(idx, 1); rerenderAndEmit(); };
      btns.append(up, dn, dup, rm);
      head.append(btns);

      const grid = makeEl("div", "form-grid");
      grid.append(
        makeField("Project Title", p.title, (v) => { p.title = v; emit(); }, { full: true }),
        makeField("Link Label", p.link, (v) => { p.link = v; emit(); }),
        makeField("Link URL", p.url, (v) => { p.url = v; emit(); }),
        makeField("Tech Stack", p.tech, (v) => { p.tech = v; emit(); }, { full: true })
      );
      box.append(head, grid);
      appendBulletEditor(box, p.bullets);
      body.appendChild(box);
    });
    const addBtn = makeEl("button", "btn sm", "+ Add Project");
    addBtn.type = "button";
    addBtn.onclick = () => {
      data.projects.push({
        title: "Project Name — Short Tagline",
        link: "",
        url: "",
        tech: "React · TypeScript",
        bullets: ["Engineered feature achieving measurable impact."]
      });
      rerenderAndEmit();
    };
    body.appendChild(addBtn);
  });

  // 6. Education
  makeCard("education", "Education", (body) => {
    if (!Array.isArray(data.education)) data.education = [];
    data.education.forEach((ed, idx) => {
      const box = makeEl("div", "form-item");
      const head = makeEl("div", "form-item-head");
      head.append(makeEl("strong", "", ed.degree || `Education #${idx + 1}`));
      const rm = makeEl("button", "btn xs danger", "✕");
      rm.type = "button";
      rm.onclick = () => { data.education.splice(idx, 1); rerenderAndEmit(); };
      head.append(rm);
      const grid = makeEl("div", "form-grid");
      grid.append(
        makeField("Degree", ed.degree, (v) => { ed.degree = v; emit(); }),
        makeField("Year / Dates", ed.year, (v) => { ed.year = v; emit(); }),
        makeField("Institution", ed.institution, (v) => { ed.institution = v; emit(); }, { full: true }),
        makeField("Grade Label", ed.gradeLabel, (v) => { ed.gradeLabel = v; emit(); }),
        makeField("Grade / CGPA", ed.grade, (v) => { ed.grade = v; emit(); })
      );
      box.append(head, grid);
      body.appendChild(box);
    });
    const addBtn = makeEl("button", "btn sm", "+ Add Education");
    addBtn.type = "button";
    addBtn.onclick = () => {
      data.education.push({
        degree: "Degree Name",
        year: "2026",
        institution: "University Name",
        gradeLabel: "CGPA:",
        grade: ""
      });
      rerenderAndEmit();
    };
    body.appendChild(addBtn);
  });

  // 7. Certifications & Languages
  makeCard("certs-langs", "Certifications & Languages", (body) => {
    if (!Array.isArray(data.certifications)) data.certifications = [];
    const certLabel = makeEl("label", "", "Certifications");
    certLabel.style.fontSize = "11.5px";
    certLabel.style.fontWeight = "600";
    certLabel.style.color = "var(--muted)";
    body.append(certLabel);

    data.certifications.forEach((c, idx) => {
      const row = makeEl("div", "form-row-inline");
      const inp = document.createElement("input");
      inp.type = "text";
      inp.value = isObj(c) ? [c.name || c.title, c.issuer, c.year].filter(Boolean).join(" — ") : str(c);
      inp.addEventListener("input", () => { data.certifications[idx] = inp.value; emit(); });
      const rm = makeEl("button", "btn xs danger", "✕");
      rm.type = "button";
      rm.onclick = () => { data.certifications.splice(idx, 1); rerenderAndEmit(); };
      row.append(inp, rm);
      body.append(row);
    });
    const addCert = makeEl("button", "btn xs", "+ Add Certification");
    addCert.type = "button";
    addCert.style.alignSelf = "flex-start";
    addCert.onclick = () => { data.certifications.push("New Certification (Issuer)"); rerenderAndEmit(); };
    body.append(addCert);

    if (!Array.isArray(data.languages)) data.languages = [];
    const langLabel = makeEl("label", "", "Languages");
    langLabel.style.fontSize = "11.5px";
    langLabel.style.fontWeight = "600";
    langLabel.style.color = "var(--muted)";
    langLabel.style.marginTop = "6px";
    body.append(langLabel);

    data.languages.forEach((l, idx) => {
      const obj = isObj(l) ? l : { name: str(l), level: "" };
      data.languages[idx] = obj;
      const row = makeEl("div", "form-row-inline");
      const nameInp = document.createElement("input");
      nameInp.placeholder = "Language";
      nameInp.value = str(obj.name);
      nameInp.addEventListener("input", () => { obj.name = nameInp.value; emit(); });
      const lvlInp = document.createElement("input");
      lvlInp.placeholder = "Proficiency (Fluent/Native)";
      lvlInp.value = str(obj.level);
      lvlInp.addEventListener("input", () => { obj.level = lvlInp.value; emit(); });
      const rm = makeEl("button", "btn xs danger", "✕");
      rm.type = "button";
      rm.onclick = () => { data.languages.splice(idx, 1); rerenderAndEmit(); };
      row.append(nameInp, lvlInp, rm);
      body.append(row);
    });
    const addLang = makeEl("button", "btn xs", "+ Add Language");
    addLang.type = "button";
    addLang.style.alignSelf = "flex-start";
    addLang.onclick = () => { data.languages.push({ name: "Language", level: "Fluent" }); rerenderAndEmit(); };
    body.append(addLang);
  });

  // 8. GitHub Profile
  makeCard("github", "GitHub Profile", (body) => {
    const gh = isObj(data.github) ? { ...data.github } : {};
    const updateGh = (k, v) => {
      if (v) gh[k] = v;
      else delete gh[k];
      if (Object.keys(gh).length) data.github = gh;
      else delete data.github;
      emit();
    };
    const grid = makeEl("div", "form-grid");
    grid.append(
      makeField("Display Link", gh.link, (v) => updateGh("link", v), { placeholder: "github.com/username" }),
      makeField("Profile URL", gh.url, (v) => updateGh("url", v), { placeholder: "https://github.com/username" }),
      makeField("Description", gh.text, (v) => updateGh("text", v), { full: true, multiline: true })
    );
    body.appendChild(grid);
  });

  // 9. Custom Sections (Key Achievements, Volunteer Experience, etc.)
  makeCard("custom", "Custom Sections (Achievements, Volunteering)", (body) => {
    if (!Array.isArray(data.custom)) data.custom = [];
    data.custom.forEach((sec, idx) => {
      if (!isObj(sec)) sec = { heading: "Additional Information", bullets: [str(sec)] };
      data.custom[idx] = sec;
      if (!Array.isArray(sec.bullets)) sec.bullets = asList(sec.bullets);
      if (!Array.isArray(sec.rows)) sec.rows = asList(sec.rows);

      const box = makeEl("div", "form-item");
      const head = makeEl("div", "form-item-head");
      head.append(makeEl("strong", "", sec.heading || sec.title || `Custom #${idx + 1}`));
      const btns = makeEl("div", "form-item-btns");
      const up = makeEl("button", "btn xs", "↑");
      up.type = "button";
      up.onclick = () => { moveItem(data.custom, idx, -1); rerenderAndEmit(); };
      const dn = makeEl("button", "btn xs", "↓");
      dn.type = "button";
      dn.onclick = () => { moveItem(data.custom, idx, 1); rerenderAndEmit(); };
      const rm = makeEl("button", "btn xs danger", "✕");
      rm.type = "button";
      rm.onclick = () => { data.custom.splice(idx, 1); rerenderAndEmit(); };
      btns.append(up, dn, rm);
      head.append(btns);

      const grid = makeEl("div", "form-grid");
      grid.append(
        makeField("Section Heading", sec.heading || sec.title, (v) => { sec.heading = v; delete sec.title; emit(); }, { full: true }),
        makeField("Intro / Paragraph Text (optional)", sec.text, (v) => { sec.text = v; emit(); }, { full: true, multiline: true })
      );
      box.append(head, grid);

      const rowsWrap = makeEl("div", "form-field full");
      rowsWrap.append(makeEl("label", "", "Labeled Rows (optional)"));
      sec.rows.forEach((r, rIdx) => {
        const obj = isObj(r) ? r : { label: "", value: str(r) };
        sec.rows[rIdx] = obj;
        const row = makeEl("div", "form-row-inline");
        const lInp = document.createElement("input");
        lInp.placeholder = "Label";
        lInp.value = str(obj.label);
        lInp.addEventListener("input", () => { obj.label = lInp.value; emit(); });
        const vInp = document.createElement("input");
        vInp.placeholder = "Value";
        vInp.value = str(obj.value);
        vInp.addEventListener("input", () => { obj.value = vInp.value; emit(); });
        const del = makeEl("button", "btn xs danger", "✕");
        del.type = "button";
        del.onclick = () => { sec.rows.splice(rIdx, 1); rerenderAndEmit(); };
        row.append(lInp, vInp, del);
        rowsWrap.append(row);
      });
      const addRow = makeEl("button", "btn xs", "+ Add Row");
      addRow.type = "button";
      addRow.style.alignSelf = "flex-start";
      addRow.onclick = () => { sec.rows.push({ label: "Label", value: "Value" }); rerenderAndEmit(); };
      rowsWrap.append(addRow);
      box.append(rowsWrap);

      appendBulletEditor(box, sec.bullets);
      body.appendChild(box);
    });
    const addBtn = makeEl("button", "btn sm", "+ Add Custom Section");
    addBtn.type = "button";
    addBtn.onclick = () => {
      data.custom.push({ heading: "Key Achievements", bullets: ["Measurable highlight."] });
      rerenderAndEmit();
    };
    body.appendChild(addBtn);
  });

  // 10. International Fields (UAE Personal Info, AU/UK Referees & Germany Signature Location)
  makeCard("intl", "International Fields (Visa, Referees, Signature)", (body) => {
    const pi = isObj(data.personalInfo) ? { ...data.personalInfo } : {};
    const updatePi = (k, v) => {
      if (v) pi[k] = v;
      else delete pi[k];
      if (Object.keys(pi).length) data.personalInfo = pi;
      else delete data.personalInfo;
      emit();
    };
    const grid = makeEl("div", "form-grid");
    grid.append(
      makeField("Nationality", pi.Nationality, (v) => updatePi("Nationality", v)),
      makeField("Visa Status", pi["Visa Status"], (v) => updatePi("Visa Status", v)),
      makeField("Notice Period", pi["Notice Period"], (v) => updatePi("Notice Period", v)),
      makeField("Referees (AU / UK)", data.referees, (v) => { data.referees = v; emit(); }),
      makeField("Signature City (Germany Ort)", data.signatureLocation, (v) => {
        if (v) data.signatureLocation = v;
        else delete data.signatureLocation;
        emit();
      }, { full: true, placeholder: "e.g. Berlin (defaults to Contact location)" })
    );
    body.appendChild(grid);
  });

  // 11. Custom Headings Overrides
  makeCard("headings", "Custom Section Headings (optional)", (body) => {
    const h = isObj(data.headings) ? { ...data.headings } : {};
    const grid = makeEl("div", "form-grid");
    ["summary", "skills", "experience", "projects", "education", "certifications", "github", "languages"].forEach((key) => {
      grid.append(
        makeField(
          key.charAt(0).toUpperCase() + key.slice(1),
          h[key],
          (v) => {
            if (v) h[key] = v;
            else delete h[key];
            if (Object.keys(h).length) data.headings = h;
            else delete data.headings;
            emit();
          },
          { placeholder: "Use format default" }
        )
      );
    });
    body.appendChild(grid);
  });

  // 12. Section Order & Visibility
  makeCard("order", "Section Order & Visibility", (body) => {
    const activeOrder = Array.isArray(data.order) && data.order.length ? [...data.order] : [...SECTION_ORDER];
    const hiddenSections = SECTION_ORDER.filter((s) => !activeOrder.includes(s));
    const displayList = [...activeOrder, ...hiddenSections];
    const list = makeEl("div", "order-chip-list");

    displayList.forEach((secName) => {
      const isVisible = activeOrder.includes(secName);
      const chip = makeEl("div", "order-chip");

      const left = makeEl("label", "");
      left.style.display = "inline-flex";
      left.style.alignItems = "center";
      left.style.gap = "7px";
      left.style.cursor = "pointer";
      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.checked = isVisible;
      chk.addEventListener("change", () => {
        let nextOrder = [...activeOrder];
        if (chk.checked) {
          if (!nextOrder.includes(secName)) nextOrder.push(secName);
        } else {
          nextOrder = nextOrder.filter((s) => s !== secName);
        }
        data.order = nextOrder;
        rerenderAndEmit();
      });
      left.append(chk, document.createTextNode(secName));
      chip.append(left);

      if (isVisible) {
        const idx = activeOrder.indexOf(secName);
        const btns = makeEl("div", "form-item-btns");
        const up = makeEl("button", "btn xs", "↑");
        up.type = "button";
        up.onclick = () => {
          moveItem(activeOrder, idx, -1);
          data.order = activeOrder;
          rerenderAndEmit();
        };
        const dn = makeEl("button", "btn xs", "↓");
        dn.type = "button";
        dn.onclick = () => {
          moveItem(activeOrder, idx, 1);
          data.order = activeOrder;
          rerenderAndEmit();
        };
        btns.append(up, dn);
        chip.append(btns);
      } else {
        chip.append(makeEl("span", "", "hidden"));
      }
      list.append(chip);
    });
    const resetOrder = makeEl("button", "btn xs", "Use Country Default Order");
    resetOrder.type = "button";
    resetOrder.style.alignSelf = "flex-start";
    resetOrder.onclick = () => {
      delete data.order;
      rerenderAndEmit();
    };
    body.append(list, resetOrder);
  });

  container.replaceChildren(formRoot);
}
