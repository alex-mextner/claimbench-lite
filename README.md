# Claimbench Lite

[Try the synthetic playground](https://claimbench-lite.vercel.app). Open index.html locally or run node test.js. No runtime dependencies in the browser. Never paste patient data. See REPORT.md for optional model calls and benchmark limitations.

One claim per input. Split on newline, pipe, tab or semicolon. Claim fields precede procedure blocks. Use colon or equals. Check totals are ignored. Missing line status is accepted. Unknown pending reasons require review. A denied claim still requires review even if one line is exempt. Only explicit claim-level authorization denials route to REFERRAL/AUTH. Add functions to rules and test positive and negative fixtures. Labels are normalized and ranked by character trigram Dice similarity with a rejection threshold and margin. Inspect matches before trusting results.  Limited Unicode cleanup only. Not a general portal parser. Incorrect mappings and missed rows remain possible.

## Runtime

For n characters, m fields, D label variants and bounded label length L, expected time O(n + m D L + u D L²) for u inferred fields and a fixed number of field classes. Recording pair results uses O(n + m D + u D + D L) space with hash sets. Fixed dictionary and L <= 64 give linear expected time. Input capped at 32000 UTF-16 units. Test reports 95th percentile of 100 batches on generated variations of one template, not real-world accuracy.

Model budget design: batch contextual label windows, classify input validity and audit output against source. For k uncertain windows and fixed batch B, budget Tparse + (2 + ceil(k/B)) C + overhead <= 10000 ms. C must be measured for bounded inputs on the target RTX 3090. Limit calls by remaining budget and send unresolved cases to review. Never auto-promote an inferred alias without regression tests.


## Contribution checks

Run npm ci, npm run lint, npm test, npx playwright install chromium and npm run ux-lint. The UX checks in tests/ux-lint.js are project-specific Playwright checks, separate from the public UX Lint package. The committed Rig CI catalog includes text-lint. Apply only the CI layer with rig apply commit --only ci. The ship installer runs on developer workstations. Some gates need provider access or PR metadata. Run uv run --with pytest pytest tests for the snapshot check.

## Trace a decision

Open [claim 1353](https://claimbench-lite.vercel.app/#1353) to see a payment whose first service line lacks an amount. Select a procedure or a number to trace its contribution. The remaining balance is diagnostic evidence, never a replacement for the missing value. The stage inspector reports local timings, serialized sample sizes and historical model observations separately. It makes no background requests to model vendors.

CI installs the [public UX Lint package](https://github.com/alex-mextner/ux-lint) from a pinned commit. To reproduce, use Python 3.12 or newer in a fresh virtual environment. The screen check only serves files copied to a temporary build directory.

```sh
python -m pip install 'ux-lint-local[visual] @ git+https://github.com/alex-mextner/ux-lint.git@3318c98474b68a9ee690f867760e22dc5dda69c7'
python -m playwright install chromium
npm run ux-lint:full
```

[Учебники и четыре проверяемых опыта по NLU](READING.md)

Run `node tests/all-traces.js` to open all 18 inspectors on every example. Use DEMO_URL to check a deployed build. The sweep compares adjacent representations and stored observations. It does not establish accuracy on real claims.
