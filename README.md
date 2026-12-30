# Claimbench Lite

[Try the synthetic playground](https://claimbench-lite.vercel.app). Open index.html locally or run node test.js. No runtime dependencies in the browser. Never paste patient data. See REPORT.md for optional model calls and benchmark limitations.

One claim per input. Split on newline, pipe, tab or semicolon. Claim fields precede procedure blocks. Use colon or equals. Check totals are ignored. Missing line status is accepted. Unknown pending reasons require review. A denied claim still requires review even if one line is exempt. Only explicit claim-level authorization denials route to REFERRAL/AUTH. Add functions to rules and test positive and negative fixtures. Labels are normalized and ranked by character trigram Dice similarity with a rejection threshold and margin. Inspect matches before trusting results.  Limited Unicode cleanup only. Not a general portal parser. Incorrect mappings and missed rows remain possible.

## Runtime

For n characters, m fields, D label variants and bounded label length L, expected time O(n + m D L) and space O(n + D L) with hash sets. Fixed dictionary and L <= 64 give linear expected time. Input capped at 32000 UTF-16 units. Test reports 95th percentile of 100 batches on generated variations of one template, not real-world accuracy.

Model budget design: batch contextual label windows, classify input validity and audit output against source. For k uncertain windows and fixed batch B, budget Tparse + (2 + ceil(k/B)) C + overhead <= 10000 ms. C must be measured for bounded inputs on the target RTX 3090. Limit calls by remaining budget and send unresolved cases to review. Never auto-promote an inferred alias without regression tests.


## Contribution checks

Run npm ci, npm run lint, npm test, npx playwright install chromium and npm run ux-lint. The UX checks in tests/ux-lint.js are project-specific Playwright checks, separate from the external UX Lint tracker. The committed Rig CI catalog includes text-lint. Apply only the CI layer with rig apply commit --only ci. The ship installer runs on developer workstations. Some gates need provider access or PR metadata. Run uv run --with pytest pytest tests for the snapshot check.

## Trace a decision

Open [claim 1353](https://claimbench-lite.vercel.app/#1353) to see a payment whose first service line lacks an amount. Select a procedure or a number to trace its contribution. The remaining balance is diagnostic evidence, never a replacement for the missing value. The stage inspector reports local timings, serialized sample sizes and historical model observations separately. It makes no background requests to model vendors.

The optional full UX gate requires an agent-tools checkout with both the source checker and browser checker. Set AGENT_TOOLS_ROOT to that checkout, provide a Playwright-compatible Chromium via UXLINT_CHROME, then run npm run ux-lint:full. The public Playwright regression suite works without this dependency.

[Учебники и четыре проверяемых опыта по NLU](READING.md)
