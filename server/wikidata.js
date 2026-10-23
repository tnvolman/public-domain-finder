"use strict";

async function wikidataSearch(name, fetchImpl = fetch) {
  const url = new URL("https://www.wikidata.org/w/api.php");
  url.searchParams.set("action", "wbsearchentities");
  url.searchParams.set("search", name);
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  const res = await fetchImpl(url.toString(), {
    headers: { "User-Agent": "public-domain-finder/0.1" },
  });
  if (!res.ok) throw new Error(`Wikidata search HTTP ${res.status}`);
  const data = await res.json();
  const hit = data.search?.[0];
  if (!hit) {
    return { name, found: false, license: "Wikidata (CC0)" };
  }

  const entityUrl = new URL("https://www.wikidata.org/wiki/Special:EntityData/" + hit.id + ".json");
  const entRes = await fetchImpl(entityUrl.toString(), {
    headers: { "User-Agent": "public-domain-finder/0.1" },
  });
  if (!entRes.ok) throw new Error(`Wikidata entity HTTP ${entRes.status}`);
  const entData = await entRes.json();
  const entity = entData.entities?.[hit.id];
  const claims = entity?.claims || {};

  const birth = extractDateClaim(claims.P569);
  const death = extractDateClaim(claims.P570);

  return {
    name,
    found: true,
    wikidataId: hit.id,
    label: hit.label,
    description: hit.description,
    birthDate: birth,
    deathDate: death,
    license: "Wikidata (CC0)",
  };
}

function extractDateClaim(claimList) {
  if (!claimList?.length) return null;
  const time = claimList[0]?.mainsnak?.datavalue?.value?.time;
  if (!time) return null;
  const m = time.match(/^([+-]?\d{4})/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  return { precision: claimList[0]?.mainsnak?.datavalue?.value?.precision, raw: time, year };
}

async function authorDates(name, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  return wikidataSearch(name, fetchImpl);
}

module.exports = { authorDates, wikidataSearch, extractDateClaim };
