# Claimbench Lite

[Try the synthetic playground](https://claimbench-lite.vercel.app). Open index.html locally or run node test.js. No dependencies. Never paste patient data. No telemetry or persistent learning.

One claim per input. Split on newline, pipe, tab or semicolon. Claim fields precede procedure blocks. Use colon or equals. Check totals are ignored. Missing line status is accepted. Unknown pending reasons require review. A denied claim still requires review even if one line is exempt. Only explicit claim-level authorization denials route to REFERRAL/AUTH. Add functions to rules and test positive and negative fixtures. Labels are normalized and ranked by character trigram Dice similarity with a rejection threshold and margin. Inspect matches before trusting results. Aliases expire on reload. Limited Unicode cleanup only. Not a general portal parser. Incorrect mappings and missed rows remain possible.

## Runtime

For n characters, m fields, D label variants and bounded label length L, expected time O(n + m D L) and space O(n + D L) with hash sets. Fixed dictionary and L <= 64 give linear expected time. Input capped at 32000 UTF-16 units. Test reports 95th percentile of 100 batches on generated variations of one template, not real-world accuracy.

Optional model design (not shipped): batch contextual label windows, classify input validity and audit output against source. For k uncertain windows and fixed batch B, budget Tparse + (2 + ceil(k/B)) C + overhead <= 10000 ms. C must be measured for bounded inputs on the target RTX 3090. Limit calls by remaining budget and send unresolved cases to review. Never auto-promote an inferred alias without regression tests.

