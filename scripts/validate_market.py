#!/usr/bin/env python3
"""Validate the static NexPanel market index, records, signatures and packages.

Uses only the Python standard library plus the OpenSSL CLI available on GitHub
runners. No package installation or market server is required.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRUST_KEY_ID = "nexpanel-2026"
TRUST_KEY_FILE = os.path.join(ROOT, "keys", TRUST_KEY_ID + ".pub.pem")
SEMVER = re.compile(
    r"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)"
    r"(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$"
)
PLUGIN_ID = re.compile(r"^[a-z0-9][a-z0-9.-]{1,127}$")
PLATFORMS = {"linux/amd64", "linux/arm64", "windows/amd64"}


def fail(message: str) -> None:
    print("ERROR: " + message, file=sys.stderr)
    raise SystemExit(1)


def load_json(path: str):
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def canonical(obj) -> bytes:
    return json.dumps(
        obj, sort_keys=True, ensure_ascii=False, separators=(",", ":")
    ).encode("utf-8")


def verify_signature(payload: bytes, signature_path: str, what: str) -> None:
    try:
        raw = open(signature_path, "rb").read()
        sig = base64.b64decode(raw.strip(), validate=True)
    except Exception as exc:
        fail(f"{what}: cannot read signature {signature_path}: {exc}")
    if len(sig) != 64:
        fail(f"{what}: signature must be 64 bytes")
    with tempfile.TemporaryDirectory() as tmp:
        msg = os.path.join(tmp, "msg")
        sig_file = os.path.join(tmp, "sig")
        with open(msg, "wb") as fh:
            fh.write(payload)
        with open(sig_file, "wb") as fh:
            fh.write(sig)
        result = subprocess.run(
            [
                "openssl", "pkeyutl", "-verify", "-pubin", "-inkey",
                TRUST_KEY_FILE, "-rawin", "-in", msg, "-sigfile", sig_file,
            ],
            capture_output=True,
        )
    if result.returncode != 0:
        fail(f"{what}: Ed25519 signature verification failed: {result.stderr.decode(errors='replace').strip()}")


def download(url: str, dest: str) -> None:
    if not url.startswith("https://"):
        fail(f"refusing non-HTTPS URL: {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "NexPanel-Market-CI/1"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            with open(dest, "wb") as fh:
                while True:
                    chunk = resp.read(65536)
                    if not chunk:
                        break
                    fh.write(chunk)
    except Exception as exc:
        fail(f"download failed {url}: {exc}")


def safe_extract_check(archive: str, expected_id: str, expected_version: str) -> None:
    with zipfile.ZipFile(archive) as zf:
        names = zf.namelist()
        if len(names) > 5000:
            fail("package has too many entries")
        for name in names:
            if name.startswith("/") or "\\" in name or ".." in name.split("/"):
                fail(f"unsafe package entry {name!r}")
        if "plugin.json" not in names:
            fail("package is missing plugin.json")
        manifest = json.loads(zf.read("plugin.json"))
        if manifest.get("id") != expected_id or manifest.get("version") != expected_version:
            fail("package manifest id/version does not match the market record")
        if "module.nvm" not in names:
            fail("package is missing module.nvm")
        for version in manifest.get("versions") if isinstance(manifest.get("versions"), list) else []:
            _ = version


def main() -> None:
    index_path = os.path.join(ROOT, "index.json")
    index = load_json(index_path)
    if index.get("schema_version") != 1:
        fail("index schema_version must be 1")
    if index.get("market_id") != "official":
        fail("index market_id must be official")
    if not isinstance(index.get("plugins"), list):
        fail("index plugins must be a list")
    verify_signature(
        canonical(index),
        os.path.join(ROOT, "signatures", "index.json.sig"),
        "index.json",
    )
    seen_ids = set()
    for item in index["plugins"]:
        pid = item.get("id", "")
        if not PLUGIN_ID.match(pid) or pid in seen_ids:
            fail(f"invalid or duplicate plugin id {pid!r}")
        seen_ids.add(pid)
        record_rel = item.get("record", "")
        if not record_rel.startswith("plugins/") or "/../" in record_rel:
            fail(f"unsafe record path {record_rel!r}")
        record_path = os.path.join(ROOT, record_rel)
        record = load_json(record_path)
        if record.get("id") != pid:
            fail(f"record id mismatch for {pid}")
        if record.get("schema_version") != 1:
            fail(f"record {pid} schema_version must be 1")
        versions = record.get("versions", [])
        if not versions:
            fail(f"record {pid} has no versions")
        for version in versions:
            ver = version.get("version", "")
            if not SEMVER.match(ver):
                fail(f"{pid}: invalid version {ver!r}")
            if version.get("channel") not in ("stable", "beta"):
                fail(f"{pid} {ver}: invalid channel")
            if version.get("min_core_version") and not SEMVER.match(version["min_core_version"]):
                fail(f"{pid} {ver}: invalid min_core_version")
            platforms = version.get("platforms", [])
            if not platforms or any(p not in PLATFORMS for p in platforms):
                fail(f"{pid} {ver}: invalid platforms")
            if version.get("manifest_path") != "plugin.json":
                fail(f"{pid} {ver}: manifest_path must be plugin.json")
            if not version.get("archive_url", "").startswith("https://"):
                fail(f"{pid} {ver}: archive_url must be HTTPS")
            if not version.get("signature_url", "").startswith("https://"):
                fail(f"{pid} {ver}: signature_url must be HTTPS")
            size = version.get("size_bytes", 0)
            if not isinstance(size, int) or size <= 0 or size > 512 * 1024 * 1024:
                fail(f"{pid} {ver}: invalid size")
            sha = version.get("sha256", "")
            if not re.fullmatch(r"[0-9a-f]{64}", sha):
                fail(f"{pid} {ver}: invalid sha256")
            if version.get("key_id") != TRUST_KEY_ID:
                fail(f"{pid} {ver}: untrusted key_id")
            sig_path = os.path.join(
                ROOT, "signatures", "plugins", pid, ver + ".json.sig"
            )
            verify_signature(canonical(record), sig_path, f"{pid} record {ver}")
            with tempfile.TemporaryDirectory() as tmp:
                artifact = os.path.join(tmp, "package.nxp")
                download(version["archive_url"], artifact)
                data = open(artifact, "rb").read()
                if len(data) != size:
                    fail(f"{pid} {ver}: artifact size mismatch")
                actual = hashlib.sha256(data).hexdigest()
                if actual != sha:
                    fail(f"{pid} {ver}: artifact sha256 mismatch")
                sig_dest = os.path.join(tmp, "package.sig")
                download(version["signature_url"], sig_dest)
                descriptor = canonical(
                    {"id": pid, "version": ver, "sha256": sha}
                )
                verify_signature(descriptor, sig_dest, f"{pid} package {ver}")
                safe_extract_check(artifact, pid, ver)
                zipfile.ZipFile(artifact).testzip()
        print(f"ok {pid}: {len(versions)} version(s)")
    print(f"ok market index: {len(index['plugins'])} plugin(s)")


if __name__ == "__main__":
    main()
