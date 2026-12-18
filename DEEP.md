# How much counterevidence survives a ten-paper shortlist?

[Search locally](https://librarian.opal-bear-1824.chatgpt.site/deep) · [Explore every cut](https://librarian.opal-bear-1824.chatgpt.site/evidence) · [Frozen protocol](benchmark/deep/plan.md) · [Main results](benchmark/deep/results.json) · [Follow-up results](benchmark/deep/reader.json)

## The result

The goal was to find at least one labeled opposing paper in the final ten for 95% of claims. Only the synthetic trial test reached that threshold. Plain passage term matching had the same score on that test. Retrieval of a specified study is easier when the question shares its vocabulary.

| Candidates left | HealthVer, claim only | HealthVer, claim and question | Reversed trials, claim only |
| ---: | ---: | ---: | ---: |
| 5,000 | 69/80 | 79/80 | 60/60 |
| 500 | 58/80 | 71/80 | 60/60 |
| 100 | 46/80 | 65/80 | 59/60 |
| 30 | 33/80 | 57/80 | 59/60 |
| 10 | 13/80 | 37/80 | 58/60 |
| Required | 76/80 | 76/80 | 57/60 |

**Two measures answer different questions.** The table counts a claim as a hit when one or more acceptable opposing records remain. Forty HealthVer claims have more than one linked opposing record. Of 149 known claim–paper links, 129 made the first claim-only pool and 14 survived to ten. With the question, 144 reached 5,000 and 44 survived. Of the 31 claims with a linked supporting paper as well, five had both sides in ten with the claim alone and ten with the question. These metrics cannot establish truth, source quality or comprehensive coverage of the literature.

The largest absolute loss with question context came in the last cut, from 57 to 37. Even perfect reordering of the last 30 could reach only 57 of 80, so an effective fix must also improve earlier selection. The original question adds information and may reflect how benchmark authors chose documents.

## Controls and failures

* The first ten by claim terms alone hit 12/80. The independent semantic scan alone hit 8/80. Fusion gained one and lost none compared with term matching at ten. A descriptive interval for that difference, resampling whole topics 5,000 times, spans 0 to +4.0 percentage points. At 5,000 the fused pool actually lost one versus terms alone.
* Searching the original question alone by passage terms hit 35/80 in ten. Combining both inputs hit 37/80. Most of the gain comes from the added question. The claim-only and context-assisted tests should stay separate.
* On the [earlier 34 cases](FEDERATION.md), question terms alone went from 33/34 at 5,000 to 11/34 at ten. Fusion of both inputs went from 31 to 11. The earlier 97.1% did not carry over to the shortlist.
* A locally fitted four-way model distinguishes opposition, support, neutral evidence and reported null results. It uses term coverage, negation, directional language, uncertainty and significance cues. The separate challenge flag requires at least two overlapping terms and a direction or negation difference. A null cue suppresses that flag. On 692 supplied HealthVer pairs the flag identified only 7/371 labeled refutations and also flagged six supporting passages. Its small ranking bonus changed no top-ten hits. Never use this screen to reject papers. HealthVer does not separately label null findings, so the four-way task is only partially validated.
* The benchmark started from local public corpora. Neither Brave nor Perplexity had verified free requests configured. No paid web calls, external inference or model credits were used. The existing [web comparison runner](FEDERATION.md#local-web-access) can evaluate them separately against the previous 74 claims with verified allocations. Search availability and full-text access change over time.

## Separate second-reader experiment

After seeing the primary results, we [froze another comparison](benchmark/deep/follow-up.md) on 40 additional unused HealthVer claims, also absent from the fitted classifier's claim texts. This test preserves the five leading papers. A quantized [DistilRoBERTa natural-language inference model](https://huggingface.co/cross-encoder/nli-distilroberta-base) reads the selected passage as premise and the claim as hypothesis, falling back to the title for empty text. The other five slots balance contradiction, entailment and rank among the remaining 25. This experiment runs offline and does not change the default public order.

| Input | Pool of 5,000 | Pool of 30 | Original ten | With second reader | Gained | Lost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Claim | 34 | 15 | 7 | 8 | 2 | 1 |
| With question | 38 | 30 | 18 | 20 | 3 | 1 |

On 349 separately supplied labeled pairs, this model called 80 contradictory. Of those, 58 were labeled refutations, giving 72.5% precision and 29.6% recall against the 196 known refutations. A linguistic contradiction may refer to a different study group or outcome. The model was trained on general language inference. Small paired gains here are not proof of better scientific appraisal.

## Search architecture

1. **Find evidence independently.** An inverted index retrieves up to 5,000 papers by passage terms. A separate path scans all available titles and segments with the local [Potion encoder](https://huggingface.co/minishlab/potion-base-4M). Each unit embedding is centered around the collection mean estimated from every 103rd document. Keeping its 128 signs reduces storage to 16 bytes per vector. Matching counts equal bits. Each paper uses its best segment, with a four-bit penalty for title matches. This is a lossy approximation. Both paths can use a separate original question.
2. **Choose 5,000.** Merge by document key. Give each list a decreasing vote based on rank, using 180 divided by 179 plus rank. Weights are 1 for claim terms, 0.28 for claim meaning, 1.12 for question terms and 0.25 for question meaning. Keep the highest combined scores.
3. **Choose 500 then 100.** Repeat the vote with a sharper cutoff of 30. Reward title overlap. Keep the first eight term hits from each supplied input where present.
4. **Read 100 then select 30 and ten.** Where text is available, choose a segment by normalized overlap and retrieval positions. Compare its full uncompressed embedding with the claim, then add a small experimental challenge bonus. Protect the first three term matches for each input at 30 and the first two at ten. Each shortlist is a subset of the previous one. No evidence labels or question-to-paper associations enter retrieval.
5. **Leave the decision open.** Use the numbered cuts and “Only papers outside the ten” to recover a discarded lead. Open “Trace this paper” to see which retrieval paths found it. The public browser tool searches 105,183 records with text previews on 30,455, so it leaves other records at their index-based scores. The first download is about 56 MB and searches stay on device. The measured offline collections and available text differ.

## Sampling and scope

The initial [HealthVer](https://aclanthology.org/2021.findings-emnlp.297/) screen excluded earlier training and evaluation claim texts. Of 341 unused claims with refutations, 251 had an annotated passage of at least 60 normalized alphanumeric characters uniquely linked to a record among 171,332 TREC-COVID documents. Select 80 by hash and round-robin across 34 topics. Every selected claim reuses evidence from an earlier split. These are new wordings on familiar topics. Unique records can be different versions of the same study.

The trial test reverses a consistent annotated direction in each of 60 previously unused [Evidence Inference](https://github.com/jayded/evidence-inference) test papers. We search all 4,470 trials and the public index, with overlapping DOIs grouped into a single key. This gives 109,645 distinct keys. It is a closed collection with known target papers. No new human expert review was performed.

## Reproduce

Run `node --test tests.cjs` for the published counts, signature checks and an actual local ten-paper retrieval. For the offline experiment, start in the repo with Node 22 and a separate Python 3.12 environment. The previous [passage](PASSAGES.md#reproduce-the-experiment) and [federation](FEDERATION.md#reproduce) caches are required. The scripts use the following paths relative to a private cache adjacent to the repository.

- `../evidence/` holds ordered research.jsonl and trec.jsonl matching the indexes.
- `../fresh/` holds hv.zip, unseen.json and the original SciFact claim files.
- `../semantic/` holds fresh.json and fit.json.
- `../passage/` holds blind.json and the tc index.
- `../federate/` holds the previous queries.json, normalized.json, prompts_merged.csv, annotations_merged.csv, test.txt, context.json and diagnostic-gold.json.

Use the same input snapshots. Hash guards deliberately reject changed queries or models. The fitted coefficients and browser signatures are already checked in. The example uses a new private directory and never overwrites a previous ranking run.

```sh
set -eo pipefail
repo="$PWD"
d="$repo/benchmark/deep"
shasum -a 256 -c benchmark/deep/frozen.sha256
shasum -a 256 -c benchmark/deep/reader.sha256
mkdir ../deep-cache
cd ../deep-cache
python3 -m pip install pyahocorasick==2.3.1 numpy==2.5.5 scikit-learn==1.10.0 onnxruntime==1.23.2 tokenizers==0.21.4
curl -fL https://codeload.github.com/jayded/evidence-inference/tar.gz/a661e8c14f973398380c8865cf2f27a535aaaf6d -o evidence.tgz
python3 "$d/trials.py"
node "$repo/engine/segments-build.cjs" trials.jsonl trials
node "$repo/engine/signatures-build.cjs" ../evidence/trec.jsonl tc.bin trials.jsonl trials.bin
cp "$repo/engine/windows/signatures.bin" live.bin
python3 "$d/reserve.py"
node "$d/train.cjs"
python3 "$d/fit.py" refit.json
for mode in health trial prior
do
  node --max-old-space-size=4300 "$d/run.cjs" "$mode"
done
node "$d/screen.cjs"
python3 "$d/report.py"
python3 "$d/extra.py"
node "$d/read.cjs"
model=https://huggingface.co/cross-encoder/nli-distilroberta-base/resolve/b14d131f9d32668a5e6a982729b57ff6ed5dfcbd
curl -fL "$model/onnx/model_quint8_avx2.onnx" -o model_quint8_avx2.onnx
curl -fL "$model/tokenizer.json" -o tokenizer.json
python3 "$d/nli.py"
python3 "$d/reader-score.py"
```

The optional refit writes a new file for comparison. The run uses the frozen coefficients in engine/stance.json. Recreate browser signatures separately with `node "$repo/engine/signatures-build.cjs" ../evidence/research.jsonl rebuilt.bin`. The two report scripts compare against the checked-in JSON. Floating point inference and quantized operators can vary across hardware. Raw claims, responses, evidence text and downloaded reader weights stay outside the release.
