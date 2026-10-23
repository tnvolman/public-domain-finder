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
- Copyright **renewal** search (1950–1991 index; best for registrations 1931–1963)
- Author **birth/death** years from Wikidata

## Tools (MCP `public-domain-finder`)

| Tool | Purpose |
|------|---------|
| `check_work` | Verdict: PD, likely PD, in copyright, or unknown |
| `hathitrust_rights` | HathiTrust Bibliographic API + rights verification |
| `find_renewal` | Fuzzy search NYPL `cce-renewals` index |
| `author_dates` | Wikidata P569/P570 |

## US rules (implemented)

- Compute PD cutoff: `publicationYear <= currentYear - 96` (e.g. 1930 and earlier in 2026).
- **1931–1963**: PD only if not renewed — call `find_renewal` when unsure.
- **1964–1977**: automatic renewal → treat as in copyright.
- **Foreign** or **unpublished**: return `unknown` and explain.

## Data setup

Full renewal index: `node scripts/build-renewals.js` (downloads NYPL CC0 TSVs). Tests use `data/renewals-fixture.json` when the index is absent.

## Limits

Title/author matching is fuzzy and can miss or false-positive. HathiTrust terms were not verified (API use only). Not legal advice.
