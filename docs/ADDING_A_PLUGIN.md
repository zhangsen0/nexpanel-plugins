# 新增插件

## 1. 选择位置和 ID

先确认现有 Host API 足够，不在插件里写原生代码或直接执行 Shell/系统调用。

- 官方业务插件放在对应 category，例如 `plugins/web/nginx-manager`；
- 示例放在 `plugins/examples/`；
- 官方插件只能放在 `plugins/core/`，ID 必须 `core.*`，通过官方市场发布；
- ID 建议 `web.nginx-manager`、`database.mysql-manager`；
- 不得与已有插件 ID、路由或分组命名空间冲突。

## 2. 创建项目

从固定版本 CLI 模板创建，再移到仓库目录：

```bash
./scripts/get-nexpanel.sh
bin/nexpanel plugin init nginx-manager --template=service-manager --id=web.nginx-manager --dir /tmp
mkdir -p plugins/web
mv /tmp/nginx-manager plugins/web/nginx-manager
```

编写：

- `plugin.json`：版本、平台、最低核心版本、入口、权限、菜单、限制；
- `source/main.nxs`：只通过 `panel.*` Host API 访问能力；
- `ui/`：原生 HTML/CSS/JS，通过 `/static/plugin-bridge.js` 调用；
- `README.md`：用途、能力、平台限制、升级/卸载说明；
- `CHANGELOG.md`：独立版本变更。

## 3. 本地检查

```bash
./scripts/build-one.sh plugins/web/nginx-manager
export NEXPANEL_CLI=$PWD/bin/nexpanel
cd plugins/web/nginx-manager
../../..//bin/nexpanel plugin dev --os=linux-debian
```

`plugin dev` 默认使用 Mock 主机，不操作真实机器。真实系统测试只能在隔离
测试虚拟机执行，并需要显式风险确认。

## 4. PR 清单

- [ ] ID 唯一、命名空间正确；
- [ ] 权限最小化，未使用的高危能力已删除；
- [ ] 不包含原生二进制、脚本、私钥、`module.nvm` 或 `dist`；
- [ ] 菜单最多两级，图标白名单和路由合法；
- [ ] 失败路径、平台不支持路径、升级/回滚路径有说明或测试；
- [ ] `./scripts/check-all.sh` 通过；
- [ ] PR 描述包含能力变化和安全影响。
