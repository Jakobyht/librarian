# Librarian

[Search original sources](https://librarian.opal-bear-1824.chatgpt.site/) · [Explore an example of a counterclaim](https://librarian.opal-bear-1824.chatgpt.site/#erbil)

Librarian is a browser-based search tool for people who want to read and judge the sources themselves. It queries OpenAlex, Crossref, GOV.UK and data.europa.eu. A result links directly to the original and shows available text, matching terms, source confidence and limitations. Use **Inspect source** to record your own assessment.

## From 5,000 candidates to ten

[Try Deep search](https://librarian.opal-bear-1824.chatgpt.site/deep) · [Explore the cuts](https://librarian.opal-bear-1824.chatgpt.site/evidence) · [Architecture and reproduction](DEEP.md)

Follow the same papers from 5,000 through 500, 100, 30 and ten. Filter by title or identifier to inspect what was dropped. On 80 unused HealthVer claims the final ten contained a known opposing paper 13 times, or 37 with the original question. On 60 synthetic trial reversals the search found 58, tied with term matching. This is a research aid and provides no verdict.

## Search across sources

[Try federated search](https://librarian.opal-bear-1824.chatgpt.site/federated) · [Architecture, provider setup and reproduction](FEDERATION.md) · [Results and individual ranks](https://librarian.opal-bear-1824.chatgpt.site/evidence)

Compare PubMed, Crossref, OpenAlex and local results, including queries for contrary findings. The local companion can add Brave and Perplexity with explicitly allocated free requests. Neither web provider was available for our live test. The academic combination found 2 of 34 known opposing HealthVer targets and 19 of 40 reversed trial targets in the first 50. These scores fall short of 95%.

## Search 105,183 academic records

[Scientific benchmark](https://librarian.opal-bear-1824.chatgpt.site/evidence) · [Blind ranking review](https://librarian.opal-bear-1824.chatgpt.site/review) · [Method, limits and reproduction](RESEARCH.md)

[Search passages](https://librarian.opal-bear-1824.chatgpt.site/passages) · [Passage architecture and reproduction](PASSAGES.md) · [128-claim protocol](benchmark/passages/plan.md)

**Search passages** searches 889,091 abstract segments locally. Enable **Include earlier research leads** to combine it with the older candidate pool. On 128 unused HealthVer claims this raised opposing-paper recall from 33 to 43 hits at equal budgets. Adding the original question reached 77. Only 98 targets could be uniquely linked. No paid inference is involved.

### Earlier countercheck

[Countercheck architecture and results](DISCOVERY.md) · [Frozen test plan](benchmark/discovery-plan.md)

Enter a claim. **Research only** searches titles and abstract terms from 100,000 distinct OpenAlex DOIs across 26 fields and 5,183 SciFact records. **Search by meaning** compares the query with every record independently of keyword overlap. **Find counterevidence** combines earlier leads, this scan and a local title reranker. The first download is about 28 MB for Research, 40 MB for meaning or 56 MB for the full countercheck. The local routes do not need an API key.

On the earlier 103 HealthVer claims, the previous countercheck recovered a linked opposing paper in the first ten for 12 claims. The revision found 13. Adding the original question as a separate input found 26. The earlier SciFact-Open comparison fell from 84 to 83 of 105. The new ranking does not show a reliable overall improvement. The optional wording check makes frequent errors. Verify the paper before deciding what it establishes.

## Try the original local library

[Compare the rankings yourself](https://librarian.opal-bear-1824.chatgpt.site/bench.html) · [Try the gravity question](https://librarian.opal-bear-1824.chatgpt.site/#gravity)

Choose **Search settings → Use local sources only** before searching to keep the query on this device. The default also contacts the four live catalogs. The local library downloads about 10 MB of assets on first use. All local searches run without paid API calls. The default search includes both local collections and NASA. Some DOIs overlap.

| Collection | Coverage | What it can tell you |
| --- | --- | --- |
| Local library · OpenAlex | 5,199 distinct DOIs across 26 fields | Titles and publication metadata. A lead for further reading. |
| Local library · Wikipedia | 5,457 distinct titles | One archived passage per article. Check cited originals and current revisions. |
| Science index · NASA | 92 pages and sections | Selected introductory science explanations. Multiple sections can share one URL. |
| Live catalogs | Up to 12 records per provider and query | Additional metadata and, when available, abstracts and descriptions. |

These records include many articles from one encyclopedia. Counting them does not establish independent evidence. The paper sample comes from up to 200 highly cited articles per OpenAlex field, restricted to DOI records marked as non-retracted at collection. This favors older and popular work. Citation counts play no role in the local score.

### How the local library works

1. **Prepare once.** [prepare.py](engine/prepare.py) collects public records and compresses the pretrained [Potion Base 4M](https://huggingface.co/minishlab/potion-base-4M) token table. [vectors.cjs](engine/vectors.cjs) embeds the paper titles and each Wikipedia title twice plus its passage once. It saves one 128-number vector per record. The original weights are converted to signed 8-bit values with a per-token scale. Stored document vectors also use signed bytes.
2. **Load once per worker.** [worker.js](engine/worker.js) fetches public assets, builds a word-to-record index in memory and normalizes the stored vectors. This work runs off the main page thread. Benchmark labels are never loaded by the main search.
3. **Search on the device.** [semantic.js](engine/semantic.js) splits the question into English word pieces. Each has a fixed learned vector. Add them, then scale the sum to length one. The dot product with a unit document vector is cosine similarity. Higher values mean a closer direction. This simple model loses word order. Opposite claims can be neighbors.
4. **Combine signals.** The library uses BM25 with k1 = 1.2, b = 0.45 and a title frequency multiplier of 2.5. Divide BM25 by the sum of query term weights, then add 0.65 times cosine similarity. The library compares 10,656 × 128 coordinate pairs per question. That is small enough for an exact scan. At much larger scales the asset download, memory cost and scan time would justify a server-side index.
5. **Screen weak matches.** See the thresholds in [semantic.js](engine/semantic.js). For example, a two-word query with only one word present needs at least 0.70 cosine. Keep results scoring at least 69% of the leading eligible score, up to 12. For comparison with other catalogs, rescale a library score S to 87 × S / (S + 0.55). A duplicate with a qualifying live match gets the higher score. Shared DOI or URL records merge and withdrawal flags take precedence. Review broader results through **See how this search worked**.

### Measured retrieval

| Method | First | Top 5 | MRR@10 |
| --- | ---: | ---: | ---: |
| BM25 | 75.8% | 89.7% | 0.8192 |
| Embeddings | 61.1% | 79.5% | 0.6918 |
| Combined | 78.0% | 91.4% | 0.8408 |
| Combined with the app’s library filters | 74.0% | 83.4% | 0.7823 |

The [benchmark](benchmark/run.cjs) uses real anonymized queries from [Natural Questions](https://aclanthology.org/Q19-1026/) as distributed in [DPR](https://github.com/facebookresearch/DPR). From its NQ development file we took the first positive passage for each distinct article title and its corresponding query. We sorted titles by SHA-256, used the first 200 for development and held out the next 1,000 for this evaluation. This is a custom test on a small collection. The packaged record data contain no benchmark question fields. We did not train the pretrained model or audit its original training data for overlap.

Each query has one known target article in the library. First and Top 5 count hits. MRR@10 averages reciprocal rank, with zero below rank 10. The filtered row runs the provider's final merge and ranking with only Local library enabled. The other rows compare unscreened rankings. Adding embeddings brought 20 additional targets into the top five and displaced 3. Screening reduced the combined count by 80 overall. The test does not measure scientific correctness, scholarly retrieval, open-web coverage, precision on unanswerable questions or the final order after mixing external results.

Run with Node 22 or later. Each [saved record](benchmark/results.json) lists query, title and four ranks in the table order. Zero means absent from the returned 12. The runner compares every rank and the engine and asset hashes.

```sh
node --test tests.cjs
node benchmark/run.cjs --dev
node benchmark/run.cjs
```

To rebuild, use Python 3.12 with numpy and ijson in a virtual environment. Keep the download cache outside the served directory. An empty cache fetches the pinned model, DPR file and fresh OpenAlex metadata. The latter changes over time. The checked-in files reproduce this benchmark. Use a new evaluation set after tuning against known test cases.

```sh
python3 engine/prepare.py ../library-cache
node engine/vectors.cjs
node benchmark/run.cjs --write
```

## Science index and live catalogs

### Follow one query through the code

1. [crawl.py](engine/crawl.py) checks robots rules, discovers article links on five NASA topic menus and reads a bounded set of public pages. It extracts article text and splits one long overview into sections.
2. [build.cjs](engine/build.cjs) creates [index.json](engine/index.json) in advance. Each word maps to a list of document IDs, frequencies and title flags. A document stores its link, title, issuer, length and a short excerpt. The temporary full-text input stays outside the release.
3. [search.js](engine/search.js) normalizes common question words, simple English plurals and a small set of word variants. In this snapshot, gravity occurs in 24 documents and force in 18. Their overlap contains 13. Six pass both the coverage and heading tests. A single page contributes at most one section per query.
4. For each matching term the local index uses BM25 with k1 = 1.2 and b = 0.75. It adds one extra inverse document frequency for a title match. Rare terms are more informative. Repetition adds diminishing value and document length is accounted for. See [Lucene’s BM25 reference](https://lucene.apache.org/core/9_11_0/core/org/apache/lucene/search/similarities/BM25Similarity.html).
5. [catalog.js](catalog.js) merges exact DOIs or URLs. For NASA and live catalogs, queries with up to three meaningful terms require every term. Longer queries require at least 75% rounded up. Catalog results also require a title match or complete coverage for multi-term queries. In paired searches either route can qualify a record. Sources with no qualifying matches can contribute zero results.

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

The standalone search software in `engine/` (JS, CJS and Python) and the benchmark runners are available under the [MIT license](engine/LICENSE). See [third-party credits and licenses](engine/NOTICE.txt) for the public data and model. Third-party material, including indexed titles and excerpts, retains its original terms. Sources are linked in every record. The existing app, sample records and brand are outside this grant.

## Test a claim

Write the claim and choose a result that would challenge it, then choose a topic search and an alternative search. They have the same limits and a shared ranking rule. A paper found by both uses its better match. Inspect originals and record supporting, conflicting, qualifying, inconclusive or out-of-scope readings. The review shows contradictions first, including excluded papers. Missing counterevidence cannot establish a claim. Use **Revise as new test** to preserve previous decisions.

The saved Erbil example contains shortened public catalog records from a paired search on 16 December 2026. Its highlighted paper is [Rasul, Balzter and Smith on the daytime surface urban cool island](https://doi.org/10.1016/j.uclim.2015.09.001). Follow each source for context, attribution and reuse terms.

## Run locally

Serve the directory with `python3 -m http.server 8000 --bind 127.0.0.1` and open [Librarian locally](http://127.0.0.1:8000). Use Node.js 22 or later to run `node --test tests.cjs`. No package install, server-side model or API credentials are required.

## Privacy and limitations

Search terms go directly to selected external catalogs, which may apply rate limits and their own data policies. Avoid sensitive queries. Notes and completed tests use this browser's local storage. Export a JSON copy for safekeeping. Clearing browser data removes local reviews. Static hosting provides no shared accounts or synchronized editing.

The result window is limited. Catalog failures are shown, and a successful search cannot establish comprehensive coverage or independent replications.
