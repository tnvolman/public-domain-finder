"use strict";

const fs = require("fs");
const path = require("path");

const INDEX_PATH = path.join(__dirname, "..", "data", "renewals-index.json");
const FIXTURE_PATH = path.join(__dirname, "..", "data", "renewals-fixture.json");

const TITLE_STOP = new Set([
  "a",
  "an",
  "the",
  "of",
  "and",
  "or",
  "by",
  "in",
  "on",
  "for",
  "to",
  "with",
  "from",
  "at",
]);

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

function significantTitleTokens(s) {
  return normalizeText(s)
    .split(/\s+/)
    .filter((t) => t.length > 2 && !TITLE_STOP.has(t));
}

/**
 * NYPL often stores "Title, by Author." Strip that trailing byline and any
 * punctuation left on the title so a one-word title can match exactly.
 */
function indexTitleForMatch(title) {
  const withoutByline = String(title || "").replace(/,\s*by\b[\s\S]*$/i, "");
  return withoutByline.replace(/[\s.,;:!?]+$/g, "").trim();
}

/** Title match: equal, or the full query is contained, or every significant query token is in the row. */
function titlesMatch(queryTitle, rowTitle) {
  const q = normalizeText(queryTitle);
  const r = normalizeText(indexTitleForMatch(rowTitle));
  if (!q || !r) return false;
  if (q === r) return true;
  const shorter = q.length <= r.length ? q : r;
  const longer = shorter === q ? r : q;
  const shorterWords = shorter.split(/\s+/).filter(Boolean);
  if (longer.includes(shorter) && shorterWords.length >= 2 && shorter.length >= 10) return true;
  const sig = significantTitleTokens(q);
  if (sig.length < 2) return false;
  const rt = tokenSet(r);
  return sig.every((t) => rt.has(t));
}

function originalRegistrationYear(odat) {
  const m = String(odat || "").match(/(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}

/** Original registration year (NYPL odat) within ±1 of the publication year. */
function yearWithinOne(queryYear, odat) {
  const y = queryYear == null || queryYear === "" ? NaN : parseInt(String(queryYear), 10);
  const rowYear = originalRegistrationYear(odat);
  if (!Number.isInteger(y) || rowYear == null) return false;
  return Math.abs(y - rowYear) <= 1;
}

function scoreMatch(queryTitle, queryAuthor, row) {
  const qTitle = normalizeText(queryTitle);
  const qAuthor = normalizeText(queryAuthor);
  const rTitle = normalizeText(indexTitleForMatch(row.title));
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

function defaultIndexSource() {
  if (fs.existsSync(INDEX_PATH)) return "data/renewals-index.json";
  if (fs.existsSync(FIXTURE_PATH)) return "data/renewals-fixture.json";
  return "none";
}

function findRenewal(title, author, options = {}) {
  const limit = options.limit ?? 10;
  const index = options.index || loadRenewalIndex();
  const indexSource = options.indexSource || (options.index ? "override" : defaultIndexSource());
  const queryYear = options.year == null || options.year === "" ? null : parseInt(String(options.year), 10);
  const scored = [];
  for (const row of index) {
    // Author overlap never qualifies a row. Title and original year both have to hit.
    if (!titlesMatch(title, row.title)) continue;
    if (!yearWithinOne(queryYear, row.odat)) continue;
    scored.push({ score: scoreMatch(title, author, row), row });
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
    query: { title, author, year: Number.isInteger(queryYear) ? queryYear : null },
    indexSource,
    indexAuthoritative: indexSource === "data/renewals-index.json",
    matchCount: matches.length,
    renewalFound: matches.length > 0,
    matches,
    dataLicense: "NYPL cce-renewals (CC0 1.0 Universal)",
  };
}

module.exports = {
  normalizeText,
  indexTitleForMatch,
  titlesMatch,
  yearWithinOne,
  findRenewal,
  loadRenewalIndex,
  INDEX_PATH,
  FIXTURE_PATH,
};
