"""Run installed source and screen checkers against only the demo's public files."""

import shutil
import subprocess
import tempfile
from pathlib import Path


def main():
    root = Path(__file__).resolve().parents[1]
    subprocess.run(
        [
            "uxlint",
            "check",
            "--root",
            str(root),
            "--fail-on",
            "error",
            "index.html",
            "app.js",
            "diagram.js",
        ],
        cwd=root,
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
                "uxlint-screen",
                str(Path(public) / "index.html"),
                "--width",
                "390",
                "--width",
                "1440",
            ],
            cwd=root,
            check=True,
        )


if __name__ == "__main__":
    main()
