import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";

const rootDir = path.resolve(import.meta.dirname, "..");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8"
};

function listFilesRecursive(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFilesRecursive(full));
    else out.push(full);
  }
  return out;
}

test("sw.js CORE_ASSETS covers every src/ and resume-formats/ JS/CSS file and exists on disk", () => {
  const swText = fs.readFileSync(path.join(rootDir, "sw.js"), "utf8");
  const arrayMatch = /const CORE_ASSETS = \[([\s\S]*?)\];/.exec(swText);
  assert.ok(arrayMatch, "CORE_ASSETS array not found in sw.js");

  const assets = [...arrayMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(assets.length > 10);

  for (const asset of assets) {
    if (asset === "./") continue;
    const diskPath = path.join(rootDir, asset.replace(/^\.\//, ""));
    assert.ok(fs.existsSync(diskPath), `Missing sw.js asset on disk: ${asset}`);
  }

  const assetSet = new Set(assets.map((a) => a.replace(/^\.\//, "")));
  const requiredFiles = [
    ...listFilesRecursive(path.join(rootDir, "src")),
    ...listFilesRecursive(path.join(rootDir, "resume-formats"))
  ].filter((f) => /\.(js|css)$/.test(f));

  for (const abs of requiredFiles) {
    const rel = path.relative(rootDir, abs).replace(/\\/g, "/");
    assert.ok(assetSet.has(rel), `File not listed in sw.js CORE_ASSETS: ${rel}`);
  }
});

test("all relative ES module imports in src/ and resume-formats/ resolve to files on disk", () => {
  const jsFiles = [
    ...listFilesRecursive(path.join(rootDir, "src")),
    ...listFilesRecursive(path.join(rootDir, "resume-formats"))
  ].filter((f) => f.endsWith(".js"));

  for (const file of jsFiles) {
    const content = fs.readFileSync(file, "utf8");
    const imports = [...content.matchAll(/\bimport\s+[\s\S]*?\s+from\s+["'](\.[^"']+)["']/g)];
    for (const m of imports) {
      const target = path.resolve(path.dirname(file), m[1]);
      assert.ok(
        fs.existsSync(target),
        `Broken relative import '${m[1]}' in ${path.relative(rootDir, file)}`
      );
    }
  }
});

test("HTTP static server serves index.html, manifest, sw.js, and all JS/CSS assets with 200 OK", async () => {
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || "/").split("?")[0];
    const rel = cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, "");
    const target = path.resolve(rootDir, rel);
    if (!target.startsWith(rootDir) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    fs.createReadStream(target).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const swText = fs.readFileSync(path.join(rootDir, "sw.js"), "utf8");
    const assets = [...swText.matchAll(/"(\.[^"]+)"/g)].map((m) => m[1].replace(/^\.\//, ""));
    const pathsToCheck = ["", "sw.js", ...assets.filter(Boolean)];

    for (const relPath of new Set(pathsToCheck)) {
      const resp = await fetch(`${baseUrl}/${relPath}`);
      assert.equal(resp.status, 200, `Expected 200 for /${relPath}`);
      const body = await resp.text();
      assert.ok(body.length > 0, `Empty body for /${relPath}`);
      if (relPath.endsWith(".js")) {
        assert.ok(resp.headers.get("content-type").includes("javascript"));
      } else if (relPath.endsWith(".css")) {
        assert.ok(resp.headers.get("content-type").includes("text/css"));
      }
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
