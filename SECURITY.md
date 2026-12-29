# Security

Plugins are untrusted code from the host's point of view even when maintained
in this repository. A plugin may only request capabilities through the
NexPanel Host API; it never receives native pointers, sockets, shell access or
ambient filesystem access.

## Reporting

Report security issues privately to the repository maintainers. Do not open a
public issue with an exploit before a fix is released. Include the plugin ID,
version, core version, platform and reproduction steps.

## Release and signing rules

* Private signing keys never enter this repository, CI logs or plugin
  packages.
* Release workflows only accept protected tags built from reviewed `main`.
* Production releases must be signed; unsigned packages are test artifacts,
  not market releases.
* Changing a trust key requires a core/market trust update and an explicit
  maintainer decision.
* Capability increases require re-approval in the panel. Never assume an old
  approval applies to a new manifest.

## Plugin review checklist

* manifest ID, version, platforms and capability list are minimal and accurate;
* no native binaries, dynamic libraries, shell/PowerShell scripts, or remote
  downloaders;
* no secrets, tokens, private keys or host-specific paths committed;
* file paths and arguments are structured so the core capability broker can
  enforce roots and parameter validation;
* UI uses `/static/plugin-bridge.js` and never attempts to read cookies, CSRF
  tokens or the parent DOM;
* public key file in `keys/` is public material only.
