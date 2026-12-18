# Independent retrieval and falsification

See [passage retrieval](PASSAGES.md) for the later audit of these 103 cases and a new evaluation.

[Run the benchmark explorer](https://librarian.opal-bear-1824.chatgpt.site/evidence) · [Frozen protocol](benchmark/discovery-plan.md) · [Per-claim results](benchmark/discovery.json) · [Earlier system](RESEARCH.md)

## Search architecture

1. **Research only** retains the earlier retrieval path. This makes its results a useful comparison when testing a claim.
2. **Search by meaning** scans all 105,183 records on the device. It needs no lexical shortlist. Each paper has two unit directions. The original 128-dimensional Potion embedding encodes word pieces. We also fit [latent semantic analysis](https://scikit-learn.org/stable/modules/generated/sklearn.decomposition.TruncatedSVD.html) directly to the title-weighted scientific posting lists. Terms must occur in at least ten documents and at most 38% of the collection. We weight by log frequency and inverse document frequency, remove the first shared component of a 97-component decomposition and dampen larger components. This gives 96 scientific coordinates. The browser adds matching term vectors for the query, normalizes, and compares directions with every paper. Cosine scores get weights 0.54 for Potion and 0.46 for scientific topics. Unrecognized queries use Potion alone. Topic similarity does not imply agreement.
3. **Find counterevidence** merges 32 vector leads with the earlier results, challenge list and two lexical lists. A local [MS MARCO TinyBERT](https://huggingface.co/cross-encoder/ms-marco-TinyBERT-L2-v2) cross-encoder reads the claim and each candidate title together. Its input is limited to 62 query and 46 title word pieces. It can miss evidence found only in abstracts. We preserve up to seven early challenge results. A new vector lead can earn a slot by ranking in the top three of the scan and top ten of the joint model. Remaining candidates compete by reciprocal ranks across search routes. [Full selection rules](engine/discovery.js). The weights and thresholds were chosen using development examples. There are no claim-specific exceptions.
4. **Original question** is optional. We interleave the claim countercheck with ordinary Research for the question, deduplicating by record. The previous countercheck is the fallback when the new model fails to load. The app identifies the fallback. A separate input check suppresses weak results with fewer than two recognized concept terms, no original results and best vector similarity below 0.5. We added this after a nonsense-query test and verified zero changes to measured countercheck lists across all four evaluations.
5. **Check a passage** compares user-supplied text with the claim using a logistic classifier fit to 743 HealthVer and 957 SciFact training pairs. The features include lexical overlap, negation, change direction, uncertainty and null language. A possible conflict requires a directional cue and at least two shared terms. Explicit null cues trigger abstention. Scores are not probabilities of scientific truth. No passage is transmitted or used to rerank papers.

The neural files load on demand. No model API, remote inference or paid credits are required. The search worker runs a single-threaded ONNX Runtime Web session. This needs a recent browser with WebAssembly SIMD. The app distributes metadata, weights and derived features. It does not publish the temporary TREC-COVID index or new test passages.

## Why HealthVer is hard

[HealthVer](https://aclanthology.org/2021.findings-emnlp.297/) includes human annotations relating a claim to a passage. The original task supplies that passage. We require retrieval from all 171,332 TREC-COVID records first. The authors collected evidence around research questions. A snippet can omit key context. Original questions can closely reflect the selection process.

[Replaying 109 old cases](benchmark/health-audit.json) gave 16 countercheck hits. For 25 the match was ambiguous or too short. Of the remaining 68 failures, 26 missed both shortlists, 22 fell out before the final candidate ranking, 16 ranked too low and four appeared only in Research. These are mutually exclusive stages. Of 25 unmatched cases, 24 had an exact normalized passage shared by multiple records, and one had only a short passage. Shared text may reflect duplicate records or generic language. Counting every exact passage match raised the old countercheck to 29/109. Searching the original question alone in Research found 37/109 under strict linkage. These observations cannot establish a single cause for every miss.

## Results after freezing revision e738393

We excluded normalized earlier claims and used HealthVer dev as a new evaluation set. Its name is the authors’ split designation. No retrieval score from that split informed tuning. New claims can share underlying articles and topics with earlier ones. Of 103 opposing cases, 11 concerned topics outside the earlier HealthVer test. The new countercheck missed all 11. The smaller group is too limited for a domain-wide estimate.

| Data and endpoint | Prior | Revised |
| --- | ---: | ---: |
| Fresh HealthVer, opposing | 12 / 103 | 13 / 103 |
| Fresh HealthVer, supporting | 23 / 115 | 22 / 115 |
| Earlier HealthVer, opposing | 16 / 109 | 15 / 109 |
| Earlier SciFact-Open, opposing | 84 / 105 | 83 / 105 |
| Earlier SciFact-Open, supporting | 82 / 115 | 84 / 115 |
| Development SciFact, opposing | 53 / 64 | 53 / 64 |

One linked opposing result within ten is a hit. For the primary comparison the new engine gained three and lost two. The 12.6% rate has a descriptive Wilson 95% interval of 7.5–20.4%. A 95% hit rate required 98 successes. Only 83 had a qualifying unique document match. With all exact passage matches allowed, both versions found 20/103. Using the original question and claim together found 26/103, or 40/103 under the broader rule. Question-only Research found 39/103 or 52/103 respectively. These additional inputs change the task.

Among fresh opposing claims, scanning vectors alone found two in ten, nine in 100. The larger combined pool contained a target for 21 cases, two contributed exclusively by independent vector search. Neither of those two survived final selection. The title model by itself found ten in ten results across the 103 claims. The earlier development case 183 illustrates a success. The vector scan ranked its target second, TinyBERT eighth, and the final countercheck eighth. Individual gains do not demonstrate a consistent advantage.

The separate passage screen flagged 221 of 1,907 fresh pairs. Of these, 71 matched a refutation and 150 did not. It missed 317 of 388 human refutations. This limits the tool to suggesting wording to inspect.

## Independent readers

In [Review](https://librarian.opal-bear-1824.chatgpt.site/review), specify an outcome and a falsifier. Add independently chosen papers. Download the blind pool and have a second reader load it in another session. The pool excludes ranks, source routes and judgments. It includes the claim, criterion, titles and URLs. After both reviews, import the second review into the first to measure raw agreement on jointly assessable papers. The two readers should work independently and refer disagreements to an adjudicator. The app cannot verify reader identity or expertise. Existing expert annotations measure evidence direction. No new human panel has estimated study quality.

## Reproduce

Follow the [earlier download instructions](RESEARCH.md#reproduce) for SciFact, SciFact-Open, HealthVer and TREC-COVID, including the TREC index. Extract data/corpus.jsonl from sci.tar.gz alongside the two original split files. Use a private cache outside the published project, with health.json and unseen.json from the original linking and holdout scripts. Use Node 22 and Python 3.12 with numpy 2.5.5, scipy 1.18.1, scikit-learn 1.10.0 and pyahocorasick 2.3.1. Model files and the live scientific projection are committed. Numerical factorization and ONNX execution may vary slightly across platforms.

```sh
set -eo pipefail
repo="$PWD"
node --test tests.cjs
cd ../research-cache
tar xzf sci.tar.gz data/corpus.jsonl
python3 "$repo/benchmark/health-links.py" . trec.jsonl
node "$repo/benchmark/inputs.cjs"
node "$repo/benchmark/trace-health.cjs" tcindex audit.json
python3 "$repo/engine/topics.py" tcindex tc
node "$repo/benchmark/contrast.cjs" score fresh-pairs.json passage.json
node "$repo/benchmark/discover.cjs" fresh.json tcindex tc fresh.jsonl
node "$repo/benchmark/discover.cjs" audit.json tcindex tc repeat.jsonl
node "$repo/benchmark/discover.cjs" prior.json live live prior.jsonl
node "$repo/benchmark/discover.cjs" dev.json live live dev2.jsonl
node "$repo/benchmark/guard.cjs" .
node "$repo/benchmark/measure.cjs" .
```

To refit in a separate checkout, use engine/topics.py with engine/research and a separate output directory. Running benchmark/contrast.cjs with arguments fit, fit.json and data replaces engine/screen.json. Hash checks reject changes to the frozen inputs. Avoid overwriting benchmark results while experimenting. Once used for tuning, these claims cannot serve as new tests again.
