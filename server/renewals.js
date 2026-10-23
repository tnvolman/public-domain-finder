"use strict";

const fs = require("fs");
const path = require("path");

const INDEX_PATH = path.join(__dirname, "..", "data", "renewals-index.json");
const FIXTURE_PATH = path.join(__dirname, "..", "data", "renewals-fixture.json");

function normalizeText(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokenSet(s) {
  return new Set(normalizeText(s).split(/\s+/).filter(Boolean));
}

function scoreMatch(queryTitle, queryAuthor, row) {
  const qTitle = normalizeText(queryTitle);
  const qAuthor = normalizeText(queryAuthor);
  const rTitle = normalizeText(row.title);
  const rAuthor = normalizeText(row.author);

  if (!qTitle && !qAuthor) return 0;

  let score = 0;
  if (qTitle && rTitle) {
    if (rTitle === qTitle) score += 50;
    else if (rTitle.includes(qTitle) || qTitle.includes(rTitle)) score += 30;
    else {
      const qt = tokenSet(qTitle);
      const rt = tokenSet(rTitle);
      let overlap = 0;
      for (const t of qt) if (rt.has(t)) overlap++;
      score += Math.min(20, overlap * 4);
    }
  }
  if (qAuthor && rAuthor) {
    if (rAuthor === qAuthor) score += 40;
    else if (rAuthor.includes(qAuthor) || qAuthor.includes(rAuthor)) score += 25;
    else {
      const qa = tokenSet(qAuthor);
      const ra = tokenSet(rAuthor);
      for (const t of qa) if (ra.has(t)) score += 6;
    }
  }
  return score;
}

let cachedIndex = null;

function loadRenewalIndex() {
  if (cachedIndex) return cachedIndex;
  const file = fs.existsSync(INDEX_PATH) ? INDEX_PATH : FIXTURE_PATH;
  if (!fs.existsSync(file)) {
    cachedIndex = [];
    return cachedIndex;
  }
  cachedIndex = JSON.parse(fs.readFileSync(file, "utf8"));
  return cachedIndex;
}

function findRenewal(title, author, options = {}) {
  const limit = options.limit ?? 10;
  const minScore = options.minScore ?? 35;
  const index = loadRenewalIndex();
  const scored = [];
  for (const row of index) {
    const score = scoreMatch(title, author, row);
    if (score >= minScore) scored.push({ score, row });
  }
  scored.sort((a, b) => b.score - a.score);
  const matches = scored.slice(0, limit).map(({ score, row }) => ({
    score,
    author: row.author,
    title: row.title,
    originalRegistration: row.oreg,
    originalDate: row.odat,
    renewalId: row.id,
    renewalDate: row.rdat,
  }));

  return {
    query: { title, author },
    indexSource: fs.existsSync(INDEX_PATH) ? "data/renewals-index.json" : "data/renewals-fixture.json",
    matchCount: matches.length,
    renewalFound: matches.length > 0,
    matches,
    dataLicense: "NYPL cce-renewals (CC0 1.0 Universal)",
  };
}

module.exports = {
  normalizeText,
  findRenewal,
  loadRenewalIndex,
  INDEX_PATH,
  FIXTURE_PATH,
};
