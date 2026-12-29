# core.backup-service

Official backup service provider. It maps the provided capabilities to the
`filesystem.*` core primitives:

- `backup.stream` (`open_read`, `read`, `close`, `open_write`, `write`) ->
  `filesystem.stream`
- `backup.archive` (`create`, `extract`) -> `filesystem.archive`
- `backup.copy` (`copy`) -> `filesystem.copy`
- `backup.hash` (`hash`) -> `filesystem.hash`
- `backup.transfer` (`create_download`, `create_upload`) ->
  `filesystem.transfer`

Capability declaration: `filesystem.stream`, `filesystem.archive`,
`filesystem.copy`, `filesystem.hash` and `filesystem.transfer` only. There is
no navigation UI; the plugin is active by default and can be disabled only
when no active consumer requires its provided capabilities. The core enforces
approval, path authorization, traversal protection, upload limits and audit
for every call.

`module.nvm` is generated from `source/main.nxs`; do not edit it by hand:

```bash
# from the plugin monorepo root
./scripts/build-one.sh plugins/core/backup-service
```
