# Evaluation and release decisions

40 synthetic fixtures. Exact labels 29/40, character trigrams 32/40, assisted mapping 38/40 on routing only. The two remaining misses are Plan disbursement and Paid by payer. The assisted approach receives hand-selected label candidates and only applies paid predictions. This is exploratory, not a blind holdout. A correct route can hide wrong extraction. Kev audits are advisory and sometimes reject correct arithmetic. Text-lint counts prose warnings only. Unicode normalization and limited mojibake cleanup run in engine.js.

Run node test.js. To regenerate offline snapshots with a compatible local Kev service, provide KEV_TOKEN and TEXT_LINT (absolute executable path with dependencies), run python3 bench.py from the repository, then node snapshot-build.js >snapshot.js. Start with a clean results.json when changing fixtures. Only synthetic fixture data belongs in this repository.

POST /api/jev accepts a numeric fixture id only. Live Jev evaluates the original trigram proposal using Vercel OIDC. Edited source never leaves the tab. Cache and five requests per minute are per warm function instance, shared by visitors. No distributed quota. Demo ends March 29 UTC for live calls. For production use persistent atomic quotas, a project budget and authenticated access.

Before rollout, obtain de-identified originals, expected fields and routes, portal metadata and approval for any hosted inference. Split by portal and time. Score amount accuracy, line recall, missed interventions, unnecessary reviews and cold/warm p99 including concurrency. Agree on reversals, partial claims, multiple denials, rounding, note priority and timeouts. Add reviewed templates with holdout tests. No automatic promotion from production text.

## Explorer corpus

The 40 original fixtures are followed by 250 variations of each of 20 scenarios. The local trigram parser matched the expected route in 4,750 of 5,000 generated cases. The 250 unfamiliar payment labels deliberately test fallback to human review. These variations share templates and are not independent evidence about unseen portals. No model results are extrapolated to them. The method selector re-runs the selected example. Stored Kev answers are available only for original fixtures, never for edits. The public UI makes no model requests.
