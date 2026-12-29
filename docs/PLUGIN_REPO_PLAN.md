# NexPanel 插件单仓库规划

## 1. 目标

用一个仓库维护所有 NexPanel 插件源码，解决以下问题：

- 插件源码分散在多个仓库时，发布流程、CI、签名和模板容易分叉；
- 内置插件与市场插件需要共用同一套 SDK、manifest 和 NVM ABI；
- 核心仓库只需要保留离线运行所需的**生成快照**，不再作为源码第二维护点；
- 市场仓库只做静态元数据与签名，不承载业务源码。

这不是把插件变成不可拆分的整体：每个插件仍有独立版本、独立发布标签、
独立权限清单和独立回滚点；单仓库只统一源码、CI、模板和维护入口。

## 2. 仓库职责边界

```text
zhangsen0/nexpanel-plugins    所有插件源码 + 开发工具 + 发布工作流（唯一事实来源）
zhangsen0/nexpanel            核心、SDK、内置插件离线快照（由同步脚本生成）
zhangsen0/nexpanel-market     静态索引、插件记录、签名、包镜像/发布引用（无服务、无数据库）
```

关键规则：

- `plugins/core/` 是内置插件源码的唯一维护位置；
- 核心仓库的 `builtin-plugins/` 只放运行所需的同步产物，允许被同步脚本整体覆盖；
- 市场仓库不提交插件 `source/`，只提交 `index.json`、`plugins/<id>.json`、
  `signatures/` 和必要的包镜像/发布引用；
- 仓库之间不建立运行时 RPC，不运行插件市场服务。

## 3. 目录规范

```text
plugins/
  core/           随核心离线嵌入的插件，ID 必须以 core. 开头
  examples/       示例插件，ID 使用 example.<slug>
  web/            后续官方网站相关插件，ID 建议 web.<slug>
  database/       数据库插件，ID 建议 database.<slug>
  system/         系统管理插件，ID 建议 system.<slug>
  security/       安全插件，ID 建议 security.<slug>
  storage/        存储/备份插件，ID 建议 storage.<slug>
  automation/     任务、调度、自动化插件，ID 建议 automation.<slug>
  software/       软件栈、包管理插件，ID 建议 software.<slug>
```

一个插件目录：

```text
plugins/<category>/<directory>/
├── plugin.json
├── README.md
├── source/
│   └── main.nxs
├── ui/
│   ├── index.html
│   ├── main.js
│   └── style.css
├── assets/             # 可选
└── CHANGELOG.md        # 建议：该插件独立变更记录
```

约定：

- 插件 ID 唯一，使用小写反向域名风格（如 `web.nginx-manager`）；
- `core.*` 只能位于 `plugins/core/`，其他目录禁止使用 `core.*`；
- `example.*` 只用于示例/模板验证，不代表官方长期支持；
- 目录名使用短横线；插件 ID 是发布和菜单的唯一键，不随目录重命名改变；
- 不提交 `module.nvm`、`dist/`、`.sig`、私钥或测试生成的临时文件；
- 菜单最多两级，分组使用核心官方分组或 `plugin.<plugin-id>` 自有分组；
- 每个插件只声明实际使用的最小能力，禁止用“以后可能需要”申请高危权限。

## 4. 版本与发布模型

每个插件独立 SemVer：

- 标签格式：`<plugin-id>-v<version>`，例如 `example.hello-v1.0.0`；
- 产物命名：`<plugin-id>-<version>.nxp`，包签名：`<plugin-id>-<version>.sig`；
- 不使用全仓库统一版本号，避免一个插件升级迫使其他插件重发；
- 内置插件可以随核心同步升级，但同步时仍保留独立版本；
- 破坏 ABI、增加权限、改变菜单路由或改变默认行为必须升级版本。

发布时由 `release.yml` 或受保护的本地发布环境完成：

1. 解析标签，定位插件目录，校验 manifest 中的 ID/版本与标签一致；
2. 使用固定版本的 `nexpanel` CLI 执行 test/build/validate；
3. 使用发布私钥对包摘要签名；
4. 在插件仓库创建 GitHub Release，上传 `.nxp`、`.sig`；
5. 生成市场记录草稿；
6. 将记录草稿提交到 `nexpanel-market`，由市场仓库 CI 验证后合并；
7. 市场刷新后用户才可见。发布产物不可回写源码或绕过市场签名。

私钥不进入本仓库。CI 只在受保护环境中通过 Secret 注入；本地可以用
`NEXPANEL_SIGNING_KEY_FILE` 指向离线私钥文件。

## 5. 市场发布与信任

市场记录只保存：

- 插件展示名、描述、作者、源码仓库 URL；
- 版本、通道、平台、最低核心版本、下载 URL、大小、SHA-256；
- 包签名 URL、签名 key id。

市场记录和索引签名使用核心仓库的 canonical JSON + Ed25519 规则。
插件仓库单独发布包时不能自动成为“受信任市场记录”；市场仓库必须对
记录签名，并经过 PR/CI 审核。

当前发布公钥：`keys/nexpanel-2026.pub.pem`（key id `nexpanel-2026`）。
私钥由发布环境离线/受保护保存。正式生产前由维护者执行密钥轮换和
公钥固定，不要在仓库历史中搜索私钥。

## 6. 内置插件同步到核心

`core.*` 插件需要随核心二进制离线可用，因此需要同步：

```bash
./scripts/sync-builtins.sh ../nexpanel
```

同步脚本会：

1. 对每个 `plugins/core/*` 执行 `plugin test --builtin` 和 release build；
2. 清空核心仓库对应 `builtin-plugins/<short-name>/` 下的旧快照；
3. 复制 `plugin.json`、`module.nvm`、`source/`、`ui/`、`assets/`、`README.md`；
4. 保留核心仓库的 `builtin-plugins/embed.go`；
5. 由核心仓库 CI 运行 Go 测试、NVM 校验和内置插件加载测试。

同步规则：

- 核心快照只允许由脚本生成，手工修改必须在插件仓库修改后重新同步；
- 同步失败时保留核心旧快照，不删除当前可运行版本；
- 快照 PR 必须记录插件版本、包哈希和同步提交；
- 核心仓库的 ABI/入口变化必须先经过 schema/ADR，再由插件仓库适配；
- 同步 PR 与市场发布 PR 分开审核，避免“源码、包、市场元数据”一次变更跨越
  过多信任边界。

`.github/workflows/sync-builtins.yml` 提供手动触发入口；需要
`NEXPANEL_CORE_SYNC_TOKEN` 才能向核心仓库推送同步分支。

## 7. 门禁

每个 PR 至少执行：

- ID 唯一性、命名空间边界检查；
- 所有插件的 NexScript 编译、NVM 校验、manifest 校验、入口/能力/UI 检查；
- NVM 沙箱执行测试；
- 插件 UI JavaScript 语法检查；
- 不允许原生二进制、动态库、脚本和未知文件类型；
- 标签发布时额外执行密码学签名和包可复现构建确认。

CI 工具链固定为 `.nexpanel-toolchain` 中的核心 CLI 版本与 SHA-256。
升级 CLI 必须单独提交，不在业务插件 PR 中顺带升级。

## 8. 分支、评审与责任

- `main` 受保护；所有插件变更通过 PR；
- 一个 PR 尽量只影响一个插件或一个明确的跨插件主题；
- `plugins/core/**`、`scripts/**` 需要维护者评审；
- 增加高风险能力的 PR 需要安全评审并在 PR 描述中说明确认、审计和回滚；
- 版本升级必须更新默认分支后，再由发布流程打标签；禁止直接从个人分支发布；
- 回滚优先通过市场记录回指上一版本或撤回版本，不删除历史签名包。

## 9. 迁移记录（0.1.0）

本次交付完成：

- 将原先分散的 `nexpanel-plugin-hello` 示例迁入 `plugins/examples/hello`；
- 将核心仓库 `examples/` 中的 nginx-manager、scheduled-backup 迁入本仓库；
- 将 5 个 `core.*` 内置插件源码迁入 `plugins/core/`，核心只保留同步快照；
- 建立全量 CI、发布脚本、内置同步脚本和市场记录草稿脚本；
- 旧示例仓库 `nexpanel-plugin-hello` 已删除；其源码、标签和发布包均已迁移/改指向本仓库，不再保留第二个维护入口。

## 10. 后续路线

1. 增加官方 `web.nginx-manager`、`database.mysql-manager` 等业务插件时，先提交
   Host API 能力需求，再在本仓库按 category 新建目录；
2. 每个正式插件必须具备真实 OS 集成测试、权限最小化检查、升级/回滚测试；
3. 多维护者加入后，按插件目录增加 CODEOWNERS 和发布审批；
4. 插件市场和核心 CI 继续只引用固定 SHA 的发布产物，避免不可变发布被漂移。
