"""Reuse text-lint imports but reset input and output for every synthetic claim."""

from text_lint.cli import main
import os, io, sys, json, time, subprocess, contextlib

rows = json.loads(subprocess.check_output(["node", "tools/corpus.cjs"]))
start_index = int(os.environ.get("START_INDEX", "0"))
end_index = int(os.environ.get("END_INDEX", str(len(rows))))
assert 0 <= start_index < end_index <= len(rows)
out_path = "writing.jsonl" if start_index == 0 else f"writing-{start_index}.jsonl"
with open(out_path, "w") as f:
    for i in range(start_index, end_index):
        case = rows[i]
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
