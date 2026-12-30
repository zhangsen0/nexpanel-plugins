# NexPanel Official Market (static)

This directory is part of the
[`zhangsen0/nexpanel-plugins`](https://github.com/zhangsen0/nexpanel-plugins)
monorepo and hosts the static official plugin market for
[NexPanel](https://github.com/zhangsen0/nexpanel). It contains no server,
database, or background service. The panel reads raw files from the root of
this repository, verifies Ed25519 signatures with the built-in public key, and
downloads plugin packages from the referenced GitHub Releases.

All plugin source code, release packages and static market metadata now live in
the same repository. Plugin records are in `plugins/<plugin-id>.json` at the
repository root; source plugin projects remain under `plugins/core/`,
`plugins/examples/`, and other category directories.

* `index.json` — small entry point listing plugin records.
* `plugins/<plugin-id>.json` — versions, compatibility, sizes, digests and
  download URLs (at the root of `plugins/`, alongside source project
  directories).
* `signatures/` — Ed25519 signatures over canonical JSON (`sign-doc`) and
  package descriptor signatures (`sign-package`).
* `keys/nexpanel-2026.pub.pem` — the public trust key. The private key is held
  offline and is never committed.
* `schemas/` — JSON Schemas for CI and editors.

Signing key id: `nexpanel-2026`.

## Verification

Run the same checks locally or in CI:

```bash
python3 scripts/validate_market.py
```

The validator checks schema shape, SemVer, HTTPS URLs, plugin IDs, SHA-256,
Ed25519 signatures, package size/digest, and package manifest consistency.

## Adding a plugin

1. Build and sign a plugin package in the plugin repository release pipeline.
2. Run `nexpanel market prepare-publish --market=official ...` in the plugin
   repository to produce a record.
3. Place the record in `plugins/<id>.json`, sign it to
   `signatures/plugins/<id>/<version>.json.sig`.
4. Add the plugin to `index.json` and re-sign `signatures/index.json.sig`.
5. Run `python3 scripts/validate_market.py` and open a pull request.

The panel's default official market source points to
`https://github.com/zhangsen0/nexpanel-plugins` (repository root
`index.json`). The former standalone market repository
`zhangsen0/nexpanel-market` has been retired.
