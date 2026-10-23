"use strict";

const DISCLAIMER = "Guidance, not legal advice. US only.";

function withDisclaimer(payload) {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    return { disclaimer: DISCLAIMER, ...payload };
  }
  return { disclaimer: DISCLAIMER, result: payload };
}

module.exports = { DISCLAIMER, withDisclaimer };
