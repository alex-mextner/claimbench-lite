"""Classify independently, withholding both the proposed and expected routes."""

import json
import os
import subprocess
import urllib.request
from pathlib import Path

choices = {
    "settled": "TO BE PAID: paid or finalized and no intervention",
    "review": "NEEDS ATTENTION: missing data or payment mismatch or required action",
    "auth": "REFERRAL/AUTH: claim denied for missing authorization",
    "wait": "IN PROCESS: routine pending",
}
question = {
    "type": "choice",
    "instructions": "Choose the workflow destination under the supplied policy. Trust amountsMatch. A paid claim with matching amounts and no issues uses settled.",
    "criteria": choices,
}
results = {}
for name, _, _, state in json.loads(subprocess.check_output(["node", "cases.js"])):
    del state["proposal"]
    body = {
        "model": "kev-4b",
        "state": json.dumps(state),
        "questions": {"route": question},
    }
    req = urllib.request.Request(
        "http://127.0.0.1:18100/v1/systemone",
        json.dumps(body).encode(),
        {
            "Authorization": "Bearer " + os.environ["KEV_TOKEN"],
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=9) as res:
        key = json.load(res)["answers"]["route"]["choice"]
        results[name] = choices[key].split(":")[0]
Path("independent.json").write_text(json.dumps(results, indent=2) + "\n")
