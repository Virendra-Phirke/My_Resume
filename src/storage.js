/**
 * Safe multi-profile localStorage persistence + in-memory undo snapshots.
 * Never silently overwrites user edits when default template data changes.
 */

export const LEGACY_JSON_KEY = "resume-json-v2";
export const LEGACY_FORMAT_KEY = "resume-format-v1";
export const LEGACY_SIG_KEY = "resume-default-sig";
export const PROFILES_STORE_KEY = "resume-profiles-v1";

function getBrowserStorage() {
  try {
    return typeof window !== "undefined" && window.localStorage
      ? window.localStorage
      : null;
  } catch (_) {
    return null;
  }
}

export function computeSignature(text) {
  const s = String(text || "");
  return (
    "sig_" +
    s.length +
    "_" +
    (s.slice(0, 30) + s.slice(-30)).replace(/\s+/g, "")
  );
}

/**
 * Create a storage manager bound to localStorage (or a mock storage in tests).
 */
export function createProfileStore(defaultJson, storage = getBrowserStorage()) {
  const defaultSig = computeSignature(defaultJson);
  const read = (k) => {
    try {
      return storage ? storage.getItem(k) : null;
    } catch (_) {
      return null;
    }
  };
  const write = (k, v) => {
    try {
      if (storage) storage.setItem(k, v);
    } catch (_) {}
  };

  function makeDefaultState(initialJson = defaultJson, initialFormat = "original") {
    return {
      version: 1,
      activeId: "default",
      defaultSignature: defaultSig,
      profiles: [
        {
          id: "default",
          name: "Primary Resume",
          json: initialJson,
          formatId: initialFormat,
          density: "standard",
          exportMode: "visual",
          germanLang: "en",
          showGermanSignature: false,
          isDefaultTemplate: initialJson === defaultJson,
          updatedAt: Date.now()
        }
      ]
    };
  }

  function loadState() {
    const raw = read(PROFILES_STORE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length) {
          return parsed;
        }
      } catch (_) {}
    }

    // Migrate from legacy single-resume storage without losing edits
    const legacyJson = read(LEGACY_JSON_KEY);
    const legacyFormat = read(LEGACY_FORMAT_KEY) || "original";
    let seedJson = defaultJson;
    if (legacyJson) {
      try {
        JSON.parse(legacyJson);
        seedJson = legacyJson;
      } catch (_) {}
    }
    const state = makeDefaultState(seedJson, legacyFormat);
    saveState(state);
    return state;
  }

  let state = null;
  state = loadState();
  let hasNewerDefaultTemplate = false;

  // Non-destructive template update check:
  // Only refresh untouched default profiles; preserve any user-modified data.
  if (state.defaultSignature !== defaultSig) {
    const active = state.profiles.find((p) => p.id === state.activeId);
    if (active && active.isDefaultTemplate) {
      active.json = defaultJson;
      active.updatedAt = Date.now();
    } else {
      hasNewerDefaultTemplate = true;
    }
    state.defaultSignature = defaultSig;
    saveState(state);
  }

  function saveState(nextState = state) {
    state = nextState;
    write(PROFILES_STORE_KEY, JSON.stringify(state));
    const active = getActiveProfile();
    if (active) {
      write(LEGACY_JSON_KEY, active.json);
      write(LEGACY_FORMAT_KEY, active.formatId || "original");
      write(LEGACY_SIG_KEY, defaultSig);
    }
  }

  function getActiveProfile() {
    return (
      state.profiles.find((p) => p.id === state.activeId) || state.profiles[0]
    );
  }

  function listProfiles() {
    return state.profiles.map((p) => ({
      id: p.id,
      name: p.name,
      formatId: p.formatId,
      updatedAt: p.updatedAt
    }));
  }

  function updateActive(patch) {
    const active = getActiveProfile();
    if (!active) return null;
    Object.assign(active, patch, { updatedAt: Date.now() });
    if (Object.prototype.hasOwnProperty.call(patch, "json")) {
      active.isDefaultTemplate = patch.json === defaultJson;
    }
    saveState(state);
    return active;
  }

  function switchProfile(id) {
    const target = state.profiles.find((p) => p.id === id);
    if (!target) return null;
    state.activeId = target.id;
    saveState(state);
    return target;
  }

  function createProfile(name, { copyCurrent = true } = {}) {
    const active = getActiveProfile();
    const id = "prof_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const created = {
      id,
      name: String(name || "Untitled Profile").trim() || "Untitled Profile",
      json: copyCurrent && active ? active.json : defaultJson,
      formatId: active ? active.formatId : "original",
      density: active ? active.density : "standard",
      exportMode: active ? active.exportMode : "visual",
      germanLang: active ? active.germanLang : "en",
      showGermanSignature: active ? Boolean(active.showGermanSignature) : false,
      isDefaultTemplate: !copyCurrent,
      updatedAt: Date.now()
    };
    state.profiles.push(created);
    state.activeId = created.id;
    saveState(state);
    return created;
  }

  function renameProfile(id, newName) {
    const target = state.profiles.find((p) => p.id === id);
    const trimmed = String(newName || "").trim();
    if (!target || !trimmed) return null;
    target.name = trimmed;
    target.updatedAt = Date.now();
    saveState(state);
    return target;
  }

  function deleteProfile(id) {
    if (state.profiles.length <= 1) return false;
    const idx = state.profiles.findIndex((p) => p.id === id);
    if (idx < 0) return false;
    state.profiles.splice(idx, 1);
    if (state.activeId === id) {
      state.activeId = state.profiles[Math.max(0, idx - 1)].id;
    }
    saveState(state);
    return true;
  }

  function resetActiveToDefault() {
    hasNewerDefaultTemplate = false;
    return updateActive({ json: defaultJson, isDefaultTemplate: true });
  }

  /**
   * Export all profiles and preferences as a portable JSON backup string.
   */
  function exportAllBackup() {
    return JSON.stringify(
      {
        backupType: "resume-builder-profiles",
        version: 1,
        exportedAt: new Date().toISOString(),
        activeId: state.activeId,
        profiles: state.profiles
      },
      null,
      2
    );
  }

  /**
   * Restore profiles from a portable JSON backup string.
   * Merges or replaces profiles safely while validating structure.
   */
  function importBackup(rawJson, { replace = false } = {}) {
    const parsed = JSON.parse(rawJson);
    if (
      !parsed ||
      parsed.backupType !== "resume-builder-profiles" ||
      !Array.isArray(parsed.profiles) ||
      !parsed.profiles.length
    ) {
      throw new Error("Invalid backup file format.");
    }

    const sanitized = parsed.profiles
      .filter((p) => p && typeof p === "object" && typeof p.json === "string")
      .map((p, idx) => ({
        id:
          String(p.id || `imported_${Date.now()}_${idx}`),
        name: String(p.name || `Imported Profile ${idx + 1}`),
        json: p.json,
        formatId: p.formatId || "original",
        density: p.density || "standard",
        exportMode: p.exportMode || "visual",
        germanLang: p.germanLang || "en",
        showGermanSignature: Boolean(p.showGermanSignature),
        fontScale: Number(p.fontScale) || 100,
        fontFamily: p.fontFamily || "default",
        accentColor: p.accentColor || "",
        isDefaultTemplate: false,
        updatedAt: Date.now()
      }));

    if (!sanitized.length) {
      throw new Error("No valid resume profiles found in backup.");
    }

    if (replace) {
      state.profiles = sanitized;
      state.activeId =
        sanitized.find((p) => p.id === parsed.activeId)?.id || sanitized[0].id;
    } else {
      const existingIds = new Set(state.profiles.map((p) => p.id));
      sanitized.forEach((p) => {
        if (existingIds.has(p.id)) {
          p.id = p.id + "_" + Math.random().toString(36).slice(2, 6);
        }
        state.profiles.push(p);
      });
      state.activeId = sanitized[0].id;
    }

    saveState(state);
    return {
      importedCount: sanitized.length,
      activeProfile: getActiveProfile()
    };
  }

  // In-memory undo stack per session (up to 30 snapshots)
  const history = [];
  function pushSnapshot(jsonText) {
    if (history[history.length - 1] === jsonText) return;
    history.push(jsonText);
    if (history.length > 30) history.shift();
  }
  function undoSnapshot() {
    if (history.length <= 1) return null;
    history.pop();
    return history[history.length - 1];
  }
  function canUndo() {
    return history.length > 1;
  }

  function getProfileById(id) {
    return state.profiles.find((p) => p.id === id) || null;
  }

  return {
    getActiveProfile,
    getProfileById,
    listProfiles,
    updateActive,
    switchProfile,
    createProfile,
    renameProfile,
    deleteProfile,
    resetActiveToDefault,
    exportAllBackup,
    importBackup,
    pushSnapshot,
    undoSnapshot,
    canUndo,
    hasNewerDefaultTemplate: () => hasNewerDefaultTemplate
  };
}
