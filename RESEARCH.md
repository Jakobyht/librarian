# Original retrieval and first validation

This page documents the earlier version through d6640f1. See [independent retrieval and the latest evaluation](DISCOVERY.md) for subsequent changes.

[Inspect all 300 claims](https://librarian.opal-bear-1824.chatgpt.site/evidence) · [Judge a ranking](https://librarian.opal-bear-1824.chatgpt.site/review)

## Collection

On 17 December 2026 we selected 100,000 distinct OpenAlex DOIs. The selection covers field IDs 11 through 36 with 3,846 or 3,847 articles each. We interleaved results from three publication ranges, 1900–2015, 2016–2021 and 2022–2026. Within each range we requested highly cited English articles with DOI, abstract and no OpenAlex retraction flag. We skipped duplicate normalized titles, very short titles and abstracts with fewer than 25 tokens. These constraints favor established, English-language publications. Citation count has no ranking weight. Retraction status can change.

The same collection includes all 5,183 SciFact records with their own CorpusIDs. The combined index has 105,183 records. Identifiers need not correspond to independent studies. Some papers may overlap the original 5,199-title library. A shared DOI merges in the combined app, but other duplicates can remain.

The separate [TREC-COVID](https://ir.nist.gov/covidSubmit/) benchmark uses its own 171,332-record corpus from [BEIR](https://github.com/beir-cellar/beir). We publish the scores, question text and IDs, leaving that corpus outside the site. [Data credits](engine/NOTICE.txt).

## Search

1. The builder tokenizes titles and abstracts, counts title occurrences three times and caps frequencies at 15. It omits single-document terms absent from the title. It stores variable-length document ID gaps, compressed metadata, word lists and four-bit per-coordinate representations of 128-dimensional Potion vectors. Abstracts inform ranking without bundling the full text.
2. The browser worker downloads approximately 28 MB on the first research search including the model. It decodes the index locally. It uses the original term matches to shortlist up to 1,000 papers, then compares vector directions using cosine similarity. No query goes to a model provider.
3. [evidence.js](engine/evidence.js) removes some directional words from a second version of the query when at least two topic terms remain. The original path adds 0.9 times normalized topic BM25, 0.1 times normalized literal BM25, 0.48 times cosine and 0.16 times topic coverage. The BM25 parameters are k1 = 1.2 and b = 0.45. Short topics have stricter coverage and similarity filters. The simple English analyzer can confuse ambiguous words, scopes of negation and technical terms.
4. A second path for three or more topic terms groups word forms, expands some missing words and recognizes joined forms of hyphenated identifiers in titles. Common qualifiers contribute less. It shortlists up to 420 papers by weighted word matches and adds coverage, vector similarity and title overlap. A variant can be wrong. The search details expose these assumptions. We combine the two lists by reciprocal rank, adding 1/(5+i) and 1.08/(5+j) for zero-based positions i and j within the first 100 qualifying results in each list. Absence contributes zero.
5. The countercheck mixes possible alternative directions, null statements, unsuccessful replications and disagreement with ordinary matches and papers outside the first ten. Both routes return up to 12 items. Only the first ten count. A cue may describe a different outcome or an earlier study. Direction always requires inspection.
6. The combined page translates research rank into a catalog score. The base is 62 for questions starting with what, who, where, why, how, is or are, and 79 otherwise. Subtract twice the research position. This preserves order within the research list. Other sources can change the combined ranking. **Research only** and **Find counterevidence** reproduce the evaluated routes. For a prespecified hypothesis with your own alternative wording, use **Test a claim**.

## Why both searches missed 18 cases

[Inspect the 18 cases](https://librarian.opal-bear-1824.chatgpt.site/evidence#misses) or read the [per-paper traces](benchmark/misses.json). We replayed the previous engine and verified both returned lists against the saved results. Every target was indexed. Nine claims lost every target before scoring because too few literal terms matched. The remaining nine had a target at position 11 through 87 before final selection.

The second path recovered **6 of 9** filter failures and **4 of 9** ranking failures across the two top tens. In case 1088, only two of six anchors matched when three were required. A joined identifier in the claim was hyphenated in the title. The revised ranking put the target fourth in Research and third in the countercheck. In case 1370, a paper originally ninth by lexical score fell to fifteenth after reranking and still missed both revised lists. The stage is measured directly. The wording notes are possible explanations, not controlled tests of each rule.

## A frozen test on fresh claims

[Protocol](benchmark/protocol.md) · [Baseline source](benchmark/original.cjs) · [Frozen revision](https://github.com/Jakobyht/librarian/commit/9af87b1)

We used [SciFact-Open](https://aclanthology.org/2022.findings-emnlp.347/) and removed every claim ID or normalized statement seen in earlier training or development. The remaining 278 IDs include 275 distinct normalized statements. We counted IDs, including 105 with opposing papers and 115 with supporting papers. Fifteen appear in both groups. The claims can share topics and evidence papers. The live collection already includes the original SciFact corpus. This is a test of new claims within a familiar benchmark family.

A hit requires at least one annotated opposing document ID among ten results. For 95% we needed 100 of 105 in the countercheck alone. Unmatched IDs count as misses. The columns give previous → revised hit counts. Either list allows up to 20 reads. The interval is an approximate 95% Wilson interval on the revised countercheck hit rate. It does not measure uncertainty in the change.

| Opposing evidence | Cases with a linked target | Research | Countercheck | Either list | Countercheck hit rate |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Live, 105,183 records](benchmark/heldout-live.json) | 97 / 105 | 84 → 82 | 83 → 84 | 84 → 85 | 80.0% (71.4–86.5%) |
| [Full SciFact-Open, 500,000](benchmark/heldout-open.json) | 105 / 105 | 82 → 82 | 81 → 81 | 83 → 88 | 77.1% (68.2–84.1%) |
| [HealthVer on TREC-COVID, 171,332](benchmark/heldout-health.json) | 84 / 109 | 15 → 15 | 18 → 16 | 20 → 20 | 14.7% (9.2–22.5%) |

The live countercheck gained one and lost zero. Eight cases had no matching ID and thirteen had a matching paper outside the first ten. Even a perfect ranking tops out at 97/105 by this definition. Among covered cases the score was 84/97 (86.6%). The full corpus countercheck gained five and lost five against the baseline. Comparing the two revised counterchecks across collections, the full corpus recovered six of the eight unlinked cases and two ranking misses while dropping eleven previous hits. The collections differ in composition, term weights and competitors.

[HealthVer](https://aclanthology.org/2021.findings-emnlp.297/) is exploratory. We grouped test rows by exact claim text and linked each non-neutral evidence passage to a unique TREC-COVID record only if its normalized text of at least 60 letters and digits was present verbatim. Missing links can reflect formatting or differences between datasets. The revised countercheck gained three and lost five. Even among linked cases it found only 16/84. The collections and labels differ, so avoid pooling these scores.

For supporting evidence, the countercheck moved from 81 to 82 of 115 on the live index, stayed at 88 of 115 on the full corpus, and fell from 26 to 24 of 144 on HealthVer. Overall the changes do not demonstrate a dependable advantage on new claims.

The files store each case's old and revised [research, countercheck] first-hit ranks. Zero means no top-ten hit. HealthVer uses sequential IDs in input group order. No evaluation labels are supplied to search. Pooling can miss relevant papers. These measures cannot establish which study was best or whether its results are true. Future tuning requires a new untouched test.

## Development checks and uncertainty

On the original [SciFact](https://aclanthology.org/2020.emnlp-main.609/) development set, the following figures include data used for tuning.

| Search | Opposing, 64 claims | Supporting, 124 claims |
| --- | ---: | ---: |
| Research | 45 → 52 | 114 → 114 |
| Countercheck | 46 → 53 | 114 → 112 |
| Either list | 46 → 56 | 114 → 114 |

Together the two lists retained every previously found opposing case. First-position research hits fell from 123 to 121 of 188. On 50 [TREC-COVID](https://ir.nist.gov/covidSubmit/) questions, nDCG@10 fell from 0.680 to 0.678. It compares graded relevance with the ideal order, discounting lower ranks by log2(rank + 1). Of 500 results, 285 were fully relevant, 78 partial, 109 irrelevant and 28 unjudged. Unjudged papers receive zero gain and are reported separately.

A logistic model fit to 321 separate training claims estimates first-position retrieval success. Normalized duplicates and claims sharing cited papers with development were excluded. On 188 labeled development queries Brier score was 0.199 and three-bin expected calibration error was 0.063. We also hid all labeled targets. High estimates (at least 75%) rose from 20 to 51 of 188 in that stress test. Other relevant papers could exist. The app leaves research fit unrated. Neither these experimental scores nor metadata completeness can tell you whether the study is right. The other 112 development claims lack evidence labels and are excluded from accuracy.

## How to measure study quality

Use [the review page](https://librarian.opal-bear-1824.chatgpt.site/review) with a precise hypothesis and a criterion that could overturn it. Include DOIs identified independently, such as via a systematic review, including known contrary findings. We pool the first five results from each route with these papers. The reader sees them shuffled without ranking information. Source identity can be visible.

Grade 0 for outside scope, 1 for indirect evidence or serious limitations, 2 for direct evidence with material uncertainty and 3 for direct evidence with adequate precision and low assessed risk of bias. Record direction separately. A well-designed negative study can earn the highest grade. The page computes quality nDCG@5 and the number of opposing papers graded at least 2 found by each search. Unassessable records withhold the quality score. Export before closing the page.

This is a user-defined rubric. No independent panel has yet rated this collection. For a valid external evaluation, lock the claim set and scoring rules first. Have two subject experts judge independently, measure agreement and have a third adjudicate disagreements. Group reports sharing a study or dataset. Report both retrieval directions, unanswerable cases, relevant misses, uncertainty intervals and failures by subject. Hold the final set back from tuning.

## Reproduce

Use Node 22 and Python 3.12. Run from the repository root. Download archives into a sibling directory outside the web root. The preparation script verifies the two archive hashes. The committed index suffices for SciFact.

```sh
node --test tests.cjs
mkdir -p ../research-cache
cd ../research-cache
curl -fL https://scifact.s3-us-west-2.amazonaws.com/release/latest/data.tar.gz -o sci.tar.gz
tar xzf sci.tar.gz data/claims_dev.jsonl data/claims_train.jsonl
cd -
node benchmark/science.cjs ../research-cache/data
```

For the independent graded collection, run from the project root.

```sh
curl -fL https://public.ukp.informatik.tu-darmstadt.de/thakur/BEIR/datasets/trec-covid.zip -o ../research-cache/tc.zip
(cd ../research-cache && python3 "$OLDPWD/engine/records.py" trec)
node --max-old-space-size=6400 engine/compile.cjs ../research-cache/trec.jsonl ../research-cache/tcindex
node benchmark/science.cjs ../research-cache --trec
```

To refresh OpenAlex, run the following separately. The live feed changes over time. Collection caches successful pages and stops on a rate limit. Retry later if incomplete. The final command deliberately replaces the saved calibration and evaluation files. Review any changes before publishing.

```sh
(cd ../research-cache && python3 "$OLDPWD/engine/collect.py" && python3 "$OLDPWD/engine/records.py" research)
node --max-old-space-size=4800 engine/compile.cjs ../research-cache/research.jsonl engine/research
node benchmark/science.cjs ../research-cache --write
```

## Replay the audit and held-out comparisons

Prepare the original SciFact and TREC-COVID downloads and indexes above. Leave the distributed research index intact. The scripts check archive or engine hashes and stop if inputs change. The larger indexes stay outside the published app. These commands use Bash and Python 3.12.

```sh
set -eo pipefail
node benchmark/diagnose.cjs
repo=$PWD
cd ../research-cache
cp data/claims_{train,dev}.jsonl .
curl -fL https://scifact.s3.us-west-2.amazonaws.com/scifact-open/latest/scifact_open.tar.gz -o open.tar.gz
python3 "$repo/benchmark/holdout.py"
node --expose-gc "$repo/benchmark/heldout.cjs" live .
python3 "$repo/benchmark/open-corpus.py" | node --max-old-space-size=6200 "$repo/engine/compile.cjs" /dev/stdin openindex
node --expose-gc --max-old-space-size=5800 "$repo/benchmark/heldout.cjs" open .
curl -fL https://codeload.github.com/sarrouti/healthver/zip/refs/heads/master -o hv.zip
python3 "$repo/benchmark/health.py"
node --expose-gc "$repo/benchmark/heldout.cjs" health .
cd "$repo"
```
