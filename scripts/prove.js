#!/usr/bin/env node
"use strict";

const fs = require("fs");
const { spawn } = require("child_process");
const path = require("path");
const { pdCutoffPublicationYear, assessPublication } = require("../server/copyright");
const { findRenewal, normalizeText, INDEX_PATH, FIXTURE_PATH } = require("../server/renewals");
const { verifyRightsCode, RIGHTS_MEANINGS } = require("../server/hathitrust");
const { handleToolCall } = require("../server/index");
const { checkWork } = require("../server/check-work");
const { DISCLAIMER } = require("../server/disclaimer");

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed++;
    console.error("FAIL:", msg);
    return;
  }
  passed++;
  console.log("ok:", msg);
}

function assertDisclaimer(obj) {
  assert(obj.disclaimer === DISCLAIMER, "response includes disclaimer");
}

// --- Rules table (fixed currentYear 2026) ---
const CURRENT = 2026;

assert(pdCutoffPublicationYear(CURRENT) === 1930, "2026 PD cutoff year is 1930");

const rulesTable = [
  { year: 1925, renewal: undefined, verdict: "PD" },
  { year: 1930, renewal: undefined, verdict: "PD" },
  { year: 1931, renewal: false, verdict: "likely PD" },
  { year: 1931, renewal: true, verdict: "in copyright" },
  { year: 1960, renewal: false, verdict: "likely PD" },
  { year: 1964, renewal: undefined, verdict: "in copyright" },
  { year: 1977, renewal: undefined, verdict: "in copyright" },
  { year: 1980, renewal: undefined, verdict: "in copyright" },
];

for (const row of rulesTable) {
  const r = assessPublication({
    publicationYear: row.year,
    renewalFound: row.renewal,
    currentYear: CURRENT,
  });
  assert(r.verdict === row.verdict, `year ${row.year} renewal=${row.renewal} => ${row.verdict}`);
}

const foreign = assessPublication({ publicationYear: 1930, foreign: true, currentYear: CURRENT });
assert(foreign.verdict === "unknown", "foreign work => unknown");

const unpub = assessPublication({ publicationYear: 1930, unpublished: true, currentYear: CURRENT });
assert(unpub.verdict === "unknown", "unpublished work => unknown");

// --- Bundled NYPL index ---
const indexStat = fs.statSync(INDEX_PATH);
assert(indexStat.size > 1_000_000, "bundled NYPL renewal index is present");
const attribution = fs.readFileSync(path.join(__dirname, "..", "data", "renewals-index.ATTRIBUTION.txt"), "utf8");
assert(/CC0/.test(attribution) && /NYPL/.test(attribution), "NYPL index attribution names NYPL and CC0");

const renewal = findRenewal("Strangers on a train", "Patricia Highsmith", { year: 1950 });
assert(renewal.renewalFound === true, "renewal match for Strangers on a train");
assert(renewal.matches[0].renewalId === "R663598", "renewal id R663598");
assert(
  renewal.matches.every((m) => Math.abs(parseInt(String(m.originalDate).slice(0, 4), 10) - 1950) <= 1),
  "Strangers matches are within one year of 1950"
);

assert(normalizeText("Strangers  on a train!") === "strangers on a train", "normalizeText");

const authorOnly = findRenewal("Totally unrelated title", "Agatha Christie", { year: 1935 });
assert(authorOnly.renewalFound === false, "author match alone never counts");

// A 1962 renewal of Death in the Air (R305513, odat 1935-03-20, rdat 1962-11-28)
// must not satisfy a different Christie book from 1939.
const christie1939 = findRenewal("And then there were none", "Agatha Christie", { year: 1939 });
assert(christie1939.renewalFound === true, "1939 And Then There Were None matches its own renewals");
assert(
  christie1939.matches.every((m) => m.renewalId !== "R305513"),
  "a 1962 Agatha Christie renewal does not flag an unrelated 1939 Christie book"
);

const hilltopRenewal = findRenewal("Hilltop", undefined, { year: 1931 });
assert(hilltopRenewal.renewalFound === true, "Hilltop (1931) renewal is found");
assert(
  hilltopRenewal.matches.some((m) => m.renewalId === "R212244"),
  "Hilltop (1931) renewal id R212244"
);
assert(
  hilltopRenewal.matches.every((m) => Math.abs(parseInt(String(m.originalDate).slice(0, 4), 10) - 1931) <= 1),
  "Hilltop matches are within one year of 1931"
);
assert(
  !hilltopRenewal.matches.some((m) => m.renewalId === "R217199"),
  "Hilltop does not match Hilltop house"
);
assert(
  christie1939.matches.every((m) => {
    const y = parseInt(String(m.originalDate).slice(0, 4), 10);
    return Math.abs(y - 1939) <= 1 && normalizeText(m.title).includes("and then there were none");
  }),
  "1939 Christie matches are that title and an original year within 1"
);

const pdVerify = verifyRightsCode("pdus", 1920, CURRENT);
assert(
  pdVerify.verificationNotes.some((n) => n.includes("aligns")),
  "pdus + 1920 verifies against cutoff"
);

const ICUS_LABEL =
  "In copyright in the United States, public domain elsewhere (HathiTrust rights code icus).";
assert(RIGHTS_MEANINGS.icus === ICUS_LABEL, "icus label is in copyright in the US, public domain elsewhere");
const icus = verifyRightsCode("icus", 1936, CURRENT);
assert(icus.code === "icus" && icus.meaning === ICUS_LABEL, "verifyRightsCode returns the icus label");
const icusBeforeCutoff = verifyRightsCode("icus", 1920, CURRENT);
assert(
  icusBeforeCutoff.verificationNotes.some((n) => n.includes("in-copyright") && n.includes("icus")),
  "icus on or before the cutoff is treated as in-copyright in the US"
);

const mcp = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "mcp.json"), "utf8"));
const mcpServer = mcp.mcpServers["public-domain-finder"];
assert(mcpServer.cwd === "${CURSOR_PLUGIN_ROOT}", "mcp.json cwd is ${CURSOR_PLUGIN_ROOT}");
assert(
  mcpServer.args.some((arg) => String(arg).includes("${CURSOR_PLUGIN_ROOT}")),
  "mcp.json server path uses ${CURSOR_PLUGIN_ROOT}"
);

const license = fs.readFileSync(path.join(__dirname, "..", "LICENSE"), "utf8");
assert(license.includes("MIT License"), "LICENSE is the MIT license");
assert(
  license.includes("Copyright (c) 2026 Michael McClanahan"),
  "LICENSE copyright is (c) 2026 Michael McClanahan"
);
const plugin = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "plugin.json"), "utf8"));
assert(plugin.author.name === "Michael McClanahan (@tnvolman)", "plugin.json author is Michael McClanahan (@tnvolman)");

// --- MCP in-process round-trip ---
(async () => {
  const check = await handleToolCall("check_work", { title: "Test", author: "Nobody", year: 1920 });
  assertDisclaimer(check);
  assert(check.verdict === "PD", "check_work MCP handler PD for 1920");

  const renewalTool = await handleToolCall("find_renewal", {
    title: "Strangers on a train",
    author: "Highsmith",
    year: 1950,
  });
  assertDisclaimer(renewalTool);
  assert(renewalTool.renewalFound === true, "find_renewal tool via handler");

  const gwtw = await handleToolCall("check_work", {
    title: "Gone with the Wind",
    author: "Margaret Mitchell",
    year: 1936,
    currentYear: CURRENT,
  });
  assertDisclaimer(gwtw);
  assert(gwtw.verdict !== "likely PD", "Gone with the Wind (1936) is not likely PD");
  assert(gwtw.verdict === "in copyright", "Gone with the Wind (1936) is in copyright");
  assert(
    christie1939.matches.every((m) => m.renewalId !== "R305513") && gwtw.verdict === "in copyright",
    "Christie 1939 still excludes the 1962 renewal and Gone with the Wind stays in copyright"
  );

  const hilltop = await handleToolCall("check_work", {
    title: "Hilltop",
    year: 1931,
    currentYear: CURRENT,
  });
  assertDisclaimer(hilltop);
  assert(hilltop.verdict !== "likely PD", "check_work Hilltop (1931) is not likely PD");
  assert(hilltop.verdict === "in copyright", "check_work Hilltop (1931) is in copyright");

  const grapes = await handleToolCall("check_work", {
    title: "The Grapes of Wrath",
    author: "John Steinbeck",
    year: 1939,
    currentYear: CURRENT,
  });
  assertDisclaimer(grapes);
  assert(grapes.verdict !== "likely PD", "The Grapes of Wrath (1939) is not likely PD");
  assert(grapes.verdict === "in copyright", "The Grapes of Wrath (1939) is in copyright");

  const fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf8"));
  for (const book of [
    { title: "Gone with the Wind", author: "Margaret Mitchell", year: 1936 },
    { title: "The Grapes of Wrath", author: "John Steinbeck", year: 1939 },
  ]) {
    const sample = await checkWork(
      { ...book, currentYear: CURRENT },
      { index: fixture, indexSource: "data/renewals-fixture.json" }
    );
    assert(sample.verdict === "unknown", `fixture-only ${book.title} (${book.year}) is unknown`);
    assert(sample.verdict !== "likely PD", `fixture-only ${book.title} (${book.year}) is not likely PD`);
  }

  // --- MCP stdio subprocess round-trip ---
  const serverPath = path.join(__dirname, "..", "server", "index.js");
  const child = spawn("node", [serverPath], { stdio: ["pipe", "pipe", "inherit"] });

  function rpc(id, method, params) {
    return new Promise((resolve, reject) => {
      const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n";
      let buf = "";
      const onData = (chunk) => {
        buf += chunk.toString();
        const lines = buf.split("\n");
        buf = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          const msg = JSON.parse(line);
          if (msg.id === id) {
            child.stdout.off("data", onData);
            resolve(msg);
          }
        }
      };
      child.stdout.on("data", onData);
      child.stdin.write(payload);
      setTimeout(() => reject(new Error("timeout waiting for " + method)), 10000).unref();
    });
  }

  const init = await rpc(10, "initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "prove", version: "0" },
  });
  assert(init.result?.serverInfo?.name === "public-domain-finder", "stdio initialize");

  const tools = await rpc(11, "tools/list", {});
  assert(tools.result?.tools?.length === 4, "stdio tools/list returns 4 tools");

  const call = await rpc(12, "tools/call", {
    name: "check_work",
    arguments: { year: 1930 },
  });
  const text = call.result?.content?.[0]?.text;
  const parsed = JSON.parse(text);
  assertDisclaimer(parsed);
  assert(parsed.verdict === "PD", "stdio check_work 1930 => PD");

  child.stdin.end();
  child.kill();

  console.log("");
  console.log(`Tests: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
