# Librarian

[Search original sources](https://librarian.opal-bear-1824.chatgpt.site/) · [Explore an example of a counterclaim](https://librarian.opal-bear-1824.chatgpt.site/#erbil)

Librarian is a browser-based search tool for people who want to read and judge the sources themselves. It queries OpenAlex, Crossref, GOV.UK and data.europa.eu. A result links directly to the original and shows available text, matching terms, source confidence and limitations. Use **Inspect source** to record your own assessment.

## Try the index

[Is gravity a force?](https://librarian.opal-bear-1824.chatgpt.site/#gravity) opens a live search. Select **See how this search worked** to see document IDs, term frequencies across the collection, the overlap and local lookup time. To search only the downloaded index, leave just **Science index** selected under **Search settings**.

There are two retrieval paths. A small independent science index covers NASA Space Place articles and sections of NASA Science’s overview of forces. Four live catalogs extend the range of topics. Neither path uses a language model. The science index can respond while the other services finish. The independent index has a limited scope and is rebuilt manually. It does not cover the whole web.

### Follow one query through the code

1. [crawl.py](engine/crawl.py) checks robots rules, discovers article links on five NASA topic menus and reads a bounded set of public pages. It extracts article text and splits one long overview into sections.
2. [build.cjs](engine/build.cjs) creates [index.json](engine/index.json) in advance. Each word maps to a list of document IDs, frequencies and title flags. A document stores its link, title, issuer, length and a short excerpt. The temporary full-text input stays outside the release.
3. [search.js](engine/search.js) normalizes common question words, simple English plurals and a small set of word variants. In this snapshot, gravity occurs in 24 documents and force in 18. Their overlap contains 13. Six pass both the coverage and heading tests. A single page contributes at most one section per query.
4. For each matching term the local index uses BM25 with k1 = 1.2 and b = 0.75. It adds one extra inverse document frequency for a title match. Rare terms are more informative. Repetition adds diminishing value and document length is accounted for. See [Lucene’s BM25 reference](https://lucene.apache.org/core/9_11_0/core/org/apache/lucene/search/similarities/BM25Similarity.html).
5. [catalog.js](catalog.js) merges exact DOIs or URLs. Queries with up to three meaningful terms require every term. Longer queries require at least 75% rounded up. Catalog results also require a title match or complete coverage for multi-term queries. In paired searches either route can qualify a record. Sources with no qualifying matches can contribute zero results.

### How to read the results

Up to 55 points come from term coverage, 20 from title coverage, 6 from a focused title and 10 from text and provenance metadata. Indexed science explanations can add 9 points from the index score plus 18 for short or question-style queries. Explicit preprint or posted-content labels cost 6 points. Withdrawal flags take precedence. These weights are design choices and can be tested against independently judged examples.

**Fit** estimates topical relevance. **Source confidence** measures how much can be checked in the available metadata. It is capped at moderate. Neither measure is a probability of truth. Word matching can miss synonyms, conflate senses and overlook negation. Requiring several terms trades recall for precision. A source may match a passage outside the displayed excerpt. Confirm the full context before using a finding.

### Rebuild the science index

The bundled index works as delivered. To refresh it, use Python 3 with beautifulsoup4 installed and Node.js 22 or later. Run from the repository root. Check the crawl log before replacing the index, since remote pages and access policies can change.

```sh
python3 engine/crawl.py ../science-pages.json
node engine/build.cjs ../science-pages.json
node --test tests.cjs
```

The new standalone crawler, index builder and query engine in `engine/` are available under the [MIT license](engine/LICENSE). The license covers these three software files only. Third-party material, including indexed titles and excerpts, retains its original terms. Sources are linked in every record. The existing app, sample records and brand are outside this grant.

## Test a claim

Write the claim and choose a result that would challenge it, then choose a topic search and an alternative search. They have the same limits and a shared ranking rule. A paper found by both uses its better match. Inspect originals and record supporting, conflicting, qualifying, inconclusive or out-of-scope readings. The review shows contradictions first, including excluded papers. Missing counterevidence cannot establish a claim. Use **Revise as new test** to preserve previous decisions.

The saved Erbil example contains shortened public catalog records from a paired search on 16 December 2026. Its highlighted paper is [Rasul, Balzter and Smith on the daytime surface urban cool island](https://doi.org/10.1016/j.uclim.2015.09.001). Follow each source for context, attribution and reuse terms.

## Run locally

Serve the directory with `python3 -m http.server 8000 --bind 127.0.0.1` and open [Librarian locally](http://127.0.0.1:8000). Use Node.js 22 or later to run `node --test tests.cjs`. No package install, server-side model or API credentials are required.

## Privacy and limitations

Search terms go directly to selected catalogs, which may apply rate limits and their own data policies. Avoid sensitive queries. Notes and completed tests use this browser's local storage. Export a JSON copy for safekeeping. Clearing browser data removes local reviews. Static hosting provides no shared accounts or synchronized editing.

The result window is limited. Catalog failures are shown, and a successful search cannot establish comprehensive coverage or independent replications.
