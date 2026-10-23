"use strict";

const { assessPublication, formatCheckWorkResult } = require("./copyright");
const { hathitrustRights } = require("./hathitrust");
const { findRenewal } = require("./renewals");

async function checkWork(input, options = {}) {
  const {
    title,
    author,
    year,
    isbn,
    oclc,
    foreign = false,
    unpublished = false,
    currentYear = new Date().getFullYear(),
    fetchImpl,
  } = input;

  const reasons = [];
  let publicationYear = year != null ? parseInt(String(year), 10) : null;
  let hathitrust = null;

  const id = oclc || isbn;
  if (id && (publicationYear == null || Number.isNaN(publicationYear))) {
    try {
      hathitrust = await hathitrustRights(id, { currentYear, fetchImpl });
      if (hathitrust.bibliographic.publishYear != null) {
        publicationYear = hathitrust.bibliographic.publishYear;
        reasons.push(
          `Publication year ${publicationYear} taken from HathiTrust record (${hathitrust.bibliographic.recordURL || id}).`
        );
      }
    } catch (err) {
      reasons.push(`HathiTrust lookup failed: ${err.message}`);
    }
  }

  let renewalFound;
  if (
    publicationYear != null &&
    !foreign &&
    !unpublished &&
    publicationYear > currentYear - 96 &&
    publicationYear <= 1963 &&
    (title || author)
  ) {
    const renewal = findRenewal(title, author);
    renewalFound = renewal.renewalFound;
    if (renewal.renewalFound) {
      reasons.push(`NYPL renewal index: ${renewal.matchCount} possible match(es).`);
    } else {
      reasons.push("NYPL renewal index: no match above score threshold.");
    }
  }

  const assessment = assessPublication({
    publicationYear,
    renewalFound,
    foreign,
    unpublished,
    currentYear,
  });

  const mergedReasons = [...reasons, ...assessment.reasons];

  return formatCheckWorkResult(
    { ...assessment, reasons: mergedReasons },
    {
      title,
      author,
      publicationYear,
      hathitrustSummary: hathitrust
        ? {
            titles: hathitrust.bibliographic.titles,
            items: hathitrust.items?.map((i) => ({
              rightsCode: i.rightsCode,
              usRightsString: i.usRightsString,
            })),
          }
        : undefined,
    }
  );
}

module.exports = { checkWork };
