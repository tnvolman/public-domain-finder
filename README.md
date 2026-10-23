# Public Domain Finder (Cursor / Agent Plugin v0.1)

US copyright **guidance** for published works: 95-year cutoff (computed from the current year), NYPL renewal search, HathiTrust Bibliographic API rights codes, and Wikidata author dates.

**Guidance, not legal advice. US only.**

## Layout

```
plugin.json          # Cursor plugin manifest
mcp.json             # stdio MCP server (node server/index.js)
PRIVACY.md
README.md
data/
  renewals-fixture.json
  renewals-index.json   # optional; from build script (gitignored)
scripts/
  prove.js             # tests
  build-renewals.js    # download NYPL CC0 TSVs → index
server/
  index.js             # MCP stdio transport
  copyright.js         # US rules
  hathitrust.js
  renewals.js
  wikidata.js
  check-work.js
skills/public-domain-finder/SKILL.md
```

## MCP tools

| Tool | Description |
|------|-------------|
| `check_work` | `title`, `author`, `year`, optional `isbn` / `oclc`, `foreign`, `unpublished` |
| `hathitrust_rights` | `id` — OCLC, ISBN, or `oclc:` / `isbn:` / `lccn:` prefix |
| `find_renewal` | `title`, `author` — fuzzy search local NYPL index |
| `author_dates` | `name` — Wikidata birth/death |

## US rules (v0.1)

- **PD cutoff**: publication year ≤ `currentYear - 96` (e.g. ≤ 1930 in 2026).
- **1931–1963**: PD only if not renewed (`find_renewal`).
- **1964–1977**: automatic renewal → in copyright.
- **After 1977**: in copyright (simplified).
- **Foreign / unpublished**: `unknown` with explanation.

## Renewal data

NYPL [cce-renewals](https://github.com/NYPL/cce-renewals) is **CC0 1.0** (see `LICENSE` in that repo) — safe to bundle or rebuild locally.

```bash
node scripts/build-renewals.js   # writes data/renewals-index.json
```

Without the index, the server uses `data/renewals-fixture.json` (small sample for development and tests).

## Tests

```bash
node scripts/prove.js
```

## License findings

| Source | Finding |
|--------|---------|
| **NYPL cce-renewals** | `LICENSE` file is **CC0 1.0 Universal** — bundling and redistribution allowed. |
| **HathiTrust Bibliographic API** | Terms of use page was not retrieved (Cloudflare / timeout during review). API responses are used for bibliographic and rights metadata only; confirm HathiTrust terms before production redistribution. |
| **Wikidata** | [CC0](https://www.wikidata.org/wiki/Wikidata:Licensing) |

## Known limits

- Fuzzy title/author renewal matching; false positives/negatives expected.
- Renewals before 1950 and sparse title fields in NYPL data.
- No URAA, GATT, sound recordings, or post-1977 life+70 math.
- HathiTrust rights verification is heuristic against the 95-year cutoff only.
- Network tools need outbound HTTPS.

## Plugin install

Add this folder as a Cursor plugin (local path or repo). MCP entry: `mcp.json` → `node server/index.js`.
