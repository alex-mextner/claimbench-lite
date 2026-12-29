"""Reuse text-lint imports but reset input and output for every synthetic claim."""

from text_lint.cli import main
import io, sys, json, time, subprocess, contextlib

rows = json.loads(subprocess.check_output(["node", "tools/corpus.cjs"]))
with open("writing.jsonl", "w") as f:
    for i, case in enumerate(rows):
        raw = case["source"]
        sys.stdin = io.StringIO(raw)
        buf = io.StringIO()
        start = time.monotonic()
        with contextlib.redirect_stdout(buf):
            main(["check", "-G", "off", "--format", "json"])
        body = buf.getvalue()
        findings = json.loads(body)["findings"]
        if any("unavailable" in row["message"] for row in findings):
            raise RuntimeError(
                "Install missing text-lint dependencies before measuring findings"
            )
        print(
            json.dumps(
                dict(
                    i=i,
                    answer=len(findings),
                    ms=round((time.monotonic() - start) * 1000),
                    sent=len(raw.encode()),
                    received=len(body.encode()),
                )
            ),
            file=f,
            flush=True,
        )
