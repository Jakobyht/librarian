# How to falsify a search result

[Inspect all 300 claims](https://librarian.opal-bear-1824.chatgpt.site/evidence) · [Judge a ranking](https://librarian.opal-bear-1824.chatgpt.site/review)

## Collection

On 17 December 2026 we selected 100,000 distinct OpenAlex DOIs. The selection covers field IDs 11 through 36 with 3,846 or 3,847 articles each. We interleaved results from three publication ranges, 1900–2015, 2016–2021 and 2022–2026. Within each range we requested highly cited English articles with DOI, abstract and no OpenAlex retraction flag. We skipped duplicate normalized titles, very short titles and abstracts with fewer than 25 tokens. These constraints favor established, English-language publications. Citation count has no ranking weight. Retraction status can change.

The same collection includes all 5,183 SciFact records with their own CorpusIDs. The combined index has 105,183 records. Identifiers need not correspond to independent studies. Some papers may overlap the original 5,199-title library. A shared DOI merges in the combined app, but other duplicates can remain.

The separate [TREC-COVID](https://ir.nist.gov/covidSubmit/) benchmark uses its own 171,332-record corpus from [BEIR](https://github.com/beir-cellar/beir). We publish the scores, question text and IDs, leaving that corpus outside the site. [Data credits](engine/NOTICE.txt).

## Search

1. The builder tokenizes titles and abstracts, counts title occurrences three times and caps frequencies at 15. It omits single-document terms absent from the title. It stores variable-length document ID gaps, compressed metadata, word lists and four-bit per-coordinate representations of 128-dimensional Potion vectors. Abstracts inform ranking without bundling the full text.
2. The browser worker downloads approximately 28 MB on the first research search including the model. It decodes the index locally. It uses term matches to shortlist up to 1,000 papers, then compares vector directions using cosine similarity. No query goes to a model provider.
3. [evidence.js](engine/evidence.js) removes some directional words from a second version of the query when at least two topic terms remain. The ranking adds 0.9 times normalized topic BM25, 0.1 times normalized literal BM25, 0.48 times cosine and 0.16 times topic coverage. The BM25 parameters are k1 = 1.2 and b = 0.45. Short topics have stricter coverage and similarity filters. The simple English analyzer can confuse ambiguous words, scopes of negation and technical terms.
4. We flag possible alternative directions, null statements, unsuccessful replications and disagreement. The challenge search alternates papers with these clues and neutral candidates. It can return the same results as research search when there are few clues. Each route returns up to 12 items. A clue can describe a different outcome or an earlier study. Direction always requires inspection.
5. The combined page translates research rank into a catalog score. The base is 62 for questions starting with what, who, where, why, how, is or are, and 79 otherwise. Subtract twice the research position. This preserves order within the research list. Other sources can change the combined ranking. **Research only** and **Find counterevidence** reproduce the evaluated routes. For a prespecified hypothesis with your own alternative wording, use **Test a claim**.

## What we measured

[Wadden et al.](https://aclanthology.org/2020.emnlp-main.609/) supplied independent claim and evidence annotations in SciFact. The training and development files are separate from retrieval. We use the public development set, not the hidden leaderboard test. A hit means at least one annotated paper in the first ten. The two-list metric allows up to 20 results and should be interpreted with that extra reading cost in mind.

| Ranking | Opposing targets, 64 claims | Supporting targets, 124 claims |
| --- | ---: | ---: |
| Literal BM25 within the common shortlist | 45 | 114 |
| Stricter filters and every third slot reserved for possible challenges | 41 | 103 |
| Language clues alone | 23 | 35 |
| Research only | 45 | 114 |
| Find counterevidence | 46 | 114 |
| Either top ten | 46 | 114 |

The main ranking recovered every annotated paper for 44 of 64 opposing and 109 of 124 supporting claims. We also grouped papers that were annotated as supporting one statement and contradicting another. In 16 of 18 such groups the paper was retrieved for every associated claim. These are small samples. We selected the deployed ranking after inspecting the alternatives on these data. A one-claim gain is exploratory. A new locked set of claims is needed to validate changes. There is no measured improvement in overall SciFact top-ten hits over the lexical baseline for Research only.

For the other 112 development claims the dataset supplies no evidence label. We do not treat these as known negatives. In a separate stress test we excluded all labeled targets for each of the 188 labeled questions before choosing the shortlist, keeping the original term weights. 187 still produced candidates and 20 received scores of at least 75%. Unlabeled articles can be relevant. This tests overconfidence under missing evidence.

For the graded comparison, [TREC-COVID](https://ir.nist.gov/covidSubmit/) supplied 66,336 judgments on 50 topics. We used the question text alone. nDCG@10 divides the discounted relevance of the top ten by that of the ideal ranking, using gains 0, 1 and 2 and a log2(rank + 1) discount. Unjudged papers earn zero gain. The primary ranking scored 0.680, compared with 0.638 for the literal ranking on the same shortlist and 0.657 for the stricter, reserved-slot variant. Of 500 returned papers, 289 were fully relevant, 75 partially relevant, 110 irrelevant and 26 unjudged. The observed irrelevant share of *judged* results was 110/474. It is not a population-wide false-positive rate.

## Confidence

We fit a regularized logistic model to top-result matches on 321 labeled SciFact training claims. We excluded normalized duplicate statements and any claim sharing a cited or evidence document ID with the development set. Inputs are first score, topic coverage, cosine, score margin and log topic length. On the 188 labeled evaluation queries the Brier score was 0.148 and three-bin expected calibration error was 0.040. The latter is the count-weighted absolute gap between the mean estimate and observed success in each bin. Lower is better on both measures.

| Predicted band | Mean estimate | Observed first-position matches |
| --- | ---: | ---: |
| Below 40% | 29.5% | 5 / 26 |
| 40% to below 75% | 56.5% | 40 / 78 |
| 75% or more | 91.8% | 78 / 84 |

These are conditional estimates for similar queries with a labeled target. Calibration can fail across disciplines, short questions and absent answers. The UI suppresses the numeric estimate on fewer than five meaningful terms, on secondary results and on the challenge route. The benchmark includes all labeled queries. The estimate does not measure source truthfulness, claim direction, strength of study design or confidence in an interpretation.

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
