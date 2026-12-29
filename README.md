# NexPanel Plugins（单仓库）

所有 NexPanel 插件源码集中维护在本仓库，包括：

- 随核心离线嵌入的内置插件（`core.*`）；
- 示例插件（`example.*`）；
- 后续官方市场插件（`web.*`、`database.*`、`system.*` 等）。

核心仓库 [`nexpanel`](https://github.com/zhangsen0/nexpanel) 中的
`builtin-plugins/` 是**同步生成的离线运行时快照**，不是插件源码的第二维护点。
插件源码的唯一事实来源是本仓库 `plugins/core/`。

市场仓库 [`nexpanel-market`](https://github.com/zhangsen0/nexpanel-market) 只保存
静态索引、插件记录和签名，不保存插件源码。

## 插件清单

| 插件 ID | 路径 | 类型 | 当前状态 |
|---|---|---|---|
| `core.dashboard` | `plugins/core/dashboard` | 内置 | 随核心嵌入 |
| `core.file-manager` | `plugins/core/file-manager` | 内置 | 随核心嵌入 |
| `core.process-manager` | `plugins/core/process-manager` | 内置 | 随核心嵌入 |
| `core.task-center` | `plugins/core/task-center` | 内置 | 随核心嵌入 |
| `core.plugin-center` | `plugins/core/plugin-center` | 内置 | 随核心嵌入 |
| `core.container-service` | `plugins/core/container-service` | 内置服务提供者 | 随核心嵌入 |
| `core.database-service` | `plugins/core/database-service` | 内置服务提供者 | 随核心嵌入 |
| `core.user-service` | `plugins/core/user-service` | 内置服务提供者 | 随核心嵌入 |
| `core.backup-service` | `plugins/core/backup-service` | 内置服务提供者 | 随核心嵌入 |
| `example.hello` | `plugins/examples/hello` | 示例/市场 | 已发布 `1.0.0` |
| `example.nginx-manager` | `plugins/examples/nginx-manager` | 示例 | 仅示例 |
| `example.scheduled-backup` | `plugins/examples/scheduled-backup` | 示例 | 仅示例 |

## 仓库结构

```text
plugins/
  core/                   内置插件（core.*），同步到核心 builtin-plugins/
  examples/               示例插件（example.*）
  <category>/             官方业务插件，按架构分组（web/database/system/...）
scripts/
  get-nexpanel.sh         下载固定版本 Development CLI（仅开发/CI）
  build-one.sh            测试、构建、校验单个插件
  build-all.sh            全量测试并生成 dist/packages/
  check-all.sh            CI 质量门禁
  sync-builtins.sh        将 core.* 同步到核心仓库快照
  find-plugin.sh          按插件 ID 定位目录
docs/
  PLUGIN_REPO_PLAN.md     仓库规划（本仓库的维护规则）
  ADDING_A_PLUGIN.md      新增插件流程
  RELEASING.md            版本、签名、Release 和市场发布流程
  BUILTIN_SYNC.md         内置插件同步、验证和回滚
.github/workflows/
  ci.yml                  所有插件质量门禁
  release.yml             标签触发的单插件发布
  sync-builtins.yml       手动触发同步核心快照的 PR
keys/
  nexpanel-2026.pub.pem   发布公钥（私钥永不入库）
```

内置服务提供者（`container-service`、`database-service`、`user-service`、
`backup-service`）没有导航 UI。它们仅声明底层核心原语能力，并通过 `provides`
向其他插件提供 `container.*`、`database.*`、`system.user.*` /
`system.group.*`、`backup.*` 服务；详见核心仓库 `docs/service-providers.md`。

## 本地开发

构建期需要 Go 工具链构建的 `nexpanel` CLI；目标 VPS 不需要。

```bash
# 第一次：下载固定版本的 Linux amd64 CLI 到 ./bin/nexpanel
./scripts/get-nexpanel.sh

# 单插件
./scripts/build-one.sh plugins/examples/hello

# 全量
./scripts/check-all.sh

# 内置插件同步到核心仓库
./scripts/sync-builtins.sh ../nexpanel
```

也可以使用本地已构建的 CLI：

```bash
export NEXPANEL_CLI=/path/to/nexpanel
./scripts/build-one.sh plugins/examples/hello
```

## 开发约束

- 插件不提交 `module.nvm`、`dist/` 或签名文件；构建期生成。
- 不提交私钥。发布密钥只通过受保护的 CI Secret 或离线发布环境提供。
- 插件包不包含原生二进制、脚本、动态库或任意远端下载器。
- 每个插件独立 SemVer；本仓库不要求所有插件锁步升级。
- 发布标签格式：`<plugin-id>-v<semver>`，例如
  `example.hello-v1.0.0`。
- 安装启用后菜单由签名 manifest 自动贡献，首版最多两级。

## 相关文档

- [仓库规划](docs/PLUGIN_REPO_PLAN.md)
- [新增插件](docs/ADDING_A_PLUGIN.md)
- [发布与市场](docs/RELEASING.md)
- [内置插件同步](docs/BUILTIN_SYNC.md)
- [核心架构](https://github.com/zhangsen0/nexpanel/blob/main/docs/architecture.md)

## License

MIT。见 [LICENSE](LICENSE)。
