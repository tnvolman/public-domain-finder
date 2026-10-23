"use strict";

const RIGHTS_MEANINGS = {
  pd: "Public domain (HathiTrust rights code pd).",
  pdus: "Public domain in the United States (HathiTrust rights code pdus).",
  ic: "In copyright (HathiTrust rights code ic).",
  icus: "In copyright in the United States, public domain elsewhere (HathiTrust rights code icus).",
  "ic-world": "In copyright worldwide (HathiTrust rights code ic-world).",
  und: "Copyright undetermined (HathiTrust rights code und).",
  world: "Available worldwide per HathiTrust (rights code world).",
  noprv: "No preview available (HathiTrust rights code noprv).",
  cc: "Creative Commons licensed (HathiTrust rights code cc).",
};

function parseIdentifier(id) {
  const raw = String(id).trim();
  const lower = raw.toLowerCase();
  if (lower.startsWith("isbn:")) {
    return { type: "isbn", value: raw.slice(5).replace(/-/g, "") };
  }
  if (lower.startsWith("oclc:")) {
    return { type: "oclc", value: raw.slice(5).replace(/^ocm/, "") };
  }
  if (lower.startsWith("lccn:")) {
    return { type: "lccn", value: raw.slice(5) };
  }
  const digits = raw.replace(/-/g, "");
  if (/^\d{10}(\d{3})?$/.test(digits)) {
    return { type: "isbn", value: digits };
  }
  if (/^\d+$/.test(digits)) {
    return { type: "oclc", value: digits };
  }
  return { type: "oclc", value: raw };
}

async function fetchVolumeRecord(id, fetchImpl = fetch) {
  const { type, value } = parseIdentifier(id);
  const url = `https://catalog.hathitrust.org/api/volumes/full/${type}/${encodeURIComponent(value)}.json`;
  const res = await fetchImpl(url, {
    headers: { Accept: "application/json", "User-Agent": "public-domain-finder/0.1" },
  });
  if (!res.ok) {
    throw new Error(`HathiTrust API HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

function extractBibliographic(data) {
  const records = data.records ? Object.values(data.records) : [];
  const first = records[0] || {};
  const publishYear = first.publishDates?.[0]
    ? parseInt(String(first.publishDates[0]).slice(0, 4), 10)
    : null;
  return {
    recordURL: first.recordURL,
    titles: first.titles || [],
    publishDates: first.publishDates || [],
    publishYear: Number.isNaN(publishYear) ? null : publishYear,
    oclcs: first.oclcs || [],
    isbns: first.isbns || [],
    lccns: first.lccns || [],
  };
}

function verifyRightsCode(code, publishYear, currentYear) {
  const meaning = RIGHTS_MEANINGS[code] || `Unknown HathiTrust rights code: ${code}`;
  const notes = [meaning];
  const pdCodes = new Set(["pd", "pdus"]);
  const icCodes = new Set(["ic", "ic-world", "icus"]);

  if (publishYear != null) {
    const cutoff = currentYear - 96;
    const rulePd = publishYear <= cutoff;
    if (pdCodes.has(code) && !rulePd && publishYear > 1923) {
      notes.push(
        `Verification note: US 95-year rule suggests year ${publishYear} may not be PD in ${currentYear} (cutoff ${cutoff}), but HathiTrust marks ${code}.`
      );
    }
    if (icCodes.has(code) && rulePd) {
      notes.push(
        `Verification note: publication year ${publishYear} is on/before cutoff ${cutoff}, but HathiTrust marks in-copyright (${code}); HathiTrust may reflect deposit or non-US status.`
      );
    }
    if (rulePd && pdCodes.has(code)) {
      notes.push("Verification: rights code aligns with the US 95-year cutoff for this publication year.");
    }
  } else {
    notes.push("Verification: no publication year on record; could not cross-check the 95-year rule.");
  }

  return { code, meaning, verificationNotes: notes };
}

async function hathitrustRights(id, options = {}) {
  const currentYear = options.currentYear ?? new Date().getFullYear();
  const fetchImpl = options.fetchImpl ?? fetch;
  const data = await fetchVolumeRecord(id, fetchImpl);
  const bib = extractBibliographic(data);
  const items = (data.items || []).map((item) => {
    const verified = verifyRightsCode(item.rightsCode, bib.publishYear, currentYear);
    return {
      htid: item.htid,
      orig: item.orig,
      rightsCode: item.rightsCode,
      usRightsString: item.usRightsString,
      itemURL: item.itemURL,
      verified,
    };
  });

  return {
    identifier: parseIdentifier(id),
    bibliographic: bib,
    itemCount: items.length,
    items,
    rightsCodeLegend: RIGHTS_MEANINGS,
  };
}

module.exports = {
  RIGHTS_MEANINGS,
  parseIdentifier,
  hathitrustRights,
  fetchVolumeRecord,
  verifyRightsCode,
};
