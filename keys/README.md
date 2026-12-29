# Public keys

This directory contains public verification keys only.

* `nexpanel-2026.pub.pem` — Ed25519 public key for the 0.1.x release key id
  `nexpanel-2026`.

The private key is kept offline / in a protected CI secret and is never
committed here. Production deployments should rotate keys through a documented
trust update in the core and market repositories.
