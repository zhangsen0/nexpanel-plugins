# Hello

`example.hello` 插件，由 NexPanel SDK 的 `hello` 模板创建。

## 结构

- `plugin.json` — 插件清单、入口、菜单和权限声明
- `source/main.nxs` — NexScript 源码，编译为 `module.nvm`
- `ui/` — 在隔离 iframe 中运行的插件页面

## 开发命令

```bash
nexpanel plugin test       # 编译并校验 manifest / NVM / 权限
nexpanel plugin dev        # 启动本地开发宿主（默认 Mock 数据）
nexpanel plugin build      # 生成 module.nvm 和 dist/example.hello-1.0.0.nxp
nexpanel plugin validate dist/example.hello-1.0.0.nxp
nexpanel plugin menu preview
nexpanel market prepare-publish --market=official
```

## 权限

本模板只声明 `system.info.read`。声明权限不等于获得授权，安装时仍需管理员批准。
