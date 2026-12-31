# core.container-service

Official container service provider. It maps the provided capabilities to the
`container.runtime` core primitive:

- `container.read` (`status`, `list`, `inspect`, `logs`, `images`, `volumes`,
  `networks`)
- `container.control` (`start`, `stop`, `restart`, `kill`, `remove`,
  `image_pull`, `image_remove`, `volume_create`, `volume_remove`,
  `network_create`, `network_remove`, `runtime_install`, `runtime_mirrors`)
- `container.create` (`create`, `run`)

Capability declaration: `container.runtime` only. There is no navigation UI;
the plugin is active by default and can be disabled only when no active
consumer requires its provided capabilities. The core enforces user approval,
provider operation whitelists and audit for every call.

`module.nvm` is generated from `source/main.nxs`; do not edit it by hand:

```bash
# from the plugin monorepo root
./scripts/build-one.sh plugins/core/container-service
```
