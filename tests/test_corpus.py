"""Check the saved comparison independently from the browser."""
import json
from pathlib import Path


def test_context_audits_cover_original_fixtures():
    original = json.loads(Path("results.json").read_text())
    second = json.loads(Path("audit-v2.json").read_text())
    assert len(original) == 40
    assert original.keys() == second.keys()
    assert all(x["audit"] in {"yes", "no"} for x in second.values())
