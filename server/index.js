"use strict";

const readline = require("readline");
const { withDisclaimer } = require("./disclaimer");
const { checkWork } = require("./check-work");
const { hathitrustRights } = require("./hathitrust");
const { findRenewal } = require("./renewals");
const { authorDates } = require("./wikidata");

const SERVER_NAME = "public-domain-finder";
const SERVER_VERSION = "0.1.0";

const TOOLS = [
  {
    name: "check_work",
    description:
      "Assess US copyright status for a published work using the 95-year rule and optional renewal index / HathiTrust bibliographic data.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        author: { type: "string" },
        year: { type: "integer", description: "US publication year" },
        isbn: { type: "string" },
        oclc: { type: "string" },
        foreign: { type: "boolean", description: "Foreign work (rules not modeled)" },
        unpublished: { type: "boolean", description: "Unpublished work (rules not modeled)" },
      },
    },
  },
  {
    name: "hathitrust_rights",
    description:
      "Look up HathiTrust Bibliographic API rights codes for an OCLC, ISBN, or LCCN id and verify against the US 95-year cutoff.",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "OCLC number, ISBN, or prefixed id (oclc:, isbn:, lccn:)",
        },
      },
      required: ["id"],
    },
  },
  {
    name: "find_renewal",
    description:
      "Search the bundled NYPL cce-renewals index. A row counts only when the title matches and the original registration year (odat) is within 1 year of year. An author match alone never counts.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        author: { type: "string" },
        year: {
          type: "integer",
          description: "Publication year. Compared with the NYPL original registration year (odat), ±1.",
        },
      },
      required: ["title", "year"],
    },
  },
  {
    name: "author_dates",
    description: "Fetch author birth and death years from Wikidata (CC0).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
      },
      required: ["name"],
    },
  },
];

async function handleToolCall(name, args) {
  switch (name) {
    case "check_work":
      return withDisclaimer(await checkWork(args || {}));
    case "hathitrust_rights":
      return withDisclaimer(await hathitrustRights(args.id));
    case "find_renewal":
      return withDisclaimer(findRenewal(args.title, args.author, { year: args.year }));
    case "author_dates":
      return withDisclaimer(await authorDates(args.name));
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

async function handleMessage(msg) {
  if (msg.method === "initialize") {
    send({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      },
    });
    return;
  }

  if (msg.method === "notifications/initialized") {
    return;
  }

  if (msg.method === "tools/list") {
    send({ jsonrpc: "2.0", id: msg.id, result: { tools: TOOLS } });
    return;
  }

  if (msg.method === "tools/call") {
    try {
      const result = await handleToolCall(msg.params.name, msg.params.arguments || {});
      send({
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          structuredContent: result,
        },
      });
    } catch (err) {
      send({
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          content: [{ type: "text", text: JSON.stringify(withDisclaimer({ error: err.message }), null, 2) }],
          isError: true,
        },
      });
    }
    return;
  }

  if (msg.id !== undefined) {
    send({
      jsonrpc: "2.0",
      id: msg.id,
      error: { code: -32601, message: `Method not found: ${msg.method}` },
    });
  }
}

function main() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on("line", (line) => {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    handleMessage(msg).catch((err) => {
      if (msg.id !== undefined) {
        send({ jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: err.message } });
      }
    });
  });
}

if (require.main === module) {
  main();
}

module.exports = { handleMessage, handleToolCall, TOOLS };
