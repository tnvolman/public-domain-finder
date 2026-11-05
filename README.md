# Public Domain Finder

A zero-dependency Cursor plugin that gives US copyright guidance for a published work from its publication year, an NYPL renewal search, HathiTrust rights codes, and Wikidata author dates.

Guidance, not legal advice. US only. Every tool response includes that sentence.

## Install in Cursor

You need Node.js 18 or later on your `PATH`. The server uses the Node standard library (`readline`, `fs`, `path`, `child_process`) and global `fetch`. There is no `package.json` and nothing to install with npm.

This repository is an Agent Plugin. [`plugin.json`](plugin.json) at the repo root names it `public-domain-finder`, points `skills` at `./skills/`, and points `mcpServers` at [`mcp.json`](mcp.json). [`mcp.json`](mcp.json) starts one stdio process with the plugin root on the path and as the working directory:

```json
{
  "command": "node",
  "args": ["${CURSOR_PLUGIN_ROOT}/server/index.js"],
  "cwd": "${CURSOR_PLUGIN_ROOT}"
}
```

That process speaks newline-delimited JSON-RPC on stdin and stdout. Cursor expands `${CURSOR_PLUGIN_ROOT}` to the installed plugin directory.

Cursor's plugin docs (read 23 October 2026 from [cursor.com/docs/plugins](https://cursor.com/docs/plugins)) load a local plugin from a folder under `~/.cursor/plugins/local/`:

1. Copy this repository to `~/.cursor/plugins/local/public-domain-finder/` so `plugin.json` and `mcp.json` are at the top of that folder. Clone straight into the folder, or copy the files. Cursor skips a symlink whose target sits outside `~/.cursor/plugins/local`.
2. Restart Cursor, or run **Developer: Reload Window**.
3. Open **Customize** and confirm the plugin's skill and MCP server.

On Enterprise, local imports also require **Allow Local Plugin Imports** under **Dashboard → Settings → Security & Identity → Marketplace and Plugins**. That setting is off by default, and a marketplace plugin of the same name takes precedence over the local copy.

The NYPL renewal index is already in [`data/renewals-index.json`](data/renewals-index.json) (165,078 rows, about 28 MB). Attribution is in [`data/renewals-index.ATTRIBUTION.txt`](data/renewals-index.ATTRIBUTION.txt). To rebuild it from upstream:

```bash
node scripts/build-renewals.js
```

That downloads the TSV files in [NYPL/cce-renewals](https://github.com/NYPL/cce-renewals) `data/` on `master`. If `data/renewals-index.json` is missing, searches use the three-row sample in [`data/renewals-fixture.json`](data/renewals-fixture.json), and a miss in the renewal window is `unknown`.

## Tools

| Tool | Input | What it does |
|------|--------|----------------|
| `check_work` | `title`, `author`, `year`, optional `isbn`, `oclc`, `foreign`, `unpublished` | US published-work verdict: `PD`, `likely PD`, `in copyright`, or `unknown` |
| `find_renewal` | `title`, `year`, optional `author` | Local NYPL search. A hit needs a title match and an original registration year within ±1. Author alone never counts |
| `hathitrust_rights` | `id` (OCLC, ISBN, or `oclc:` / `isbn:` / `lccn:`) | One HathiTrust Bibliographic API full-record lookup, then a cutoff check of the rights code |
| `author_dates` | `name` | Wikidata birth and death years (P569 / P570). Not an input to `check_work` |

## Examples

These are `check_work` calls made on 23 October 2026 against the bundled NYPL index. The JSON is the tool output, unchanged.

*Strangers on a Train*, Patricia Highsmith, 1950. Arguments:

```json
{
  "title": "Strangers on a train",
  "author": "Patricia Highsmith",
  "year": 1950
}
```

```json
{
  "disclaimer": "Guidance, not legal advice. US only.",
  "verdict": "in copyright",
  "reasons": [
    "NYPL renewal index: 1 title match(es) with an original registration year within 1 year of 1950.",
    "95-year term: works published 1930 or earlier are PD in 2026 (published 1950).",
    "Works published 1931–1963 enter the public domain only if copyright was not renewed.",
    "A renewal record was found for this work."
  ],
  "publicationYearCutoff": 1930,
  "currentYear": 2026,
  "title": "Strangers on a train",
  "author": "Patricia Highsmith",
  "publicationYear": 1950
}
```

The matching row is Mary Patricia Highsmith, *Strangers on a train.*, original registration `A41904` dated `1950-03-15`, renewal id `R663598` dated `1977-06-06`.

*Gone with the Wind*, Margaret Mitchell, 1936. Arguments:

```json
{
  "title": "Gone with the Wind",
  "author": "Margaret Mitchell",
  "year": 1936
}
```

```json
{
  "disclaimer": "Guidance, not legal advice. US only.",
  "verdict": "in copyright",
  "reasons": [
    "NYPL renewal index: 2 title match(es) with an original registration year within 1 year of 1936.",
    "95-year term: works published 1930 or earlier are PD in 2026 (published 1936).",
    "Works published 1931–1963 enter the public domain only if copyright was not renewed.",
    "A renewal record was found for this work."
  ],
  "publicationYearCutoff": 1930,
  "currentYear": 2026,
  "title": "Gone with the Wind",
  "author": "Margaret Mitchell",
  "publicationYear": 1936
}
```

Those two rows are both original registration date `1936-06-30`, renewal ids `R318690` and `R318689`, renewed `1963-07-01`. The 1939 motion-picture edition is outside the ±1 year window and is not one of the two matches.

## Rules the code applies

`server/copyright.js` uses the calendar year at runtime. The public-domain cutoff is `currentYear - 96` (1930 in 2026, which is the year the tests pin). A publication year on or before that cutoff is `PD`.

- A year after the cutoff through 1963 is `in copyright` when the NYPL index has a title match whose original registration year (`odat`) is within 1 year of the publication year. It is `likely PD` when the full index has no such row. It is `unknown` when the title is missing, or when the only file loaded is the three-row fixture and that fixture has no match. An author match alone never counts.
- 1964–1977 is `in copyright`. The code describes those years as automatic renewal and does not search the renewal index.
- A year after 1977 is `in copyright`. The reason text says the 1976 Act term is not fully modeled. There is no life-plus-70 calculation.
- `foreign: true` is `unknown`. The reason text says country-of-origin, URAA, and treaty rules are not modeled.
- `unpublished: true` is `unknown`. The reason text says life-of-author terms are not modeled.
- A missing year is `unknown`, unless `isbn` or `oclc` is set and a HathiTrust record supplies one.

`find_renewal` lowercases and strips punctuation. An index title also loses a trailing `, by ...` byline and trailing punctuation before it is compared, so `Hilltop` matches `Hilltop, by Evelyn Miller Pierce.` A row is kept only when that title matches (equal, contained, or every significant query token is present) and `odat` is within ±1 year. Author text only affects rank among those rows. At most 10 rows are returned.

## Limits

This is guidance for a quick US published-work check. It is not legal advice, and it is not a search of the US Copyright Office.

A `likely PD` result means the bundled NYPL index had no title match within one year of the publication year. That can still be wrong: the index can miss a renewal, and a contained title can attach a related edition. With only `data/renewals-fixture.json`, the same miss is `unknown`, not `likely PD`. Author overlap by itself never produces a match, so a 1962 renewal of one Agatha Christie book does not flag a different Christie book from 1939.

The NYPL files are renewal entries from about 1950 through 1991, plus a few later years. They are not a complete list of US renewals, and some titles are thin. Absence from the index is not proof that a copyright was never renewed.

`author_dates` does not change a verdict. Foreign works, unpublished works, and the post-1977 term each stop at the branches above. There is no separate path for sound recordings or other classes of work; a year is handled as a US publication year.

HathiTrust checking compares `pd`, `pdus`, `ic`, `ic-world`, and `icus` with the same 95-year cutoff when the record has a publication year. `icus` is labeled in copyright in the United States and public domain elsewhere, and it is treated as in-copyright for that US cutoff check. For `pd` and `pdus`, a mismatch note is added when the year is after the cutoff and after 1923. Other codes are labeled from a short table (`und`, `world`, `noprv`, `cc`) or reported as unknown. The rights code is not re-decided locally.

`hathitrust_rights` and `author_dates` need outbound HTTPS. `check_work` calls HathiTrust only when `isbn` or `oclc` is present and `year` is missing. `find_renewal` reads a local file.

## Data sources and licenses

### NYPL renewals (CC0)

Renewal rows come from [NYPL/cce-renewals](https://github.com/NYPL/cce-renewals). On 23 October 2026 the raw [`LICENSE`](https://raw.githubusercontent.com/NYPL/cce-renewals/master/LICENSE) file was the CC0 1.0 Universal legal code, beginning "CC0 1.0 Universal". The upstream README describes tab-delimited *Catalog of Copyright Entries* renewals for 1950–1977 (Project Gutenberg transcriptions) and 1978–1991 (Copyright Office database), with a sprinkling of later years from data Google released. `scripts/build-renewals.js` downloads whatever `.tsv` files are in that repository's `data/` directory on `master`. The committed index is the 23 October 2026 build of those files: 165,078 rows, 29,085,662 bytes, fields `author`, `title`, `oreg`, `odat`, `id`, and `rdat`. See [`data/renewals-index.ATTRIBUTION.txt`](data/renewals-index.ATTRIBUTION.txt). The three-row fixture remains in the repo for the case where the index file is absent.

### Wikidata (CC0 for the data this tool reads)

On 23 October 2026, [Wikidata:Copyright](https://www.wikidata.org/wiki/Wikidata:Copyright) and [Wikidata:Licensing](https://www.wikidata.org/wiki/Wikidata:Licensing) said that structured data in the main, Property, Lexeme, and EntitySchema namespaces is released under Creative Commons Zero (CC0). The copyright page footer says text in other namespaces is available under Creative Commons Attribution-ShareAlike (the footer link is BY-SA 4.0), and that additional terms may apply, including the Wikimedia Terms of Use and Privacy Policy. `author_dates` searches entities and reads claims P569 and P570 from `Special:EntityData`. That is structured entity data.

### HathiTrust (checked 23 October 2026)

Live HTML on `www.hathitrust.org` was not readable from this environment. Direct requests returned HTTP 403 with Cloudflare `cf-mitigated: challenge` (the body title was "Just a moment..."). A reader proxy received the same challenge, and a fetch of the HTML timed out. These are the documents that were read:

- **Policy PDF, downloaded from HathiTrust.** [HathiTrust Policy on Metadata Sharing and Use](https://www.hathitrust.org/files/FINAL%20HT%20Policy_%20Metadata%20Sharing%20and%20Use.pdf) (PDF 1.5, 3 pages, 86,915 bytes). Recommended March 2019, approved by the Program Steering Committee on 4 April 2019 and by the Board of Governors on 3 June 2019. For metadata HathiTrust openly shares, the policy waives rights HathiTrust may have, dedicates HathiTrust's own contributions to the public domain under CC0, requires members and contributors to dedicate theirs under CC0, and allows users to access, download, collect, modify, and otherwise use the metadata, subject to applicable law and contractual restrictions. Attribution is requested as a courtesy. The policy gives no warranties, offers the metadata as-is, and says metadata may change. It lists bibliographic metadata and rights metadata among the types covered, and says type-specific sub-policies would be published on the website. Those sub-policies are not in the PDF.

- **Acceptable Use Policy, Internet Archive capture `20260527060820` (27 May 2026)** of <https://www.hathitrust.org/the-collection/terms-conditions/acceptable-use-policy/>. The page says "Version: June 24, 2021". It forbids attempting to automate download of material from HathiTrust, or otherwise obtaining material in bulk, including page images, page text, or metadata, other than products intended for that purpose such as the Hathifiles and Datasets. It also says use of any public HathiTrust API may be subject to additional terms in that API's documentation, and that metadata provided by HathiTrust may generally be reused, with some sets carrying conditions noted at distribution.

- **Bibliographic API docs, Internet Archive capture `20250519141248` (19 May 2025)** of <https://www.hathitrust.org/member-libraries/resources-for-librarians/data-resources/bibliographic-api/>. The API returns bibliographic, rights, and volume information for a standard identifier. It is for small numbers of items and is not a search API. Bulk retrieval is directed to OAI or the hathifiles. The page says use of the data may be subject to third-party agreements such as OCLC's Record Use policy, and that permission must be sought for bulk retrieval of OCLC records by non-OCLC members. It repeats the metadata-sharing language: harvest, modify, and use unless a depositing institution's contract restricts it; no warranties; HathiTrust's own contributions are dedicated under CC0. This plugin calls `https://catalog.hathitrust.org/api/volumes/full/{type}/{value}.json` once per lookup. OCLC's own Record Use policy was not fetched separately.

- **Metadata sharing page, Internet Archive capture `20250519145110` (19 May 2025)** of <https://www.hathitrust.org/member-libraries/resources-for-librarians/metadata-in-the-digital-library/metadata-sharing-and-use-policy/>. This copy includes the 2019 policy and later sub-policies. The Bibliographic Metadata Sharing Policy, last updated 7 October 2021, says that to the extent HathiTrust owns any copyright in bibliographic metadata, that metadata is shared under CC0 1.0 Universal. It asks users to follow WorldCat Rights and Responsibilities for records from the OCLC WorldCat database. The Rights-Related Metadata Sharing Policy, last updated 8 September 2021, treats rights metadata as shareable except listed sensitive fields. The page names Bibliographic API `rightsCode` and `usRightsString` as published rights metadata. Fields it says must not be shared include CRMS "Note", "Note Category", "Ticket", and "Reviewer" (reviewer email addresses). This plugin does not request those fields.

- **Access and Use Policy, Internet Archive capture `20260624223226` (24 June 2026)** of <https://www.hathitrust.org/the-collection/search-access/access-use-policy/>. Rights statements are per volume. HathiTrust says it does not have authority to grant or deny permission to use images from public-domain or open-access volumes, and it repeats the metadata harvest / CC0 / no-warranty paragraph. `pd` and `pdus` are different statements (public domain, and public domain in the United States). This plugin reads rights codes. It does not download page images.

## Privacy

What leaves the machine is listed in [PRIVACY.md](PRIVACY.md). Renewal search is local. A HathiTrust call sends an identifier; a Wikidata call sends an author name.

## Tests

```bash
node scripts/prove.js
```

The script checks the 2026 cutoff, the verdict table, the bundled Highsmith renewal (`R663598`), that *Gone with the Wind* (1936) and *The Grapes of Wrath* (1939) are not `likely PD`, that a 1962 Agatha Christie renewal does not match an unrelated 1939 Christie book, the `icus` label, `${CURSOR_PLUGIN_ROOT}` in `mcp.json`, the MIT copyright line, and a stdio `tools/list` / `tools/call` round trip.

## Repository license

The plugin code is [MIT](LICENSE), Copyright (c) 2026 Michael McClanahan. [`plugin.json`](plugin.json) names the same author and license. The NYPL rows stay under CC0; see the attribution file above.

Built by Michael McClanahan (@tnvolman)
