# core.user-service

Official local user and group service provider. It maps the provided
capabilities to the `system.account.read` / `system.account.write` core
primitives:

- `system.user.read` (`list`) -> `system.account.read` / `users`
- `system.user.write` (`apply`) -> `system.account.write` / `user_apply`
- `system.group.read` (`list`) -> `system.account.read` / `groups`
- `system.group.write` (`apply`) -> `system.account.write` / `group_apply`

Capability declaration: `system.account.read` and `system.account.write` only.
There is no navigation UI; the plugin is active by default and can be disabled
only when no active consumer requires its provided capabilities. Account
changes are high-risk and require core approval, confirmation and audit.

`module.nvm` is generated from `source/main.nxs`; do not edit it by hand:

```bash
# from the plugin monorepo root
./scripts/build-one.sh plugins/core/user-service
```
