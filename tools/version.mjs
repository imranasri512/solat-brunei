/*
  Run this before every push that changes a file in css/ or js/:

    node tools/version.mjs

  Cloudflare lets phones keep css and js files for hours. Without this, someone
  who visited earlier gets the new page with the old styles. The script puts
  each file's fingerprint in its address (css/style.css?v=1a2b3c4d), so a
  changed file has a new address and is always downloaded.

  node tools/version.mjs --check only reports, and fails if something is out of date.
*/
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const check = process.argv.includes("--check");
let outdated = 0;

for (const page of ["index.html", "about.html", "privasi.html"]) {
  const file = new URL(page, root);
  const before = readFileSync(file, "utf8");
  const after = before.replace(/(src|href)="((?:css|js)\/[^"?]+)(?:\?v=[^"]*)?"/g, (_, attribute, path) => {
    // Line endings differ between Windows and the server, so leave them out
    const text = readFileSync(new URL(path, root), "utf8").replace(/\r\n/g, "\n");
    const version = createHash("sha256").update(text).digest("hex").slice(0, 8);
    return `${attribute}="${path}?v=${version}"`;
  });
  if (after === before) continue;
  outdated++;
  if (!check) writeFileSync(file, after);
  console.log(`${page}: ${check ? "out of date, run node tools/version.mjs" : "updated"}`);
}

if (!outdated) console.log("Everything is up to date.");
if (check && outdated) process.exit(1);
