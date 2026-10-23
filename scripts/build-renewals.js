#!/usr/bin/env node
"use strict";

/**
 * Build a compact JSON search index from NYPL cce-renewals TSV files (CC0).
 * Run: node scripts/build-renewals.js
 * Output: data/renewals-index.json (bundled in the repo; see data/renewals-index.ATTRIBUTION.txt).
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "data", "renewals-index.json");
const MANIFEST_URL =
  "https://api.github.com/repos/NYPL/cce-renewals/contents/data?ref=master";

async function listTsvFiles() {
  const res = await fetch(MANIFEST_URL, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "public-domain-finder-build" },
  });
  if (!res.ok) throw new Error(`GitHub manifest HTTP ${res.status}`);
  const entries = await res.json();
  return entries.filter((e) => e.name.endsWith(".tsv")).map((e) => e.download_url);
}

function parseTsvLine(line) {
  return line.split("\t");
}

async function downloadAndParse(url, onRow) {
  const res = await fetch(url, { headers: { "User-Agent": "public-domain-finder-build" } });
  if (!res.ok) throw new Error(`Download failed ${res.status}: ${url}`);
  const text = await res.text();
  const lines = text.split("\n");
  const header = lines[0].split("\t");
  const idx = {
    author: header.indexOf("author"),
    title: header.indexOf("title"),
    oreg: header.indexOf("oreg"),
    odat: header.indexOf("odat"),
    id: header.indexOf("id"),
    rdat: header.indexOf("rdat"),
  };
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const cols = parseTsvLine(line);
    const author = cols[idx.author] || "";
    const title = cols[idx.title] || "";
    if (!author && !title) continue;
    onRow({
      author,
      title,
      oreg: cols[idx.oreg] || "",
      odat: cols[idx.odat] || "",
      id: cols[idx.id] || "",
      rdat: cols[idx.rdat] || "",
    });
  }
}

async function main() {
  const urls = await listTsvFiles();
  console.log(`Fetching ${urls.length} NYPL TSV files…`);
  const rows = [];
  for (const url of urls) {
    process.stderr.write(`  ${path.basename(url)}\n`);
    await downloadAndParse(url, (row) => rows.push(row));
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(rows));
  console.log(`Wrote ${rows.length} rows to ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
