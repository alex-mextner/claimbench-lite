"""Checkpoint model and writing-tool runs. Only generated examples can enter the batch."""

import json, subprocess, os, time, pathlib, urllib.request

cases = json.loads(subprocess.check_output(["node", "tools/corpus.cjs"]))
policy = json.loads(pathlib.Path("policy.json").read_text())
kind = os.environ["CHECK"]
path = pathlib.Path(kind + "-batch.jsonl")
seen = (
    {json.loads(row)["i"] for row in path.read_text().splitlines()}
    if path.exists()
    else set()
)
for i, state in enumerate(cases):
    if i in seen:
        continue
    start = time.monotonic()
    if kind == "kev":
        payload = json.dumps(
            {
                "model": "kev-4b",
                "state": json.dumps(state),
                "questions": {
                    "audit": {
                        "type": "choice",
                        "instructions": policy["audit"],
                        "criteria": {"yes": "Correct", "no": "Incorrect"},
                    }
                },
            }
        ).encode()
        req = urllib.request.Request(
            "http://127.0.0.1:18100/v1/systemone",
            payload,
            {
                "Authorization": "Bearer " + os.environ["KEV_TOKEN"].strip(),
                "Content-Type": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=10) as r:
            body = r.read()
            answer = json.loads(body)["answers"]["audit"]["choice"]
            assert answer in ("yes", "no")
    else:
        payload = state["source"].encode()
        body = subprocess.run(
            [os.environ["TEXT_LINT"], "check", "-G", "off", "--format", "json"],
            input=payload,
            capture_output=True,
            timeout=12,
        ).stdout
        answer = len(json.loads(body)["findings"])
    with path.open("a") as f:
        print(
            json.dumps(
                dict(
                    i=i,
                    answer=answer,
                    ms=round((time.monotonic() - start) * 1000),
                    sent=len(payload),
                    received=len(body),
                )
            ),
            file=f,
        )
