"""Fit a small linear-chain CRF by exact conditional likelihood on short sequences."""

import itertools, json, math
from collections import Counter
from pathlib import Path


def features(tokens, path):
    counts = Counter()
    for i, (word, y) in enumerate(zip(tokens, path)):
        shape = (
            "sep"
            if word in ":="
            else "digit"
            if any(c.isdigit() for c in word)
            else "word"
        )
        counts[shape + y] += 1
        counts[("start" if not i else path[i - 1]) + y] += 1
    return counts


weights = Counter()
samples = []
for label, value in [
    ("Claim number", "AB3"),
    ("Status", "Paid"),
    ("Paid amount", "$99"),
    ("Reason", "Claim pending"),
    ("Claim status", "Denied"),
    ("Code", "J3590"),
    ("Procedure", "99214"),
    ("Claim", "X"),
]:
    tokens = label.split() + [":"] + value.split()
    gold = "F" * len(label.split()) + "S" + "V" * len(value.split())
    samples.append(
        (
            features(tokens, gold),
            [features(tokens, p) for p in itertools.product("FSV", repeat=len(tokens))],
        )
    )
for epoch in range(70):
    for gold, paths in samples:
        scores = [sum(weights[k] * v for k, v in row.items()) for row in paths]
        masses = [math.exp(s - max(scores)) for s in scores]
        z = sum(masses)
        gradient = gold.copy()
        for row, mass in zip(paths, masses):
            for k, v in row.items():
                gradient[k] -= v * mass / z
        for k, v in gradient.items():
            weights[k] += 0.12 * (v - 0.01 * weights[k])
Path("weights.js").write_text(
    "window.crfWeights = " + json.dumps(dict(sorted(weights.items())), indent=2) + ";\n"
)
