/**
 * Semantic DOM resume renderer (textContent-only for XSS safety).
 */

import { resolveResumePresentation } from "../resume-formats/shared/normalize-profile.js";
import {
  DEFAULT_HEADINGS,
  SECTION_ORDER,
  asList,
  asText,
  getFlatSkills,
  isObj,
  sanitizeUrl,
  str
} from "./utils.js";

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null && text !== "") n.textContent = String(text);
  return n;
}

function add(parent, ...kids) {
  kids.forEach(
    (k) =>
      k != null &&
      parent.appendChild(typeof k === "string" ? document.createTextNode(k) : k)
  );
  return parent;
}

function linkNode(text, url, cls) {
  const safeUrl = sanitizeUrl(url);
  const n = document.createElement(safeUrl ? "a" : "span");
  if (safeUrl) {
    n.href = safeUrl;
    n.target = "_blank";
    n.rel = "noopener noreferrer";
  }
  if (cls) n.className = cls;
  n.textContent = text;
  return n;
}

function createContactItem(iconId, text, url) {
  if (!text) return null;
  const item = el("span", "r-contact-item");
  if (iconId) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "r-icon");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#" + iconId);
    svg.appendChild(use);
    item.appendChild(svg);
  }
  if (url) item.appendChild(linkNode(str(text), url, "r-contact-link"));
  else item.appendChild(document.createTextNode(str(text)));
  return item;
}

function renderPhotoOrAvatar(shape, customClass, { photoBlobUrl, onPhotoClick } = {}) {
  if (photoBlobUrl) {
    const img = el(
      "img",
      "profile-photo " + shape + (customClass ? " " + customClass : "")
    );
    img.src = photoBlobUrl;
    img.alt = "Profile photo";
    return img;
  }
  const placeholder = el(
    "div",
    "profile-avatar-placeholder " + shape + (customClass ? " " + customClass : "")
  );
  placeholder.title = 'Click "Add photo" in toolbar to upload photo';
  if (typeof onPhotoClick === "function") {
    placeholder.onclick = onPhotoClick;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    "M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"
  );
  svg.appendChild(path);
  placeholder.appendChild(svg);
  return placeholder;
}

function appendContactItems(row, c) {
  add(
    row,
    createContactItem("i-pin", c.location),
    createContactItem("i-phone", c.phone),
    createContactItem("i-mail", c.email, c.email ? "mailto:" + c.email : null),
    createContactItem("i-linkedin", c.linkedin, c.linkedinUrl),
    createContactItem("i-github", c.github, c.githubUrl),
    createContactItem("i-globe", c.website, c.websiteUrl)
  );
}

/**
 * Render resume JSON into the target .page article element.
 */
export function renderResume(
  resumeEl,
  sourceData,
  {
    formatId = "original",
    germanLang = "en",
    showGermanSignature = false,
    photoBlobUrl = null,
    photoCrop = "circle",
    onPhotoClick = null
  } = {}
) {
  const presentation =
    formatId === "original"
      ? { data: sourceData, format: null }
      : resolveResumePresentation(sourceData, formatId, {
          localeVariant: formatId === "germany" ? germanLang : "en"
        });
  const d = presentation.data || {};
  const H = Object.assign({}, DEFAULT_HEADINGS, isObj(d.headings) ? d.headings : {});
  const root = el("div", "content");
  const c = isObj(d.contact) ? d.contact : {};

  /* ----- Country Header Construction ----- */
  if (formatId === "original") {
    const hasPhoto = !!photoBlobUrl;
    const header = el("div", hasPhoto ? "profile-header" : "profile-header-main");
    const headerMain = el("div", hasPhoto ? "profile-header-main" : "");
    if (d.name) add(headerMain, el("div", "r-name", d.name));
    const parts = [];
    ["location", "email", "phone"].forEach(
      (k) => c[k] && parts.push(document.createTextNode(str(c[k])))
    );
    [
      ["website", "websiteUrl"],
      ["linkedin", "linkedinUrl"],
      ["github", "githubUrl"],
      ["portfolio", "portfolioUrl"]
    ].forEach(
      ([k, u]) => c[k] && parts.push(linkNode(str(c[k]), c[u], "blue"))
    );
    asList(c.extra).forEach((x) => parts.push(document.createTextNode(str(x))));
    if (parts.length) {
      const line = el("div", "r-contact");
      parts.forEach((pt, i) => {
        if (i) line.appendChild(document.createTextNode("   |   "));
        line.appendChild(pt);
      });
      add(headerMain, line);
    }
    if (hasPhoto) {
      const photo = el("img", "profile-photo " + photoCrop);
      photo.src = photoBlobUrl;
      photo.alt = "Profile photo";
      add(header, photo, headerMain);
      add(root, header);
    } else {
      add(root, headerMain);
    }
  } else if (formatId === "us" || formatId === "uk" || formatId === "canada") {
    const header = el("div", "r-header-" + formatId);
    if (d.name) add(header, el("div", "r-name", d.name));
    if (d.subtitle) add(header, el("div", "r-subtitle", d.subtitle));
    const row = el("div", "r-contact-row");
    appendContactItems(row, c);
    add(header, row);
    add(root, header);
  } else if (formatId === "australia") {
    const banner = el("div", "r-banner--australia");
    if (d.name) add(banner, el("div", "r-name", d.name));
    if (d.subtitle) add(banner, el("div", "r-subtitle", d.subtitle));
    const row = el("div", "r-contact-row");
    appendContactItems(row, c);
    add(banner, row);
    add(root, banner);
  } else if (formatId === "uae") {
    const banner = el("div", "r-banner--uae");
    add(banner, renderPhotoOrAvatar("circle", "r-uae-photo", { photoBlobUrl, onPhotoClick }));
    const bannerInfo = el("div", "r-banner--uae-info");
    if (d.name) add(bannerInfo, el("div", "r-name", d.name));
    if (d.subtitle) add(bannerInfo, el("div", "r-subtitle", d.subtitle));
    const row = el("div", "r-contact-row");
    appendContactItems(row, c);
    add(bannerInfo, row);
    add(banner, bannerInfo);
    add(root, banner);
  } else if (formatId === "india") {
    const header = el("div", "r-header-india");
    const headerMain = el("div", "r-header-india-main");
    if (d.name) add(headerMain, el("div", "r-name", d.name));
    if (d.subtitle) add(headerMain, el("div", "r-subtitle", d.subtitle));
    const row1 = el("div", "r-contact-row");
    add(
      row1,
      createContactItem("i-pin", c.location),
      createContactItem("i-phone", c.phone)
    );
    const row2 = el("div", "r-contact-row r-contact-row--sub");
    add(
      row2,
      createContactItem("i-mail", c.email, c.email ? "mailto:" + c.email : null),
      createContactItem("i-linkedin", c.linkedin, c.linkedinUrl),
      createContactItem("i-github", c.github, c.githubUrl),
      createContactItem("i-globe", c.website, c.websiteUrl)
    );
    add(headerMain, row1, row2);
    add(
      header,
      headerMain,
      renderPhotoOrAvatar("circle", "r-india-photo", { photoBlobUrl, onPhotoClick })
    );
    add(root, header);
  }

  /* ----- Body Layout: Two-Column for Germany and UAE, Single-Column for others ----- */
  let mainCol = root;
  if (formatId === "germany") {
    const twoCol = el("div", "r-two-column--germany");
    const sidebar = el("aside", "r-col-sidebar");
    mainCol = el("div", "r-col-main");

    const photoWrap = el("div", "r-germany-photo-wrap");
    add(photoWrap, renderPhotoOrAvatar("square", "r-germany-photo", { photoBlobUrl, onPhotoClick }));
    add(sidebar, photoWrap);

    if (d.name) add(sidebar, el("div", "r-name", d.name));
    if (d.subtitle) add(sidebar, el("div", "r-subtitle", d.subtitle));

    const sideContact = el("div", "r-sidebar-contact");
    appendContactItems(sideContact, c);
    add(sidebar, sideContact);

    if (isObj(d.personalInfo) && Object.keys(d.personalInfo).length) {
      const piCard = el("div", "r-personal-info-card");
      add(
        piCard,
        el(
          "div",
          "r-sidebar-heading",
          germanLang === "de" ? "Persönliche Daten" : "Personal Info"
        )
      );
      Object.entries(d.personalInfo).forEach(([k, v]) => {
        if (v == null || v === "") return;
        const item = el("div", "r-personal-info-item");
        add(item, el("b", "", k + ": "), str(v));
        add(piCard, item);
      });
      add(sidebar, piCard);
    }

    if (asList(d.languages).length) {
      add(sidebar, el("div", "r-sidebar-heading", H.languages || "Languages"));
      asList(d.languages).forEach((l) => {
        const item = el("div", "r-sidebar-lang");
        if (isObj(l)) add(item, el("b", "", l.name), l.level ? " (" + l.level + ")" : "");
        else add(item, el("b", "", str(l)));
        add(sidebar, item);
      });
    }

    add(twoCol, sidebar, mainCol);
    add(root, twoCol);
  } else if (formatId === "uae") {
    const twoCol = el("div", "r-two-column--uae");
    const sidebar = el("aside", "r-col-sidebar");
    mainCol = el("div", "r-col-main");

    if (isObj(d.personalInfo) && Object.keys(d.personalInfo).length) {
      const piCard = el("div", "r-personal-info-card");
      add(
        piCard,
        el("div", "r-sidebar-heading", H.custom || "Professional Information")
      );
      Object.entries(d.personalInfo).forEach(([k, v]) => {
        if (v == null || v === "") return;
        const item = el("div", "r-personal-info-item");
        add(item, el("b", "", k + ": "), str(v));
        add(piCard, item);
      });
      add(sidebar, piCard);
    }

    if (asList(d.skills).length || isObj(d.skills)) {
      add(sidebar, el("div", "r-sidebar-heading", H.skills || "Skills"));
      const skillsUl = el("ul", "r-ul");
      getFlatSkills(d.skills).forEach((sk) => add(skillsUl, el("li", "", sk)));
      add(sidebar, skillsUl);
    }

    if (asList(d.languages).length) {
      add(sidebar, el("div", "r-sidebar-heading", H.languages || "Languages"));
      asList(d.languages).forEach((l) => {
        const item = el("div", "r-sidebar-lang");
        if (isObj(l)) add(item, el("b", "", l.name), l.level ? " (" + l.level + ")" : "");
        else add(item, el("b", "", str(l)));
        add(sidebar, item);
      });
    }

    add(twoCol, sidebar, mainCol);
    add(root, twoCol);
  }

  const sectionRoot = mainCol;
  const makeSection = (name) => {
    const sec = el("section", "r-section-block");
    sec.dataset.section = name;
    sec.setAttribute("tabindex", "0");
    sec.setAttribute("aria-label", `Edit ${name} section`);
    return sec;
  };

  /* ----- sections ----- */
  const S = {
    summary() {
      const summaryText = d.summary || d.profile;
      if (!summaryText) return;
      const sec = makeSection("summary");
      add(sec, el("div", "r-h", H.summary));
      add(sec, el("div", "r-summary r-item-block", asText(summaryText, " ")));
      add(sectionRoot, sec);
    },
    skills() {
      if (formatId === "uae") return; // rendered in UAE sidebar
      const skillData = d.skills || d.technicalSkills;
      if (!asList(skillData).length && !isObj(skillData)) return;
      const sec = makeSection("skills");
      add(sec, el("div", "r-h", H.skills));
      const block = el("div", "r-skills-block r-item-block");
      if (formatId === "uk" || formatId === "canada" || formatId === "australia") {
        const grid = el("ul", "r-skills-grid");
        getFlatSkills(skillData).forEach((sk) => add(grid, el("li", "", sk)));
        add(block, grid);
      } else if (isObj(skillData) && !Array.isArray(skillData)) {
        Object.entries(skillData).forEach(([cat, val]) => {
          const row = el("div", "r-skill");
          add(row, el("b", "", str(cat).replace(/:\s*$/, "") + ":"), " " + asText(val));
          add(block, row);
        });
      } else {
        asList(skillData).forEach((s) => {
          const row = el("div", "r-skill");
          if (isObj(s) && (s.label || s.category)) {
            const lbl = s.label || s.category;
            const val = s.value != null ? s.value : s.skills;
            add(row, el("b", "", str(lbl).replace(/:\s*$/, "") + ":"), " " + asText(val));
          } else {
            add(row, isObj(s) ? asText(s.value || s.skills) : str(s));
          }
          add(block, row);
        });
      }
      add(sec, block);
      add(sectionRoot, sec);
    },
    experience() {
      const items = asList(d.experience || d.workExperience).filter(isObj);
      if (!items.length) return;
      const sec = makeSection("experience");
      add(sec, el("div", "r-h", H.experience));
      items.forEach((x) => {
        const item = el("div", "r-exp-item r-item-block");
        const roleText = str(x.role || x.title || x.position || "");
        const dateText = str(x.dates || x.period || x.duration || x.year || "");
        const top = el("div", "r-edu-top exp");
        add(top, el("span", "deg", roleText), el("span", "", dateText));
        add(item, top);

        const sub = [x.company || x.employer || x.organization, x.location]
          .filter(Boolean)
          .join(", ");
        if (sub) add(item, el("div", "r-edu-sub exp", sub));

        const bulletItems = asList(
          x.bullets || x.responsibilities || x.description || x.achievements
        );
        if (bulletItems.length) {
          const ul = el("ul", "r-ul");
          bulletItems.forEach((b) => add(ul, el("li", "", str(b))));
          add(item, ul);
        }
        add(sec, item);
      });
      add(sectionRoot, sec);
    },
    projects() {
      const items = asList(d.projects).filter(isObj);
      if (!items.length) return;
      const sec = makeSection("projects");
      add(sec, el("div", "r-h", H.projects));
      items.forEach((p) => {
        const item = el("div", "r-proj-item r-item-block");
        const titleText = str(p.title || p.name || "");
        const t = el("div", "r-proj-title");
        add(t, titleText);
        const linkUrl = p.url || p.linkUrl;
        const linkText = p.link || p.website || p.github;
        if (linkText) add(t, "   ", linkNode(str(linkText), linkUrl, "link"));
        else if (linkUrl)
          add(t, "   ", linkNode(str(linkUrl).replace(/^https?:\/\//, ""), linkUrl, "link"));
        add(item, t);

        const techStack = p.tech || p.technologies || p.stack || p.tools;
        if (techStack) add(item, el("div", "r-tech", asText(techStack, " · ")));

        const bulletItems = asList(p.bullets || p.description || p.points);
        if (bulletItems.length) {
          const ul = el("ul", "r-ul");
          bulletItems.forEach((b) => add(ul, el("li", "", str(b))));
          add(item, ul);
        }
        add(sec, item);
      });
      add(sectionRoot, sec);
    },
    education() {
      const items = asList(d.education).filter(isObj);
      if (!items.length) return;
      const sec = el("section", "r-section-block");
      sec.dataset.section = "education";
      add(sec, el("div", "r-h", H.education));
      items.forEach((e) => {
        const item = el("div", "r-edu-item r-item-block");
        const degText = str(e.degree || e.title || "");
        const yearText = str(e.year || e.dates || e.graduationYear || "");
        const top = el("div", "r-edu-top");
        add(top, el("span", "deg", degText), el("span", "", yearText));
        add(item, top);

        const inst = str(e.institution || e.school || e.university || e.college || "");
        const grade = str(e.grade || e.gpa || e.cgpa || "");
        if (inst || grade) {
          const sub = el("div", "r-edu-sub");
          add(sub, el("span", "", inst));
          if (grade) {
            const g = el("span", formatId === "india" ? "r-cgpa-badge" : "");
            add(
              g,
              el("b", "", str(e.gradeLabel == null ? "CGPA: " : e.gradeLabel + " ")),
              grade
            );
            add(sub, g);
          }
          add(item, sub);
        }
        add(sec, item);
      });
      add(sectionRoot, sec);
    },
    certifications() {
      const items = asList(d.certifications);
      if (!items.length) return;
      const sec = el("section", "r-section-block");
      sec.dataset.section = "certifications";
      add(sec, el("div", "r-h", H.certifications));
      const block = el("div", "r-cert-block r-item-block");
      const ul = el("ul", "r-ul bold");
      items.forEach((cert) => {
        if (isObj(cert)) {
          const certText = [cert.name || cert.title, cert.issuer, cert.year || cert.date]
            .filter(Boolean)
            .join(" — ");
          add(ul, el("li", "", certText));
        } else {
          add(ul, el("li", "", str(cert)));
        }
      });
      add(block, ul);
      add(sec, block);
      add(sectionRoot, sec);
    },
    github() {
      const g = d.github;
      if (!isObj(g) || !(g.link || g.text || g.url)) return;
      const sec = el("section", "r-section-block");
      sec.dataset.section = "github";
      add(sec, el("div", "r-h", H.github));
      const row = el("div", "r-github r-item-block");
      if (g.link) add(row, linkNode(str(g.link), g.url, "gh"));
      if (g.text) add(row, (g.link ? "  —  " : "") + str(g.text));
      add(sec, row);
      add(sectionRoot, sec);
    },
    languages() {
      if (formatId === "germany" || formatId === "uae") return; // rendered in sidebar
      const items = asList(d.languages);
      if (!items.length) return;
      const sec = el("section", "r-section-block");
      sec.dataset.section = "languages";
      add(sec, el("div", "r-h", H.languages));
      const block = el("div", "r-lang-block r-item-block");
      const row = el("div", "r-lang");
      items.forEach((l, i) => {
        if (i) add(row, "   |   ");
        if (isObj(l)) add(row, el("b", "", l.name), l.level ? " (" + l.level + ")" : "");
        else add(row, el("b", "", str(l)));
      });
      add(block, row);
      add(sec, block);
      add(sectionRoot, sec);
    },
    custom() {
      asList(d.custom).forEach((secData) => {
        if (!isObj(secData)) return;
        const sec = el("section", "r-section-block");
        sec.dataset.section = "custom";
        add(
          sec,
          el(
            "div",
            "r-h",
            str(secData.heading || secData.title || H.custom || "ADDITIONAL INFORMATION")
          )
        );
        const block = el("div", "r-custom-block r-item-block");
        if (secData.text) add(block, el("div", "r-summary", asText(secData.text, " ")));
        if (secData.rows) {
          asList(secData.rows).forEach((r) => {
            const row = el("div", "r-skill");
            if (isObj(r) && r.label)
              add(row, el("b", "", str(r.label).replace(/:\s*$/, "") + ":"), " " + asText(r.value));
            else add(row, isObj(r) ? asText(r.value) : str(r));
            add(block, row);
          });
        }
        const bulletList = asList(secData.bullets);
        if (bulletList.length) {
          const ul = el("ul", "r-ul");
          bulletList.forEach((b) => add(ul, el("li", "", str(b))));
          add(block, ul);
        }
        add(sec, block);
        add(sectionRoot, sec);
      });
    }
  };

  const hasExplicitOrder = Array.isArray(sourceData && sourceData.order);
  let order = asList(d.order).filter((k) => S[k]);
  if (!order.length && !hasExplicitOrder) order = SECTION_ORDER;
  else if (!hasExplicitOrder) {
    SECTION_ORDER.forEach((k) => {
      if (!order.includes(k) && k === "custom") order.push(k);
    });
  }
  order.forEach((k) => S[k]());

  if (formatId === "australia" || (formatId === "uk" && str(d.referees).trim())) {
    const sec = el("section", "r-section-block");
    sec.dataset.section = "referees";
    add(sec, el("div", "r-h", H.referees || "Referees"));
    add(sec, el("div", "r-referees-box r-item-block", str(d.referees || "Available upon request")));
    add(sectionRoot, sec);
  }

  if (formatId === "germany" && showGermanSignature) {
    const sig = el("div", "r-signature-line");
    const loc = str(d.signatureLocation || c.location || "Ort").split(",")[0].trim();
    const today = new Date().toLocaleDateString("de-DE");
    add(sig, el("span", "", `${loc}, ${today}`));
    add(sig, el("span", "sig-rule", str(d.name || "Unterschrift")));
    add(sectionRoot, sig);
  }

  resumeEl.replaceChildren(root);
}
