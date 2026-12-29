"""Run local model and prose checks on the fixed synthetic corpus only."""

import concurrent.futures
import json
import os
import pathlib
import subprocess
import time
import urllib.request


def choice(prompt, **labels):
    return dict(type="choice", instructions=prompt, criteria=labels)


def judge(case):
    name, text, label, result = case
    key = os.environ["KEV_TOKEN"].strip()
    questions = dict(
        valid=choice(
            "Is the source recognizable as one readable claim?",
            yes="Single readable billing claim",
            no="Unrelated, damaged or multiple records",
        ),
        field=choice(
            "Map the indicated source label in context.",
            paid="Amount insurer actually paid",
            patient="Patient responsibility",
            allowed="Approved amount",
            check="Bulk check value",
            unknown="Other or absent",
        ),
        audit=choice(
            "Does the proposed follow-up agree with the source? Mismatched paid totals, missing data and active denials require attention. Ignore J3590 line denials. Routine pending is in process.",
            yes="Correct route",
            no="Incorrect route",
        ),
    )
    payload = dict(
        model="kev-4b",
        state=json.dumps(dict(source=text, label=label, proposal=result)),
        questions=questions,
    )
    req = urllib.request.Request(
        "http://127.0.0.1:18100/v1/systemone",
        json.dumps(payload).encode(),
        {"Authorization": "Bearer " + key, "Content-Type": "application/json"},
    )
    start = time.monotonic()
    try:
        with urllib.request.urlopen(req, timeout=9) as res:
            a = json.load(res)["answers"]
        out = {k: a[k]["choice"] for k in questions}
        assert all(out[k] in questions[k]["criteria"] for k in questions)
        return name, dict(out, ms=round((time.monotonic() - start) * 1000))
    except Exception as exc:
        return name, dict(error=getattr(exc, "code", type(exc).__name__))


cases = json.loads(subprocess.check_output(["node", "cases.js"]))
path = pathlib.Path("kev.json")
results = json.loads(path.read_text()) if path.exists() else {}
# Retain completed model calls when resuming an interrupted benchmark.
todo = [c for c in cases if "audit" not in results.get(c[0], {})]
if todo and os.getenv("KEV_TOKEN"):
    first = judge(todo[0])
    print(first, flush=True)
    if "error" in first[1]:
        raise SystemExit(1)
    results.update([first])
    with concurrent.futures.ThreadPoolExecutor(1) as pool:
        results.update(pool.map(judge, todo[1:]))
if os.getenv("TEXT_LINT"):

    def lint(case):
        name, text, *_ = case
        p = subprocess.run(
            [os.environ["TEXT_LINT"], "check", "-G", "off", "--format", "json"],
            input=text,
            capture_output=True,
            text=True,
            timeout=10,
        )
        report = json.loads(p.stdout)
        results.setdefault(name, {})["lint"] = len(report["findings"])

    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        list(pool.map(lint, cases))
path.write_text(json.dumps(results, indent=2))
print(len(results))
