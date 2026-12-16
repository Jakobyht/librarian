# Librarian

[Search original sources](https://librarian.opal-bear-1824.chatgpt.site/) · [Explore an example of a counterclaim](https://librarian.opal-bear-1824.chatgpt.site/#erbil)

Librarian is a browser-based search tool for people who want to read and judge the sources themselves. It queries OpenAlex, Crossref, GOV.UK and data.europa.eu. A result links directly to the original and shows available text, matching terms, source confidence and limitations. Use **Inspect source** to record your own assessment.

## How to read the results

The search returns up to 12 items per selected catalog and query. Matching DOIs or URLs merge, with the original retrieval paths retained. For each query, term coverage in the title or excerpt contributes up to 55 points. Title matches add up to 20. The remaining 25 reflect available text (12), named outlet or catalog (5), date (4), and DOI or public sector catalog record (4). Explicit preprint or posted-content labels cost 6 points. Withdrawal flags take precedence over the entire score.

**Fit** estimates topical relevance. **Source confidence** measures how much can be checked in the available metadata. It is capped at moderate because this tool cannot assess full study methods. Neither measure is a probability of truth. Literal matching can miss synonyms or misunderstand a negation. An index listing cannot establish peer review. Citations and support for a hypothesis never increase rank.

## Test a claim

Write the claim and choose a result that would challenge it, then choose a topic search and an alternative search. They have the same limits and a shared ranking rule. A paper found by both uses its better match. Inspect originals and record supporting, conflicting, qualifying, inconclusive or out-of-scope readings. The review shows contradictions first, including excluded papers. Missing counterevidence cannot establish a claim. Use **Revise as new test** to preserve previous decisions.

The saved Erbil example contains shortened public catalog records from a paired search on 16 December 2026. Its highlighted paper is [Rasul, Balzter and Smith on the daytime surface urban cool island](https://doi.org/10.1016/j.uclim.2015.09.001). Follow each source for context, attribution and reuse terms.

## Run locally

Serve the directory with `python3 -m http.server 8000 --bind 127.0.0.1` and open [Librarian locally](http://127.0.0.1:8000). Use Node.js 22 or later to run `node --test tests.cjs`. No package install, server-side model or API credentials are required.

## Privacy and limitations

Search terms go directly to selected catalogs, which may apply rate limits and their own data policies. Avoid sensitive queries. Notes and completed tests use this browser's local storage. Export a JSON copy for safekeeping. Clearing browser data removes local reviews. Static hosting provides no shared accounts or synchronized editing.

The result window is limited. Catalog failures are shown, and a successful search cannot establish comprehensive coverage or independent replications.
