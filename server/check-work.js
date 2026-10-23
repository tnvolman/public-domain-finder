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
  let renewalInconclusive = false;
  const inRenewalWindow =
    publicationYear != null &&
    !foreign &&
    !unpublished &&
    publicationYear > currentYear - 96 &&
    publicationYear <= 1963;

  if (inRenewalWindow) {
    if (!String(title || "").trim()) {
      reasons.push("Renewal search needs a title. An author match alone does not count.");
    } else {
      const renewal = findRenewal(title, author, {
        year: publicationYear,
        index: options.index,
        indexSource: options.indexSource,
      });
      if (renewal.renewalFound) {
        renewalFound = true;
        reasons.push(
          `NYPL renewal index: ${renewal.matchCount} title match(es) with an original registration year within 1 year of ${publicationYear}.`
        );
      } else if (!renewal.indexAuthoritative) {
        renewalInconclusive = true;
        reasons.push(
          "Only the sample NYPL fixture is loaded. A missing row is not evidence that the copyright was never renewed."
        );
      } else {
        renewalFound = false;
        reasons.push(
          "NYPL renewal index: no title match with an original registration year within 1 year of the publication year."
        );
      }
    }
  }

  const assessment = assessPublication({
    publicationYear,
    renewalFound,
    renewalInconclusive,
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
