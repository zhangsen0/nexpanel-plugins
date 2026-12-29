# core.database-service

Built-in database service provider. It maps the provided capabilities to the
`database.client` core primitive:

- `database.read` (`engines`, `databases`, `tables`, `users`)
- `database.manage` (`execute`)

Capability declaration: `database.client` only. There is no navigation UI; the
plugin is active by default and can be disabled only when no active consumer
requires its provided capabilities. The core enforces user approval, provider
operation whitelists, bounded results and audit for every call.

`module.nvm` is generated from `source/main.nxs`; do not edit it by hand:

```bash
# from the plugin monorepo root
./scripts/build-one.sh plugins/core/database-service
```
