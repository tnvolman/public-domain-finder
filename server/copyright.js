"use strict";

const { DISCLAIMER } = require("./disclaimer");

/** Last publication year that is PD under the 95-year term on Jan 1 of currentYear. */
function pdCutoffPublicationYear(currentYear = new Date().getFullYear()) {
  return currentYear - 96;
}

function normalizeVerdict(verdict) {
  const allowed = new Set(["PD", "likely PD", "in copyright", "unknown"]);
  if (!allowed.has(verdict)) {
    throw new Error(`invalid verdict: ${verdict}`);
  }
  return verdict;
}

/**
 * Core US published-work rules (simplified).
 * @param {object} opts
 * @param {number} [opts.publicationYear]
 * @param {boolean} [opts.renewalFound]
 * @param {boolean} [opts.renewalInconclusive] sample index only; a miss is not a negative
 * @param {boolean} [opts.foreign]
 * @param {boolean} [opts.unpublished]
 * @param {number} [opts.currentYear]
 */
function assessPublication({
  publicationYear,
  renewalFound,
  renewalInconclusive = false,
  foreign = false,
  unpublished = false,
  currentYear = new Date().getFullYear(),
}) {
  const reasons = [];
  const cutoff = pdCutoffPublicationYear(currentYear);

  if (foreign) {
    reasons.push(
      "Foreign works may follow the country of origin, URAA, or treaty rules; this plugin does not model them."
    );
    return { verdict: "unknown", reasons, cutoff, currentYear };
  }

  if (unpublished) {
    reasons.push(
      "Unpublished works use different term rules (often life of author plus years); not modeled here."
    );
    return { verdict: "unknown", reasons, cutoff, currentYear };
  }

  if (publicationYear == null || Number.isNaN(publicationYear)) {
    reasons.push("Publication year is required for a US published-work assessment.");
    return { verdict: "unknown", reasons, cutoff, currentYear };
  }

  reasons.push(
    `95-year term: works published ${cutoff} or earlier are PD in ${currentYear} (published ${publicationYear}).`
  );

  if (publicationYear <= cutoff) {
    reasons.push(`Publication year ${publicationYear} is on or before the ${cutoff} cutoff.`);
    return { verdict: "PD", reasons, cutoff, currentYear };
  }

  if (publicationYear >= 1964 && publicationYear <= 1977) {
    reasons.push(
      "Works published 1964–1977 received automatic renewal; expect copyright unless another exception applies."
    );
    return { verdict: "in copyright", reasons, cutoff, currentYear };
  }

  if (publicationYear > 1977) {
    reasons.push("Works published after 1977 are generally under the 1976 Act term (not fully modeled).");
    return { verdict: "in copyright", reasons, cutoff, currentYear };
  }

  // 1931–1963 (between cutoff and 1963): renewal required
  if (publicationYear > cutoff && publicationYear <= 1963) {
    reasons.push(
      `Works published ${cutoff + 1}–1963 enter the public domain only if copyright was not renewed.`
    );
    if (renewalFound === true) {
      reasons.push("A renewal record was found for this work.");
      return { verdict: "in copyright", reasons, cutoff, currentYear };
    }
    if (renewalFound === false) {
      reasons.push(
        "No NYPL row matched this title with an original registration year within 1 year (the index can still miss a renewal)."
      );
      return { verdict: "likely PD", reasons, cutoff, currentYear };
    }
    if (renewalInconclusive) {
      reasons.push(
        "Renewal status is unknown because the loaded file is the sample fixture, not the NYPL renewal index."
      );
    } else {
      reasons.push("Renewal status was not checked; use find_renewal or provide renewal search results.");
    }
    return { verdict: "unknown", reasons, cutoff, currentYear };
  }

  reasons.push("Year falls outside modeled ranges.");
  return { verdict: "unknown", reasons, cutoff, currentYear };
}

function formatCheckWorkResult(assessment, extra = {}) {
  normalizeVerdict(assessment.verdict);
  return {
    disclaimer: DISCLAIMER,
    verdict: assessment.verdict,
    reasons: assessment.reasons,
    publicationYearCutoff: assessment.cutoff,
    currentYear: assessment.currentYear,
    ...extra,
  };
}

module.exports = {
  pdCutoffPublicationYear,
  assessPublication,
  formatCheckWorkResult,
};
