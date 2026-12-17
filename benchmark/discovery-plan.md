# Frozen evaluation of independent semantic search

Use the previous HealthVer test split and SciFact development cases to diagnose and select a variant. The earlier published 278 SciFact-Open claims are regression data. No claim from these runs is fresh again.

The new benchmark uses HealthVer dev, previously unused for scoring. Exclude statements matching normalized training, previous HealthVer test or previous SciFact / SciFact-Open claims. Use the same exact claim text grouping and exact unique normalized passage link rule as before. Require at least 60 characters after normalization. Score retrieval against all 171,332 BEIR TREC-COVID records, including unjudged papers. The 159 remaining labeled claims contain 103 refuting and 115 supporting cases. A claim can belong to both groups. The corpus differs from the public index. Topics and evidence can overlap previous splits. The generalization test is for new claim wordings, not new fields or studies.

Primary endpoint is at least one linked refuting paper in the first ten countercheck results using only the claim. Count missing links as misses. Require 98 of 103 for 95%. Compare paired gains and losses with d6640f1. Report coverage, both directions, topic overlap, the vector route alone, the full candidate pool, and any contribution from documents outside all lexical candidate lists supplied to fusion. Report 95% Wilson intervals descriptively because some questions share papers. Keep a second sensitivity analysis for any document containing a complete qualifying passage, including duplicate matches. Do not mix the two scores.

For an optional extra input, interleave the countercheck with the regular search for the original HealthVer question. Keep only the first ten distinct records. Question wording can be closely tied to dataset construction. Do not infer this context from labels or silently add it to the primary benchmark.

Test passage comparison separately on all remaining annotated claim/passage pairs, including neutral pairs. Count a flag on a neutral or supporting passage as a false positive. This measures a contradiction screen with supplied text, not retrieval. Its training excludes exact normalized HealthVer claims and passages in evaluation. Never use the screen to remove candidates or make a factual assertion.

Freeze ranking, projection assets, model, preparation and inference code before scoring. Report measured results even when performance falls.
