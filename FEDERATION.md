# Searching across sources for counterevidence

[Search across sources](https://librarian.opal-bear-1824.chatgpt.site/federated) · [Interactive results](https://librarian.opal-bear-1824.chatgpt.site/evidence) · [Protocol](benchmark/federation/plan.md) · [All 74 cases](benchmark/federation/results.json)

## What ran

The public site can query OpenAlex, PubMed and Crossref directly. It also searches 105,183 local records. The browser reports each source's result count and distinguishes outages from empty lists. Search terms leave the browser when you select an external source and press Search. Use the [local passage tool](https://librarian.opal-bear-1824.chatgpt.site/passages) for private queries.

The [Brave](https://api-dashboard.search.brave.com/documentation/services/web-search) and [Perplexity](https://docs.perplexity.ai/docs/search/quickstart) adapters are available through a local Node companion. They were tested with fixed simulated responses. No verified free API credits were available for either provider during the live benchmark. Both are excluded from all measured results. There was no paid inference, web API charge or hidden web fallback.

## How we look for evidence against a claim

1. Keep the claim for matching and extract topic terms. A simple rule removes common language describing direction. The preview shows what will be sent. This can lose relevant qualifiers. A rule for reversing everyday language can be a poor fit for a complex claim.
2. Run a topic search against each academic service and the local passage index. Add a PubMed query for null findings or opposite-direction terms, and a comparable Crossref query. OpenAlex supplies one list. PubMed uses ESearch followed by ESummary to look up IDs and titles. Results can overlap. Crossref is restricted to journal articles, so it can miss preprints.
3. When enabled locally, Brave contributes separate topic and challenge lists. Perplexity Fast Search combines up to five angles in one request. The mixed response cannot reliably identify which query found each URL. Each web request asks for up to 20 results. Academic lists each ask for up to 50.
4. Merge records sharing DOI, PMID or PMCID. Use exact URLs for records with no usable ID. A single record carrying multiple IDs can join two groups. Different versions with unrelated IDs can survive. Concordance between catalogs indexing the same paper is not independent scientific replication.
5. Give each provider one vote per paper. Rank contributes 20 divided by 19 plus position, with a multiplier of 0.85 for a dedicated challenge route. The best vote counts in full and additional providers contribute 45% each. Add 0.8 times normalized term coverage and 0.65 times cosine similarity from the local 128-dimensional embedding. Subtract three for a reported retraction. Keep at most 50 papers.
6. Read the original. The displayed segment is selected by term overlap. “Contrary search only” filters the first 50 for hits from a dedicated contrary query. Such a hit does not establish a contradiction. Title-only results, short abstracts and web excerpts cannot establish study quality. The existing blind review page allows a separate human assessment.

## Results on unused claims

We froze retrieval in commit `7686bd1` before collecting results. No answers, study identifiers, reference titles, evidence labels or benchmark questions were passed to retrieval. We started from claim text alone. The target is a **claim-level hit** within the first 50 papers, using at least one exact reference DOI, PMID or PMCID. This does not measure retrieval of every opposing study. The word “recall” on this dashboard refers to this hit rate.

| Method | HealthVer / 34 | Reversed trials / 40 |
| --- | ---: | ---: |
| Public local collection alone | 1 | 1 |
| OpenAlex topic query | 1 | 18 |
| PubMed topic query | 1 | 15 |
| Crossref topic query | 0 | 5 |
| PubMed with contrary query | 2 | 15 |
| Crossref with contrary query | 0 | 5 |
| All four sources, topic queries only | 2 | 19 |
| With contrary queries, no embedding | 2 | 19 |
| With contrary queries and embedding | 2 | 19 |
| Combined in first ten | 0 | 16 |
| Anywhere in the combined lists | 3 | 25 |
| Required in first 50 for 95% | 33 | 38 |

The live academic run returned all 370 requested lists, including one empty OpenAlex list, plus 74 local lists. The extra challenge queries gained no top-50 hits and lost none after fusion. Embeddings exchanged one trial hit for another. Of the 34 HealthVer targets, 31 never appeared in any retrieved list and one fell below 50. For reversed trials the counts were 15 and six. Changing only the final ranking cannot recover the missing candidates.

**HealthVer.** We excluded previously fitted and evaluated normalized claims, including the preceding [passage test](PASSAGES.md). We then chose one claim per eligible topic, requiring a unique passage link to a TREC-COVID record with a standard identifier. Each of the 34 claims reuses evidence from an earlier split. Selection favors linkable papers and the intervention language can be far removed from the source. These are new claim texts on familiar topics. [Original HealthVer study](https://aclanthology.org/2021.findings-emnlp.297/).

**Evidence Inference.** We sampled 40 distinct papers from the official test split, requiring consistent directional labels among valid responses and short structured fields. We reversed the direction of the reported comparison to generate deliberately false test statements. These synthetic claims share terminology with the original trials. They are easier to match and are not medical guidance. [Original annotations and documentation](https://github.com/jayded/evidence-inference).

**Scoring audit.** A semicolon separating URLs in the TREC metadata had been included in 20 DOI strings. After retrieval we stripped this delimiter, cross-checked aliases using the [NCBI ID converter](https://pmc.ncbi.nlm.nih.gov/tools/id-converter-api/) and reran scoring. All ranks were identical. An additional exact normalized title check of external misses recovered no matches. Scores may still omit a valid source with a different identifier. Live rankings and database coverage can change.

**Exploratory follow-up.** We searched only the known TREC-COVID source collection for the same 34 claims, with the original passage method. Claim-only retrieval found 9 targets in 50 and 28 in 5,000. Replacing the claim with its original dataset question found 14 in 50 and 33 in 5,000. This changes the corpus, the retrieval algorithm and, for the latter run, the available information. The last number cannot support a 95% claim for the public engine. [Closed-collection ranks](benchmark/federation/closed.json).

## Local web access

Use Node 22 or newer and run `node federation-server.cjs` from the checkout. Open the printed loopback address. Without additional configuration both optional web sources stay disabled. The public site has no key field or automatic access to this companion.

Only enable a provider after confirming its account holds sufficient free credits, with paid billing and automatic top-ups disabled. Use a private, server-side environment or secret manager. Never enter a key in a browser search field, repository, chat or shell history.

| Setting | Meaning |
| --- | --- |
| `BRAVE_SEARCH_API_KEY` | Server-side Brave credential |
| `PERPLEXITY_API_KEY` | Server-side Perplexity credential |
| `BRAVE_FREE_REQUESTS` | Total verified free Brave requests allocated for this UTC month |
| `PERPLEXITY_FREE_REQUESTS` | Total verified free Perplexity requests allocated for this UTC month |
| `LIBRARIAN_FREE_ONLY` | Explicit confirmation for the current UTC month in YYYY-MM format |

The local counter cannot inspect the vendor's actual credit balance. It relies on accurate, exclusive allocations. Do not share that budget with other applications. A reservation consumes a slot before submission, even when a request fails. Slots persist under the user's home directory in `.librarian-quota`. No keys or search text are written there. Allocations expire when the UTC month changes. There is no paid retry. Confirm current [Brave pricing](https://brave.com/search/api/) and [Perplexity pricing](https://docs.perplexity.ai/docs/getting-started/pricing) before allocating any requests.

## Reproduce

Run `node --test tests.cjs` for the offline tests. To reproduce the live experiment, work outside the repository. Follow the [earlier instructions](PASSAGES.md#reproduce-the-experiment) to create the previous caches. The scripts use these relative paths from a new private working folder.

* `../evidence/tc.zip` contains the BEIR TREC-COVID release.
* `../fresh/` contains hv.zip, unseen.json, claims_train.jsonl and claims_dev.jsonl.
* `../semantic/` contains fit.json and fresh.json.
* `../passage/` contains blind.json and the tc passage index from the last experiment.

The three earlier input directories can point to the same research cache. Install pyahocorasick in a Python 3.12 environment. The input hashes and the frozen implementation are checked before scoring. The collector saves academic responses privately. Keep those responses for an exact replay. The public report contains ranks, counts and case IDs only.

```sh
set -eo pipefail
repo="$PWD"
b="$repo/benchmark/federation"
mkdir ../fed-private
cd ../fed-private
base=https://raw.githubusercontent.com/jayded/evidence-inference/a661e8c14f973398380c8865cf2f27a535aaaf6d/annotations
curl -fL "$base/annotations_merged.csv" -o annotations_merged.csv
curl -fL "$base/prompts_merged.csv" -o prompts_merged.csv
curl -fL "$base/splits/test_article_ids.txt" -o test.txt
python3 "$b/select.py"
python3 "$b/resolve.py"
python3 "$b/normalize.py"
node "$b/collect.cjs"
node "$b/run.cjs"
python3 "$b/score.py" runs-academic.jsonl replay.json
python3 "$b/diagnose.py"
node "$b/closed.cjs"
```

The runner refuses to overwrite a run file. Rerunning the collector skips existing academic responses. If a provider remains unavailable, use `--allow-outages` to preserve the entire denominator and mark missing lists. Later changes to NCBI identifier mappings can stop the hash check. Inspect those differences before comparing scores.

A separate web comparison uses `node "$b/run.cjs" --brave --perplexity`, then `python3 "$b/score.py" runs-Brave-Perplexity.jsonl web.json`. This requires 148 free Brave requests and 74 free Perplexity requests. Either flag can run independently. Results include individual providers, web-only fusion, each provider added to the academic pool, and full fusion with and without embeddings. Reusing these queries would be a paired follow-up, not a new held-out test.
