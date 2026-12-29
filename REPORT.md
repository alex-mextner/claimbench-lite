# Evaluation and release decisions
## Full synthetic audit · 29 December 2026

Run `node tools/metrics.cjs` against the committed data. It checks the baseline against the current unassisted parser, validates coverage and recomputes these counts. Earlier experiments below use different instructions or mapping hints.

| Corpus | Route matched, Kev accepted | Matched, challenged | Mismatch, accepted | Mismatch, challenged |
|---|---:|---:|---:|---:|
| Handwritten 40 | 18 | 14 | 0 | 8 |
| Generated 5000 | 3595 | 1155 | 8 | 242 |

Kev received the unassisted proposal, policy, text, parsed cents and computed reconciliation. It judged route and date without seeing the expected answer. The reference scores route alone. Reviewing every challenge on generated data would catch 242/250 mismatches at a cost of reviewing 1397 cases, including 1155 matching routes. A challenge cannot establish an arithmetic error. All 250 mismatches share a template. Text-Lint flagged 4751 examples for writing checks. That count says nothing about whether payment is correct.

| Wall time in milliseconds | p50 | p95 | p99 | Max |
|---|---:|---:|---:|---:|
| Kev on local RTX 4060 | 519 | 993 | 1295 | 3214 |
| Text-Lint with imports reused | 1343 | 3700 | 4028 | 6438 |

Text-Lint ran in multiple worker processes for part of the corpus. Summing the two separate measurements per case gives a hypothetical serial p99 of 4831 ms and a maximum of 6952 ms. The local Node parser alone took 1.08 ms or less at p99 over three passes. These numbers exclude rendering, remote Jev, queue delays outside the measurements and optional generation. They do not guarantee ten seconds end to end or predict latency on a 3090.

For n characters, m labels, D aliases of length up to L and u inferred labels, scanning and trigram matching cost O(n + mDL) with expected constant-time set lookups. Distance verification adds O(uDL²) for the fixed set of field classes. Viterbi costs O(TK²) for T tokens and K tags. Add kC for k model calls only under a fixed hardware, context, batch and queue assumption. Measure C for each deployment.



40 synthetic fixtures. Exact labels 29/40, character trigrams 32/40, assisted mapping 38/40 on routing only. The two remaining misses are Plan disbursement and Paid by payer. The assisted approach receives hand-selected label candidates and only applies paid predictions. This is exploratory, not a blind holdout. A correct route can hide wrong extraction. Kev audits are advisory and sometimes reject correct arithmetic. Text-lint counts prose warnings only. Unicode normalization and limited mojibake cleanup run in engine.js.

Run node test.js. To regenerate offline snapshots with a compatible local Kev service, provide KEV_TOKEN and TEXT_LINT (absolute executable path with dependencies), run python3 bench.py from the repository, then node snapshot-build.js >snapshot.js. Start with a clean results.json when changing fixtures. Only synthetic fixture data belongs in this repository.

POST /api/jev accepts a numeric fixture id only. Live Jev evaluates the original trigram proposal using Vercel OIDC. Edited source never leaves the tab. The project accepts at most five calls per fixed UTC minute across visitors. Private Vercel Blob conditional writes reserve each slot, including cache hits. A missing store fails closed with 503. A per-instance guard also rejects bursts. Demo ends March 29 UTC for live calls. For production use persistent atomic quotas, a project budget and authenticated access.

Before rollout, obtain de-identified originals, expected fields and routes, portal metadata and approval for any hosted inference. Split by portal and time. Score amount accuracy, line recall, missed interventions, unnecessary reviews and cold/warm p99 including concurrency. Agree on reversals, partial claims, multiple denials, rounding, note priority and timeouts. Add reviewed templates with holdout tests. No automatic promotion from production text.

## Explorer corpus

All examples are synthetic. The 40 hand-written fixtures are followed by 250 variations of each of 20 scenarios. The local trigram parser matched the expected route in 4,750 of 5,000 generated cases. The 250 unfamiliar payment labels deliberately test fallback to human review. These variations share templates and are not independent evidence about unseen portals. Each example has a separate recorded Kev audit and writing check. Only the 40 hand-written fixtures have additional historical mapping and independent routing experiments. Edits discard all stored votes. The public UI makes no model requests.

## Context experiment

The original judge saw source, candidate label and proposed output with abbreviated instructions. The second run adds policy.json, parsed cents, line sum, and equality evidence from cases.js. The table scores Kev against the expected route for each fixture, excluding notes and dates. All 40 fixtures were available during development.

| Kev-4B vote | Short prompt | Full context |
|---|---:|---:|
| Accepted correct route | 16 | 17 |
| Rejected correct route | 16 | 15 |
| Rejected wrong route | 2 | 8 |
| Accepted wrong route | 6 | 0 |

The original Balanced case received no from both judges. The second request yielded yes from Jev and no from Kev. Do not infer model quality from a single case. A disagreement should escalate for contextual review before automation. The site does not send edits to an LLM. Hybrid mapping retains original field predictions to separate that experiment from route auditing. The 40 recorded votes are not a live verdict on other modes.

To reproduce the second pass, run bench.py with KEV_TOKEN and no existing audit-v2.json. Keep results.json for the original baseline. Regenerate snapshot.js with node snapshot-build.js and format it with Prettier. Compare against current rules as the parser evolves.

## Evidence for inferred labels

Character trigram Dice retrieves likely labels. For an inferred payment check the nearest edit-distance class, negative wording, currency syntax, one unresolved candidate, claim scope and agreement with the other level. A suggested synonym can supply semantic evidence when spelling differs. Agreement cannot prove two fields were not exchanged, especially with equal values. Review ambiguous cases and keep the original label.

## Independent decision before escalation

Run independent.py with the local KEV_TOKEN before regenerating snapshot.js. This pass removes the proposed output, never supplies the expected route and asks Kev to select one of four destinations. The input still contains normalized facts and computed equality, so this checks routing, not raw extraction.

Kev selected the expected route in 33 of 40 cases. The hybrid parser matched 38. They agreed on 31, all correct within this development set. Among nine disagreements, Kev caught two parser errors and would have changed seven correct answers. The demo flags disagreement for contextual review while preserving hard billing checks. No generative model receives the source.

## Reproducing a single decision

Choose [example 6](https://claimbench-lite.vercel.app/#6). The misspelled payment label produces 176 Dice comparisons across eight labels. One inferred label leads to 22 Levenshtein calls. The closest pair has distance 1. Its dynamic program evaluates 13 × 14 = 182 inner cells, out of 3172 across all 22 pairs. The spelling score uses Dice. Independent reconciliation checks 3692 + 2000 = 5692 cents. The routing label TO BE PAID means recheck in four weeks, even when the payer has already paid.

[Example 1353](https://claimbench-lite.vercel.app/#1353) has no paid amount for 99211. Known payments total $800.10 against $932.19 claimed. The remaining $132.09 is unexplained. Neither the amount for 99211 nor an arithmetic mismatch is established.

The spelling inspector reconstructs an optimal edit path only for display. That visualization uses O(ab) memory. The scoring function itself retains O(b) cells. The CRF also runs locally and its tag sequence is advisory. Opening a node does not trigger a paid call.

## Inspecting a run

The graph is compiled with Mermaid at build time. After npm ci, run node tools/diagram.cjs and npx prettier --write layout.js to update the paths. The runtime adapter replaces placeholder nodes with keyboard-accessible controls. It never parses untrusted input as a Mermaid definition. Dotted edges include offline and conditional checks, not proof of an online request.

Run python3 tools/train.py to fit the advisory linear-chain CRF on eight synthetic examples. Features describe letters, separators and digits. Browser Viterbi decoding marks field, separator and value tokens. This model does not assign billing concepts or change monetary decisions. Tests on unseen layouts are required before using it to modify fields.

Run CHECK=kev python3 tools/batch.py with a locally configured KEV_TOKEN for the fixed loopback service. For the writing audit, run python3 tools/lint_batch.py with the text_lint package installed. Once both logs exist, run node tools/pack.cjs then npx prettier --write runs.js. Packing fails on missing or out-of-order records. The graph distinguishes the separate recorded checks from today's local result. Times are wall-clock milliseconds on the development machine. Byte counts refer to the serialized body or CLI streams, not model tokens.

## Local escalation

Run node tools/cascade.cjs 5 for synthetic example 6 (zero-based ID). The local audit uses KEV_TOKEN only on the fixed loopback Kev endpoint. If Kev objects, only the fixture index is sent to the deployed Jev endpoint. Disagreement can trigger a local Ollama explanation when LOCAL_LLM_MODEL names an available model. Missing services, quota failures, invalid answers and timeouts all preserve the deterministic proposal and return a review reason. This CLI is separate from the browser. npm test exercises this sequence with mock responses.
