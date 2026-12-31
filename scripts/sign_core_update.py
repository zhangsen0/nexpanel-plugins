#!/usr/bin/env python3
"""Build and sign NexPanel core update metadata from downloaded release assets."""
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys


def main():
    version = os.environ["VERSION"]
    key = os.path.join(os.environ["RUNNER_TEMP"], "nexpanel-signing-key.pem")
    key_id = os.environ["NEXPANEL_KEY_ID"]
    minv = os.environ.get("MIN_SUPPORTED", "0.1.0")
    assets = os.path.join(os.environ["RUNNER_TEMP"], "assets")
    ms = os.path.join(os.environ["RUNNER_TEMP"], "marketsign")
    items = [
        ("linux", "amd64", "paneld-linux-amd64"),
        ("linux", "arm64", "paneld-linux-arm64"),
        ("windows", "amd64", "paneld-windows-amd64.exe"),
    ]
    arts = []
    for osname, arch, fn in items:
        p = os.path.join(assets, fn)
        data = open(p, "rb").read()
        sha = hashlib.sha256(data).hexdigest()
        size = len(data)
        tmp_sig = os.path.join(os.environ["RUNNER_TEMP"], "sig.tmp")
        sig = subprocess.check_output(
            [
                ms,
                "sign-update",
                "--version", version,
                "--channel", "stable",
                "--os", osname,
                "--arch", arch,
                "--size", str(size),
                "--sha", sha,
                "--key", key,
                "--out", tmp_sig,
            ],
            text=True,
        ).strip().splitlines()[-1]
        arts.append(
            {
                "os": osname,
                "arch": arch,
                "url": f"https://github.com/zhangsen0/nexpanel/releases/download/v{version}/{fn}",
                "size_bytes": size,
                "sha256": sha,
                "signature": sig,
                "key_id": key_id,
            }
        )
    doc = {
        "schema_version": 1,
        "channel": "stable",
        "version": version,
        "published_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "min_supported_version": minv,
        "artifacts": arts,
    }
    out = os.path.join(os.environ["GITHUB_WORKSPACE"], "out", "stable.json")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=2, ensure_ascii=False)
        f.write("\n")

    # Extract this release's changelog section from CHANGELOG.md and write it
    # as an auxiliary notes file (served next to stable.json, never part of the
    # strict signed metadata schema so old clients keep parsing it).
    changelog = os.path.join(os.environ["RUNNER_TEMP"], "core", "CHANGELOG.md")
    if not os.path.exists(changelog):
        raise SystemExit("CHANGELOG.md is required for every release")
    lines = open(changelog, encoding="utf-8").read().splitlines()
    start = None
    for i, line in enumerate(lines):
        if line.startswith("## ") and (f"[{version}]" in line or f" {version}" in line or f"v{version}" in line):
            start = i + 1
            break
    if start is None:
        raise SystemExit(f"CHANGELOG.md has no section for version {version}")
    end = next((j for j in range(start, len(lines)) if lines[j].startswith("## ")), len(lines))
    section = "\n".join(lines[start:end]).strip()
    if not section:
        raise SystemExit(f"CHANGELOG.md section for version {version} is empty")
    notes = section + "\n"
    with open(os.path.join(os.path.dirname(out), "stable.json.notes"), "w", encoding="utf-8") as f:
        f.write(notes)


if __name__ == "__main__":
    sys.exit(main())
