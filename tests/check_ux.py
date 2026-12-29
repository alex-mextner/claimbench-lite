"""Run installed source and screen checkers against only the demo's public files."""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def main():
    root = Path(__file__).resolve().parents[1]
    tools = Path(os.environ["AGENT_TOOLS_ROOT"]).resolve() / "lib"
    env = dict(os.environ, PYTHONPATH=str(tools))
    subprocess.run(
        [
            sys.executable,
            "-m",
            "agenttools_uxlint_source",
            "check",
            "--root",
            str(root),
            "index.html",
            "app.js",
            "diagram.js",
        ],
        cwd=root,
        env=env,
        check=True,
    )
    with tempfile.TemporaryDirectory() as public:
        for name in (
            "index.html",
            "app.js",
            "engine.js",
            "catalog.js",
            "cases.js",
            "snapshot.js",
            "layout.js",
            "diagram.js",
            "weights.js",
            "runs.js",
        ):
            shutil.copyfile(root / name, Path(public) / name)
        subprocess.run(
            [
                "uv",
                "run",
                "--script",
                str(tools / "agenttools_uxlint" / "__main__.py"),
                "check-pages",
                "--site",
                public,
                "--widths",
                "390,1440",
            ],
            cwd=root,
            check=True,
        )


if __name__ == "__main__":
    main()
