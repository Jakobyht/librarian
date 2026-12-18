# Finding opposing evidence inside abstracts

[Search passages](https://librarian.opal-bear-1824.chatgpt.site/passages) · [Inspect cases](https://librarian.opal-bear-1824.chatgpt.site/evidence) · [Protocol](benchmark/passages/plan.md) · [All outcomes](benchmark/passages/results.json)

## What changes in search

1. **Find passages first.** A compressed inverted index maps each term to the short segments containing it. We look up the query terms directly, without calling a model per paper. For example, “sleep” and “recall” together in a sentence count more than scattered mentions in a long abstract. Rare terms, neighboring sentences, title matches and coverage contribute to the score. Long sentences split every 64 words. This is a lexical search with word normalization. It can miss synonyms and ignores some negation.
2. **Keep separate retrieval paths.** By default, Search passages returns up to 50 distinct papers. Enable **Include earlier research leads** to keep up to 15 early entries from the [previous engine](DISCOVERY.md), which also scans independently learned document vectors. Fill remaining slots from passage matches and fall back to unused earlier entries if needed. The earlier order is pool insertion order. Documents count only once.
3. **Supply context explicitly.** The original question can recover the topic a short claim leaves out. The control alternates the combined list with a separate question search and removes duplicate IDs. Optional population, intervention, comparison and outcome fields give the entered terms extra weight and indicate word matches. A mention alone cannot establish that a study used the requested design. We did not test the effect of filling these fields on the held-out claims.
4. **Read the evidence.** The live index covers 889,091 segments across 105,183 records. For 30,455 OpenAlex records flagged CC BY after filtering, the interface shows a normalized excerpt and adjacent text with a DOI. Other entries show index terms and locations. A last-segment fallback is flagged when an earlier lead lacks a ranked passage. Review the original source for context, methods and limitations.
5. **Compare full segments locally.** [MedCPT](https://huggingface.co/ncbi/MedCPT-Cross-Encoder) scores a claim and passage together for relevance. This is optional because it hurt top-ten results here. Search stays on device in the passage tool. The first model run downloads about 111 MB of hash-checked files from Hugging Face unless supplied locally. The browser uses a lightweight tokenizer and compares up to 12 available previews. The offline benchmark uses the original tokenizer and every nonempty selected segment in each combined pool. The results below describe the offline experiment.

## Why the old pool found 21 of 103

We replayed the old search and checked the first stage where a qualifying paper disappeared. [All 103 traces](benchmark/passages/audit.json) include the word and vector positions. A zero means no qualifying hit at that stage.

| Old result | Claims | Interpretation |
| --- | ---: | --- |
| No unique ID | 20 | The strict evaluation had no uniquely linked target. |
| Outside both word shortlists | 19 | Nine fell below the word-match minimum. |
| Removed after shortlisting | 18 | A word search saw the paper but it failed later filters. |
| Eligible but dropped | 25 | The target survived ranking and ran out of slots. |
| In the pool | 21 | A human-labeled opposing paper could be ranked further. |

Only five of the misses had a target at vector ranks 33 to 100. The previous cutoff was 32. Widening that cutoff alone could rescue at most five of the 82 misses. Of the 25 dropped at the last stage, passage search alone recovered 16 and the combination recovered 15. The combination kept 20 earlier hits, recovered two filtered cases and three outside the word shortlists. Passage search alone found 36 claims, the combination found 40, gaining 20 and losing one. These 103 cases informed design decisions.

## Fresh claims at the same budget

We froze retrieval in commit `f189ceb` before scoring. The test corpus has 171,332 TREC-COVID records and 1,141,758 abstract segments. It differs from the public collection. We excluded previously evaluated and fitted normalized claims, then selected 128 opposing and 64 support-only claims by hash from the unused [HealthVer](https://aclanthology.org/2021.findings-emnlp.297/) training rows. Some have evidence in both directions. All 128 opposing claims share at least one annotated passage with an earlier split. This tests unseen wording within familiar material.

The primary metric asks how many claims have at least one uniquely linked refuting paper anywhere in the candidate pool. It gives no extra credit for additional valid results. Each claim kept its previous pool size, 40 to 56 papers with median 48 for the opposing claims. Target linking uses complete annotated text of at least 60 normalized alphanumeric characters in title plus abstract. Twenty-nine claims matched only ambiguous IDs and one lacked a qualifying match. All 30 count as misses.

| Search | Opposing / 128 | Supporting / 136 |
| --- | ---: | ---: |
| Previous pool | 33 | 39 |
| Passage only | 35 | 41 |
| Combined, claim only | 43 | 48 |
| Original question only | 75 | 71 |
| Combined with original question | 77 | 76 |

The primary change was 25.8% to 33.6%, with 15 gains and five losses. Resampling 40 whole topics 5,000 times with seed 44 gives a descriptive 95% interval of 0 to +17.0 percentage points for the difference. The question can echo the original source-selection process. Its result uses additional information. Accepting any matching ID instead yields 48, 62 and 91 hits for the previous, combined and combined-with-question variants. These are sensitivity checks.

The strict ceiling was 98/128 (76.6%). The goal required 122. Even within those 98 linkable cases the combination found only 43. Widening the passage-only list from 50 to 5,000 papers raised hits from 36 to 86, at 100 times the inspection burden. For the next test, resolve duplicate records independently before ranking, hold out whole topics and count both correct documents and correct excerpts. Keep the candidate budget fixed.

## Did the reader see the key evidence?

The previous countercheck placed a target in the first ten for 19 claims. Combined insertion order reached 17. MedCPT scored 8,963 pairs across all 192 claims and reached 12 opposing hits in ten. Only four of those 12 passed the stricter text check. Across the entire combined pool 15 of 43 document hits passed. We require the selected segment to contain the annotated passage or lie fully inside it, with at least 60 normalized characters in both. Partial overlaps can fail. The experiment cannot distinguish every cause of misranking. A relevance model can prefer a related sentence that never tests the claim.

## Independent transfer checks

| Task | Closed corpus | First ten | First 50 |
| --- | --- | ---: | ---: |
| [Climate-FEVER](https://arxiv.org/abs/2012.00614), refuting evidence | 5,240 evidence sentences | 182 / 407 | 265 / 407 |
| [PubMedQA](https://aclanthology.org/D19-1259/), source retrieval | 1,000 contexts, titles and answers excluded | 984 / 1,000 | 992 / 1,000 |
| [QASPER](https://aclanthology.org/2021.naacl-main.365/), source retrieval | 19,710 body paragraphs | 345 / 1,294 | 527 / 1,294 |

These tests used passage search alone. Climate claims must have a human-labeled refuting sentence. PubMedQA has title-derived questions. QASPER includes only questions with exact paragraph references. Pool size and task difficulty differ. None of these tests establishes that the most reliable scientific study was identified or that a claim is false.

## Reproduce the experiment

Run `node --test tests.cjs` to validate the published assets and counts. For a full rerun, follow the download and index instructions in [RESEARCH.md](RESEARCH.md#reproduce) and [DISCOVERY.md](DISCOVERY.md#reproduce) through generation of `fresh.jsonl`. Use a private cache outside the public checkout. Keep the prior inputs together in `../research-cache`, including `hv.zip`, `claims_train.jsonl`, `claims_dev.jsonl`, `unseen.json`, `fit.json`, `fresh.json`, `fresh.jsonl`, `trec.jsonl`, `tcindex/` and `tc/`. The prior SciFact inputs, earlier test sets and fitted rows serve as an exclusion list.

With Python 3.12 and Node, run the following from the repository root in an isolated environment. The model and dataset hashes are checked by the scripts. Use a fresh passage directory for new runs. Download links may change. The archived results allow inspection without any downloads.

```sh
set -eo pipefail
repo="$PWD"
cache="$repo/../research-cache"
bench="$repo/benchmark/passages"
mkdir "$cache/passage"
cd "$cache/passage"
python3 -m pip install numpy onnxruntime==1.23.2 tokenizers==0.21.4 duckdb==2.0.1 pyahocorasick==2.3.1
curl -fL 'https://huggingface.co/datasets/tdiggelm/climate_fever/resolve/ae61ccb9320a78109a246414139ff3a2bd677b8b/data/test-00000-of-00001.parquet' -o climate.parquet
curl -fL 'https://huggingface.co/datasets/qiaojin/PubMedQA/resolve/9001f2853fb87cab8d220904e0de81ac6973b318/pqa_labeled/train-00000-of-00001.parquet' -o pubmed.parquet
curl -fL 'https://qasper-dataset.s3.us-west-2.amazonaws.com/qasper-test-and-evaluator-v0.3.tgz' -o qasper.tgz
model=https://huggingface.co/SigmaHealth/MedCPT-Cross-Encoder-onnx/resolve/5a709d7ae171ec590f48649bd305945a742dd8cd
curl -fL "$model/onnx/model_quantized.onnx" -o model_quantized.onnx
curl -fL "$model/tokenizer.json" -o tokenizer.json
python3 "$bench/holdout.py" .. .. ../trec.jsonl
node "$repo/benchmark/discover.cjs" blind.json ../tcindex ../tc baseline.jsonl
node "$bench/audit.cjs" .. ../tcindex
node --max-old-space-size=4400 "$repo/engine/segments-build.cjs" ../trec.jsonl tc
python3 "$bench/external.py"
for s in climate pubmed qasper
do
  node "$repo/engine/segments-build.cjs" "$s.jsonl" "$s"
  node "$bench/run.cjs" "$s"
done
node -e "const rows=require('../fresh.json');require('fs').writeFileSync('development.json',JSON.stringify(rows.map(({id,question,claim})=>({id,question,claim}))))"
node "$bench/run.cjs" development ../trec.jsonl ../fresh.jsonl
node "$bench/run.cjs" blind ../trec.jsonl baseline.jsonl
python3 "$bench/med.py" blind
python3 "$bench/report.py" ../hv.zip ..
```

The report verifies the frozen source hashes, alignment, distinct budgets and the published JSON. In the case files a positive rank is one-based. Zero means no hit at the recorded depth. The external files store ranks through 100. Raw evaluation claims, model inputs and full benchmark corpora remain outside the public bundle.

For a separate rebuild of the live collection, use the same ordered records and OpenAlex raw metadata as the research index. In a private build directory run `node --max-old-space-size=4400 engine/segments-build.cjs ../research-cache/research.jsonl engine/windows ../research-cache/raw` and then `node engine/open-text.cjs`. The latter filters preview text. Check the licenses and screen the final assets before publication. A later OpenAlex snapshot may differ.
