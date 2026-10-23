---
name: public-domain-finder
description: US copyright guidance for books and other published works — 95-year rule, HathiTrust rights codes, NYPL renewal search, Wikidata author dates. Use when the user asks whether a work is in the public domain, renewal status, or HathiTrust access rights.
---

# Public Domain Finder

## Disclaimer

Every tool response includes: **Guidance, not legal advice. US only.** Repeat that in user-facing summaries.

## When to use

- Public domain / copyright status for US **published** works
- HathiTrust `rightsCode` lookup by OCLC or ISBN
- Copyright **renewal** search (bundled NYPL index of renewals filed about 1950–1991; a hit needs a title match and an original registration year within ±1)
- Author **birth/death** years from Wikidata

## Tools (MCP `public-domain-finder`)

| Tool | Purpose |
|------|---------|
| `check_work` | Verdict: PD, likely PD, in copyright, or unknown |
| `hathitrust_rights` | HathiTrust Bibliographic API + rights verification |
| `find_renewal` | NYPL `cce-renewals` search: title plus original year ±1. Author alone is never a hit |
| `author_dates` | Wikidata P569/P570 |

## US rules (implemented)

- Compute PD cutoff: `publicationYear <= currentYear - 96` (e.g. 1930 and earlier in 2026).
- **After the cutoff through 1963**: in copyright if a title matches a renewal whose original registration year is within ±1; likely PD only when the full NYPL index has no such row. The three-row fixture is not enough for that negative, and returns unknown. An author match alone never counts.
- **1964–1977**: automatic renewal → treat as in copyright.
- **Foreign** or **unpublished**: return `unknown` and explain.

## Data setup

The CC0 NYPL index is bundled at `data/renewals-index.json` (see `data/renewals-index.ATTRIBUTION.txt`). Rebuild with `node scripts/build-renewals.js` if you want a fresher download. If that file is absent, searches use `data/renewals-fixture.json` and a miss in the renewal window is `unknown`, not `likely PD`.

## Limits

A renewal hit requires the title and an original registration year within one year. Index titles drop a trailing `, by ...` byline before comparison. Author overlap alone is ignored. The index can still miss a renewal or match a related edition. Not legal advice. US only.
