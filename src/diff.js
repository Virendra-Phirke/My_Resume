/**
 * Structured comparison between two resume JSON profiles.
 */

import { asList, asText, getFlatSkills, isObj, str } from "./utils.js";

/**
 * Compute a section-by-section summary of differences from `baseData` to `targetData`.
 */
export function diffProfiles(baseData, targetData) {
  const base = isObj(baseData) ? baseData : {};
  const target = isObj(targetData) ? targetData : {};
  const changes = [];

  if (str(base.name) !== str(target.name)) {
    changes.push({
      section: "Name",
      kind: "changed",
      detail: `${str(base.name) || "(empty)"} → ${str(target.name) || "(empty)"}`
    });
  }

  if (str(base.subtitle) !== str(target.subtitle)) {
    changes.push({
      section: "Subtitle",
      kind: "changed",
      detail: `${str(base.subtitle) || "(empty)"} → ${str(target.subtitle) || "(empty)"}`
    });
  }

  const baseSum = asText(base.summary || base.profile, " ");
  const targetSum = asText(target.summary || target.profile, " ");
  if (baseSum !== targetSum) {
    changes.push({
      section: "Summary",
      kind: "changed",
      detail: `Length ${baseSum.length} chars → ${targetSum.length} chars`
    });
  }

  const baseSkills = new Set(getFlatSkills(base.skills || base.technicalSkills));
  const targetSkills = new Set(getFlatSkills(target.skills || target.technicalSkills));
  const addedSkills = [...targetSkills].filter((s) => !baseSkills.has(s));
  const removedSkills = [...baseSkills].filter((s) => !targetSkills.has(s));
  if (addedSkills.length) {
    changes.push({
      section: "Skills Added",
      kind: "added",
      detail: addedSkills.join(", ")
    });
  }
  if (removedSkills.length) {
    changes.push({
      section: "Skills Removed",
      kind: "removed",
      detail: removedSkills.join(", ")
    });
  }

  const compareNamedList = (label, aList, bList, nameFn) => {
    const aNames = asList(aList).filter(isObj).map(nameFn);
    const bNames = asList(bList).filter(isObj).map(nameFn);
    const aSet = new Set(aNames);
    const bSet = new Set(bNames);
    const added = bNames.filter((n) => !aSet.has(n));
    const removed = aNames.filter((n) => !bSet.has(n));
    if (added.length) {
      changes.push({ section: `${label} Added`, kind: "added", detail: added.join(", ") });
    }
    if (removed.length) {
      changes.push({ section: `${label} Removed`, kind: "removed", detail: removed.join(", ") });
    }
    if (!added.length && !removed.length && JSON.stringify(aList) !== JSON.stringify(bList)) {
      changes.push({
        section: label,
        kind: "changed",
        detail: "Item details or bullets were modified."
      });
    }
  };

  compareNamedList(
    "Experience",
    base.experience || base.workExperience,
    target.experience || target.workExperience,
    (x) => [x.role || x.title, x.company || x.employer].filter(Boolean).join(" @ ") || "Role"
  );
  compareNamedList(
    "Projects",
    base.projects,
    target.projects,
    (p) => str(p.title || p.name || "Project")
  );
  compareNamedList(
    "Education",
    base.education,
    target.education,
    (e) => str(e.degree || e.title || "Education")
  );

  if (JSON.stringify(base.order || null) !== JSON.stringify(target.order || null)) {
    changes.push({
      section: "Section Order",
      kind: "changed",
      detail: `${(base.order || ["default"]).join(" → ")} vs ${(target.order || ["default"]).join(" → ")}`
    });
  }

  return {
    identical: changes.length === 0,
    changes
  };
}
