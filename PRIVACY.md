# Privacy

## What leaves your machine

| Tool | Endpoint | Data sent |
|------|----------|-----------|
| `hathitrust_rights` | `catalog.hathitrust.org` | OCLC, ISBN, or LCCN identifier |
| `check_work` | HathiTrust (optional) | Same, when `isbn` or `oclc` is provided and year is missing |
| `author_dates` | `wikidata.org` | Author name search string |
| `find_renewal` | *(none)* | Searches local bundled or build-time index only |

## What stays local

NYPL copyright renewal rows are loaded from `data/renewals-index.json` (build-time) or `data/renewals-fixture.json` (default for a fresh clone). No renewal query text is uploaded.

## Logging

This MCP server does not write tool arguments to disk. Your Cursor host may log MCP traffic according to its own settings.

## Guidance

Guidance, not legal advice. US only.
