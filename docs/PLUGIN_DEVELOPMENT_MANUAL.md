# NexPanel 插件开发手册

> 适用对象：负责开发、维护和发布 NexPanel 插件的 Agent / 开发者。
>
> 工作仓库：`zhangsen0/nexpanel-plugins`（插件源码、官方市场静态元数据、发布工作流都在这个仓库）。
>
> 核心仓库：`zhangsen0/nexpanel`（只读参考 SDK、Host API、Schema、核心测试与发布工具；除非任务明确要求，不要修改核心）。
>
> 当前基准：NexPanel `0.1.0`，Host API v1，manifest `schema_version=1`。
>
> 本手册是插件开发的唯一主入口。附录 A 是完整的 NexScript 语言参考；附录 B 是完整的 Host API 操作参考。开发新插件前先读完第 0～3 节；写代码时按需查附录。

---

## 0. 一句话规则

1. **插件只能访问 Host API，不能执行 Shell、读取任意文件、打开 socket、加载原生库或启动子进程。**
2. **生产核心不嵌入插件实现。** 官方核心插件在面板安装/首次启动时从官方市场自动预装最新稳定版；每个核心插件只自动预装一次（按插件 ID 记录完成标记），已有版本不会被覆盖，管理员之后移除的插件不会在后续启动中被重新安装。之后通过插件市场升级、回滚、禁用、卸载，不会随核心更新被覆盖。
3. **官方市场已经和插件源码合并在本仓库。** 市场文件固定在仓库根目录：`index.json`、`categories.json`、`plugins/<id>.json`、`signatures/`、`schemas/`；不要使用或重新创建独立的 `nexpanel-market` 仓库。
4. **`core.*` 是官方核心插件命名空间。** 普通管理插件不要使用 `core.*`；新管理插件使用自己的反向域名式 ID（例如 `containers.manager`、`database.manager`、`security.user-manager`、`backup.manager`）。只有 `plugins/core/` 下的官方核心插件才使用 `core.*`，并由官方市场签名发布。
5. **契约不满足时停下来报告缺口。** 如果现有 capability 不足，不要用插件内伪造、Shell、原生代码或未声明的 Host API 绕过；应输出“核心能力缺口”说明（需要的 capability/operation/args/risk/platform/安全边界），交给核心维护者。
6. **所有插件代码、UI、清单、文档、测试和发布元数据都提交在 `nexpanel-plugins` 仓库。** 核心改动的单独评审和发布不在普通插件任务范围内。

---

## 1. 仓库、目录和当前现状

### 1.1 仓库职责

```text
zhangsen0/nexpanel-plugins
├── plugins/
│   ├── core/                 官方核心插件源码（core.*，9 个）
│   ├── examples/             示例插件源码（example.*，3 个）
│   └── <category>/<name>/    后续官方业务插件源码
├── index.json                官方市场索引
├── categories.json           官方市场分类
├── plugins/<id>.json         官方市场插件记录（和源码目录并列放在 plugins/ 下）
├── signatures/               市场索引、记录、包的 Ed25519 签名
├── schemas/                  市场 JSON Schema
├── keys/nexpanel-2026.pub.pem 发布公钥
├── scripts/                  构建、校验、市场工具
├── docs/                     规划、发布、市场与开发文档
├── .github/workflows/        CI、标签发布、市场校验
└── .nexpanel-toolchain       固定版本的开发 CLI
```

说明：

- **市场记录文件** `plugins/<id>.json` 与源目录 `plugins/<category>/<name>/` 并列存在；不要把市场记录放进插件源码目录，也不要混淆包内的 `plugin.json`。
- 插件源码、市场和 GitHub Releases 都在本仓库；插件包二进制仍由 GitHub Release 托管，不提交到源码树。
- `plugins/core/` 里的官方插件：`core.dashboard`、`core.file-manager`、`core.process-manager`、`core.task-center`、`core.plugin-center`、`core.container-service`、`core.database-service`、`core.user-service`、`core.backup-service`。这些插件由面板安装流程自动预装；其他新插件默认需要用户从市场安装（除非核心团队把新 ID 加入核心预装列表）。
- 当前官方服务提供者已经提供容器、数据库、系统用户/用户组、备份四类能力；**它们没有 UI**。管理 UI 插件应作为消费方插件开发，声明 `capabilities` + `requires`，不要直接使用底层原语。

### 1.2 当前市场分类

`categories.json` 现有：`examples`、`system`、`files`、`database`、`containers`、`security`。新插件选择已有分类；需要新分类时同时更新 `categories.json`、`index.json` 和文档，并让市场校验通过。

### 1.3 平台与版本

- 支持的平台标识：`linux/amd64`、`linux/arm64`、`windows/amd64`。
- `plugin.json` 的 `version` 使用 SemVer；每个插件独立版本、独立标签、独立回滚点。
- `min_core_version` 当前为 `0.1.0`；若插件依赖较新的 Host API 或能力，必须提高并在市场中更新。
- 平台不支持时，核心会返回 `UNSUPPORTED`；不要声明不支持的平台来“看起来跨平台”。UI 应对 `UNSUPPORTED` 给出明确提示。
- `plugin test/build/validate` 会校验当前开发平台是否在 manifest `platforms` 中；如果开发机架构/系统不在声明列表，需要补上对应平台用于开发，或在目标平台环境构建/测试。

---

## 2. 工具链和常用命令

### 2.1 安装开发 CLI

在插件仓库根目录执行：

```bash
./scripts/get-nexpanel.sh
./bin/nexpanel version
```

版本由 `.nexpanel-toolchain` 固定；不要随意修改固定值。需要从核心源码构建开发 CLI 时：

```bash
cd ../nexpanel
CGO_ENABLED=0 go build -o bin/nexpanel ./cmd/nexpanel
```

开发机需要 Go 1.24+（仅构建期）；目标 VPS 不需要 Go。UI 语法检查需要 Node.js；市场校验需要 Python 3 与 OpenSSL CLI。

### 2.2 项目命令

```bash
# 新建项目（模板见 2.3；core.* 不能直接用 init 创建）
./bin/nexpanel plugin init manager \
  --template=service-manager \
  --id=containers.manager \
  --name="容器管理" \
  --vendor="NexPanel" \
  --description="Docker/Podman 容器管理" \
  --dir=plugins/containers

# 静态检查（不写产物）
./bin/nexpanel plugin test --dir plugins/containers/manager

# 本地 Mock 开发（只监听 loopback，不操作真实系统、不访问网络）
./bin/nexpanel plugin dev --dir plugins/containers/manager --os=linux-debian
# 打开 http://127.0.0.1:8090

# 编译并生成可发布包
./bin/nexpanel plugin build --dir plugins/containers/manager --release
# 生成 module.nvm 和 dist/<id>-<version>.nxp

# 校验目录或包
./bin/nexpanel plugin validate plugins/containers/manager
./bin/nexpanel plugin validate plugins/containers/manager/dist/containers.manager-1.0.0.nxp

# 导航检查
./bin/nexpanel plugin menu validate --dir plugins/containers/manager
./bin/nexpanel plugin menu preview --dir plugins/containers/manager --no-serve

# API 查询
./bin/nexpanel plugin api list
./bin/nexpanel plugin api explain container.read

# 完整开发检查
./bin/nexpanel plugin doctor --dir plugins/containers/manager

# 仓库全量
./scripts/check-all.sh
./scripts/check-ids.sh
python3 scripts/validate_market.py
```

`--builtin` 是历史兼容参数，含义是“允许官方 `core.*` 命名空间”。只有 `plugins/core/` 下的官方核心插件在 build/validate/dev 时使用；普通插件不要加。

### 2.3 官方模板

`plugin init` 支持：

| 模板 | 用途 |
|---|---|
| `hello` | 最小只读插件 |
| `read-only` | 多只读系统信息 |
| `crud` | 只用插件自有 KV 存储的 CRUD |
| `service-manager` | 服务列表与启停控制 |
| `long-task` | 任务状态、日志、取消 |
| `scheduled-job` | 通过 `panel.jobs.enqueue` 创建计划任务 |
| `event-listener` | `on_event` 示例入口；注意第 6.4 节事件限制 |

模板生成 `plugin.json`、`source/main.nxs`、`ui/index.html`、`README.md`。生成后必须人工改成真实功能、权限和 UI，不能原样提交示例文本。

### 2.4 不要提交的产物

`.gitignore` 已忽略：`bin/`、`dist/`、`*.nvm`、`*.sig`（市场签名目录的否定规则除外）、私有密钥、编辑器文件。不要提交私有密钥或把 `module.nvm` / `dist/` 当源码提交；构建产物由构建/发布流水线生成。

---

## 3. 插件开发总流程

按顺序做：

1. **确认能力域和提供者**：先读第 7、8 节和附录 B，找一个已经存在的 capability。容器管理用 `container.read/control/create`，数据库管理用 `database.read/manage`，系统用户/FTP 账号用 `system.user.*` / `system.group.*`，备份用 `backup.*`。不要在插件里直接碰底层 `container.runtime`/`database.client`/`filesystem.*`，除非你正在开发服务提供者。
2. **确定插件 ID、路径、版本**：第三方/业务插件不要用 `core.*`。源码放在 `plugins/<category>/<name>/`。
3. **初始化项目**：使用模板；`plugin init` 会生成一个可编译骨架。核心 `core.*` 插件不能直接 init，需先以非 core ID 初始化后修改（并只在官方核心插件任务中这么做）。
4. **写 `plugin.json`**：只声明实际使用的最小 capabilities；消费方同时写 `capabilities` 和 `requires`；UI 导航的 `required_capabilities` 必须是 capabilities 子集；UI routes 与导航 item 一一对应。
5. **写 `source/main.nxs`**：优先用明确入口函数；每个列表/详情/控制方法一个入口。入口必须导出的函数；调用 Host API 时，capability 和 operation 必须是字面量（provider 例外，见第 8 节）。
6. **写 UI**：只用自有静态文件和 `/static/plugin-bridge.js`；处理 loading/empty/error、确认、暗/亮主题、390px 移动宽度；禁止外网请求。
7. **写 README**：说明功能、权限/风险、平台限制、需要管理员配置的 roots/HTTP profile、已知限制。
8. **测试**：`plugin test`、`plugin doctor`、`node --check`、`plugin dev`；必要时在真实核心/真实服务提供者上做安装验证。不要只跑 mock。
9. **打包和本地发布检查**：`plugin build --release`、`plugin validate <包>`、`scripts/check-all.sh`、`python3 scripts/validate_market.py`。
10. **发布**：见第 13 节。先合并 `main`，打 `<plugin-id>-v<version>` 标签，由 release 流水线生成 `.nxp`、`.sig` 和市场记录草稿；再完成市场记录/索引签名和验证。没有发布私钥时不要伪造签名，交由维护者/CI 完成。
11. **交付**：在 PR/任务结果里列出改动、权限、平台、测试命令和实际结果；不要声称未执行的测试（特别是 Docker/数据库真实服务、Windows、真实浏览器）。

---

## 4. 插件清单 `plugin.json`

`plugin.json` 是严格 JSON（未知字段会被拒绝）。推荐结构（消费方示例）：

```json
{
  "schema_version": 1,
  "id": "containers.manager",
  "name": "容器管理",
  "version": "1.0.0",
  "description": "Docker/Podman 容器管理",
  "vendor": "NexPanel",
  "api_version": "1",
  "min_core_version": "0.1.0",
  "platforms": ["linux/amd64", "linux/arm64", "windows/amd64"],
  "entrypoints": {
    "status": "status",
    "list": "list",
    "inspect": "inspect",
    "logs": "logs",
    "control": "control",
    "create": "create"
  },
  "ui": {
    "entry": "ui/index.html",
    "navigation": {
      "group_id": "system",
      "items": [
        {
          "id": "containers",
          "title": "容器管理",
          "icon": "container",
          "route": "containers",
          "order": 40,
          "required_capabilities": ["container.read", "container.control", "container.create"]
        }
      ]
    },
    "routes": ["containers"]
  },
  "capabilities": ["container.read", "container.control", "container.create"],
  "requires": [
    {"capability": "container.read", "version": "1.0.0"},
    {"capability": "container.control", "version": "1.0.0"},
    {"capability": "container.create", "version": "1.0.0"}
  ],
  "limits": {
    "memory_bytes": 4194304,
    "fuel_per_call": 1000000,
    "timeout_ms": 5000,
    "max_output_bytes": 1048576
  }
}
```

### 4.1 字段规则

| 字段 | 规则 |
|---|---|
| `schema_version` | 当前必须 `1` |
| `id` | 小写字母/数字/`.`/`-`，长度 2～128；`core.*` 只能官方核心插件使用；建议反向域名式，例如 `containers.manager` |
| `name` / `description` / `vendor` | 显示名称、说明、发布者；`vendor` 会作为市场记录作者 |
| `version` | SemVer，和发布标签、市场记录一致 |
| `api_version` | 当前 `"1"` |
| `min_core_version` | 最低核心版本；当前示例为 `0.1.0` |
| `platforms` | `linux/amd64`、`linux/arm64`、`windows/amd64` 的子集 |
| `entrypoints` | 逻辑方法名 → NVM 导出函数名；建议列出所有给 UI/API/任务调用的方法；可选 `api` 兜底分发器 |
| `capabilities` | 申请/使用的全部 capability；必须来自附录 B；最小权限原则 |
| `provides` | 仅服务提供者使用，见第 8 节 |
| `requires` | 仅消费方使用；每个 provider capability 的最低版本；对应能力必须在 `capabilities` 中 |
| `ui` | 可选；有 UI 时必须声明 `entry`；导航 `group_id` 或自建 `group` 二选一；`routes` 必须覆盖所有导航 `route` |
| `limits` | 省略时取默认上限；不得超过以下硬上限 |
| `dependencies` | 可选插件依赖元数据；**provider 依赖请用 `requires`**；`requires` 才会在安装/启用时校验提供者是否满足 |

`limits` 硬上限：`memory_bytes <= 4194304`、`fuel_per_call <= 1000000`、`timeout_ms <= 5000`、`max_output_bytes <= 1048576`。调低可以，调高会被拒绝。插件调用是短同步调用；长任务使用 `panel.jobs.enqueue`（第 7.3 节）。

### 4.2 entrypoints 和调用约定

核心与 `plugin dev` 查找顺序：

1. `plugin.json` 中 `entrypoints[method]` 指定函数；
2. 否则找同名导出函数；
3. 否则如果声明了 `entrypoints.api`，把 `method` 和 `args` 作为两个参数调用 `api` 函数。

函数参数个数：

- `argc == 0`：无参数；
- `argc == 1`：传入 `args` map（UI 的 `NexPanel.invoke(method, args)` 通常走这个）；
- `argc == 2`：传入 `(method, args)`，用于 API 分发器。

建议：

- UI 调用入口显式写进 `entrypoints`，例如 `"list": "list"`。
- 每个入口函数只做一件事，返回 JSON-like map/list/string/int/bool。
- 不要在入口函数里做超过 5 秒的重计算；用 jobs。
- 入口函数失败会变成插件调用错误；UI `catch` 中显示 `err.message` 和 `err.code`。

API 分发器示例（可选；未列为 entrypoint 且不存在的同名导出函数会回退到这里）：

```text
// plugin.json: "entrypoints": {"api": "dispatch"}
export fn dispatch(method: string, args: map) -> Result {
    if (method == "status") {
        return panel.core.invoke("container.read", "status", {});
    }
    if (method == "list") {
        return panel.core.invoke("container.read", "list", {"all": true});
    }
    return {"error": "unknown method"};
}
```

### 4.3 导航、分组和图标

官方一级分组（`group_id`）只能是：

| `group_id` | 含义 |
|---|---|
| `web` | 网站管理 |
| `database` | 数据库 |
| `files` | 文件管理 |
| `system` | 系统管理 |
| `security` | 安全 |
| `monitor` | 监控 |
| `storage` | 存储 |
| `automation` | 计划任务 |
| `software` | 软件商店 |

也可以自建一级分组，但 `group.id` 必须是 `plugin.<plugin_id>`（例如 `plugin.containers.manager`）。官方分组的标题/图标/排序由核心决定，插件只能添加二级 item。

导航 item 规则：

- `id`、`route` 只能匹配 `[a-z0-9][a-z0-9_-]*`，且分别唯一；
- 每个 item 的 `order` 唯一（0～10000）；
- `required_capabilities` 必须是本插件 `capabilities` 的子集；用户没有对应能力时菜单会隐藏，后端仍会再次鉴权；
- `routes` 必须与所有导航 item 的 `route` 完全对应；
- `icon` 必须来自白名单：

```text
activity alert archive backup bell box boxes clock cloud code container
cpu database disk download file folder globe hard-drive history home layers
lock logs mail network package play plug refresh rocket search server settings
shield square store task terminal trash upload user users wifi
```

### 4.4 消费方与提供方声明的区别

- **消费方**（管理 UI 插件）：想使用 `container.read`、`database.manage`、`system.user.read`、`backup.hash` 等高层能力，必须在 `capabilities` 中申请，同时在 `requires` 中写明最低 provider capability 版本。
- **提供方**（服务插件）：`capabilities` 是它自己消费的底层核心原语（如 `container.runtime`、`database.client`、`system.account.*`、`filesystem.*`）；`provides` 是它导出的高层能力。官方服务提供者当前是 `core.container-service`、`core.database-service`、`core.user-service`、`core.backup-service`。
- 同一个插件不能 `provides` 后又 `requires` 自己提供的能力。
- 消费方不要直接申请底层原语来“绕过提供者”；除非任务就是开发服务提供者。

---

## 5. NexScript 写法与限制（速查）

完整语言参考见附录 A。开发时重点注意：

### 5.1 基本语法

```text
import panel.core

export fn list(args: map) -> Result {
    let items = panel.core.invoke("container.read", "list", {"all": true, "limit": 50});
    return items;
}

export fn control(args: map) -> Result {
    return panel.core.invoke("container.control", "stop", {
        "id": args.id,
        "timeout": 10
    });
}
```

- 函数用 `fn`，导出用 `export fn`；参数可带类型标注，但运行时动态类型。
- 只有整数，没有浮点；没有 `for`、`switch`、`try/catch`、闭包、结构体、异常、线程、异步。
- `while` + `if` 是实现循环/分支的方式；`break`/`continue` 可用。
- 列表长度固定，**没有 append/push**。需要小表时预分配固定长度（例如 `[null, null, ...]`），按索引更新；更大量数据用 `panel.storage` 或 Host API 分页。
- Map 用 `.` 或 `["key"]` 读取；不存在的键返回 `null`；没有 map key 遍历操作。
- `+` 对字符串是拼接，对整数是加法；没有字符串 `split/replace/regex` 标准库；复杂文本处理交给 UI JS 或 Host API。
- 宿主调用 `panel.*` 的参数和返回值是 JSON-like 值；错误直接终止当前插件调用，不能在 NexScript 内 `try/catch`。
- `import panel.core` 等只是声明；任何 `panel.*` 调用仍需 manifest 声明 capability 并获批。
- 默认 limits：4 MiB 内存、5 秒、1,000,000 fuel、1 MiB 输出；不要把超大列表/递归塞进一次调用。

### 5.2 capability 调用的静态检查

普通插件：

```text
panel.core.invoke("container.read", "list", {"all": true});
```

Capability 和 operation 必须是字面量，并且 capability 必须在 `plugin.json.capabilities` 中，否则 `plugin test/build/validate` 会拒绝。

只有声明了非空 `provides` 的提供方插件允许动态 operation，例如：

```text
// 只在 provides 插件里允许；capability 仍必须是字面量且已声明
return panel.core.invoke("container.runtime", req.operation, req.args);
```

### 5.3 生命周期入口

当前核心实际会调用：

- `on_install`：安装成功后；
- `on_upgrade`：升级成功后；
- `on_enable` / `on_disable`：启用/禁用后。

生命周期函数失败会使安装/升级/启停操作回滚。不要在生命周期里做不可重入或依赖外部不可控状态的操作。

**当前核心没有自动接入** `on_event`、`on_schedule`、`on_uninstall`：

- 计划任务使用 `panel.jobs.enqueue(...)`，不要依赖 `on_schedule`；
- 不能依赖 `on_event` 自动收到事件；`event-listener` 模板的 `on_event` 只是普通入口，当前不会被核心事件总线自动触发；
- 卸载时的清理请在可重入的显式卸载/禁用流程或 UI 中处理，不要假设 `on_uninstall` 会被调用。

### 5.4 返回数据

- 返回普通 map/list/string/int/bool/null；UI 的 `result.data` 就是返回值。
- 大结果会被输出限制截断/拒绝；列表查询应带 `limit`，高成本操作使用 jobs + 轮询。
- 不要返回密码、token、连接串等敏感值给 UI；除非是刻意展示给有权限用户且必要。

---

## 6. UI 开发规范

### 6.1 UI 入口和路由

- `plugin.json.ui.entry` 指向包内 `ui/index.html`（相对路径）。
- Shell 以沙箱 iframe 打开：
  `GET /plugins/<plugin-id>/ui/index.html?route=<route>`。
- 菜单 item 的 `route` 与 `ui.routes` 一一对应；一个 UI 文件可以通过 `NexPanel.route` 切换页面/标签，不需要为每个路由写独立 HTML。
- 页面中必须加载 Shell 提供的桥：

```html
<script src="/static/plugin-bridge.js"></script>
```

### 6.2 `window.NexPanel` API

```js
const info = await NexPanel.ready(); // {plugin_id, route, user, theme, nonce}
const result = await NexPanel.invoke("list", { all: true });
// result: { ok: true, data, request_id }
```

- `NexPanel.invoke(method, args)`：调用插件入口；返回 Promise。失败抛出带 `.code`、`.message`、`.request_id`、`.retryable` 的错误。方法名最长 64 字符，args 必须可 JSON 序列化且 <= 512 KiB；单次调用 UI 超时 30 秒。
- `NexPanel.ready()`：等待 Shell 初始化；在它 resolve 前调用 invoke 会排队。
- `NexPanel.route`、`NexPanel.pluginId`、`NexPanel.user`、`NexPanel.theme`：只读状态。
- `NexPanel.on("init"|"theme"|"error", cb)` / `NexPanel.off(...)`。
- Shell 初始化时会设置 `document.documentElement` 的 `data-theme="light|dark"`；插件 CSS 用 `[data-theme="dark"]` 或 `var(--...)` 适配。
- 可在 `document` 上监听 `nexpanel:init` 事件（桥会派发）。

最小骨架：

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>容器管理</title>
  <link rel="stylesheet" href="style.css">
  <script src="/static/plugin-bridge.js" defer></script>
</head>
<body>
  <main>
    <h1>容器管理</h1>
    <div id="error" role="alert"></div>
    <div id="list"><span>加载中…</span></div>
  </main>
  <script src="main.js" defer></script>
</body>
</html>
```

```js
(function () {
  "use strict";
  var listEl = document.getElementById("list");
  var errEl = document.getElementById("error");

  async function load() {
    errEl.textContent = "";
    listEl.textContent = "加载中…";
    try {
      var result = await NexPanel.invoke("list", { all: true });
      // 使用 DOM API / textContent 渲染，不要直接拼接 innerHTML。
      render(result.data);
    } catch (err) {
      errEl.textContent = (err.code ? err.code + ": " : "") + (err.message || "加载失败");
    }
  }

  NexPanel.ready().then(function (info) {
    // 根据 info.route 选择页面；多个菜单 item 共享本 UI 时在这里分发。
    load();
  });
})();
```

### 6.3 UI 沙箱/CSP 限制

插件 iframe 使用 `sandbox="allow-scripts"`，没有 `allow-same-origin`、`allow-popups`、`allow-top-navigation`、下载权限。CSP 的关键限制：

- `connect-src 'none'`：**不能使用 `fetch`、XHR、WebSocket、EventSource** 或任何直接网络请求；只能通过 `NexPanel.invoke` 调插件入口，由插件入口调 Host API。
- 不能读取 Shell 的 Cookie、localStorage、sessionStorage、CSRF、DOM；不要尝试绕过桥。
- 不能打开外部页面/新标签（没有 `allow-popups`/`allow-top-navigation`），不要用 `window.open`、`location.href`、`target=_blank` 完成业务功能。
- `form-action 'none'`：不要依赖原生表单提交；使用按钮和 JS 事件处理。
- `object-src 'none'`、`base-uri 'none'`；不允许外部脚本/字体/图片/CDN；图片只允许 `data:` 和本插件静态资源/面板静态资源；样式和脚本可以使用内联（`unsafe-inline`）和本插件文件。
- 不要使用 `eval`、远程库、`<script src="https://...">` 或外链 CSS。
- 页面不能下载文件或打开顶层 URL。**大文件下载/上传的 transfer URL 目前在 iframe 中无法直接获取/使用**：`filesystem.transfer`/`backup.transfer` 只返回签名 URL，后端 `GET|PUT /api/v1/transfers/{token}` 已存在，但 Shell bridge 尚未暴露打开/下载/上传的接口。遇到大文件传输需求，先按第 14 节记录核心/Shell 缺口，不要用 `fetch` 或伪造“下载成功”。

### 6.4 UI 质量要求

- 加载中、空列表、错误、重试、危险操作确认都要有明确状态；
- 危险操作（删除、重启/停止、启动容器、执行 SQL、修改用户/权限、覆盖文件等）必须在 UI 明确确认；核心风险元数据不是自动弹窗；
- 420/390px 宽度也要可用，避免固定像素导致横向滚动；
- 兼容暗/亮主题；
- 对 API 返回字段做防御式处理（`null`、缺字段、数字/字符串差异）；
- 使用 `textContent`/`createElement` 渲染服务器数据，避免 XSS；
- 在 `NexPanel.ready()` resolve 后读取路由，处理多路由；
- 长任务可以定时轮询插件自己的状态/任务 query，不要使用 SSE/WebSocket；
- 不要显示敏感凭据；密码输入框要遮蔽，不在页面/console 中输出。

---

## 7. Host API 总览

### 7.1 核心调用

```text
panel.core.invoke(capability: string, operation: string, args: map) -> any
```

- capability 必须在 `plugin.json.capabilities` 中，且用户角色拥有该 capability、插件获得管理员批准；
- 普通插件 capability/operation 必须是字面量；provider 例外见第 8 节；
- 每次调用都重新鉴权和审计；失败返回稳定错误码；
- 高风险操作需要 UI 确认；部分操作有必须的参数确认/两阶段操作（见下）。

### 7.2 其他 Host 调用

| 调用 | 用途 / 约束 |
|---|---|
| `panel.storage.get(namespace, key)` | 读取插件自有 KV；不存在返回 `null`。命名空间会重写为 `plugin.<plugin_id>.<namespace>`；namespace 最长 64 且仅允许字母数字 `. _ -` |
| `panel.storage.put(namespace, key, value)` | 写 JSON-like 值；单值最大 1 MiB；没有跨 key 事务/加密；不要存密码/密钥 |
| `panel.storage.delete(namespace, key)` | 删除键 |
| `panel.jobs.enqueue(handler, args, schedule)` | 入队任务，返回 job id；`handler` 必须是本插件导出函数名；`args` 会持久化，不要放密码；`schedule` 为空表示立即/一次性任务 |
| `panel.events.publish(topic, payload)` | 发布事件到事件总线；当前没有自动的插件事件回调（见 6.3/第 14 节） |
| `panel.logs.write(level, message, fields)` | 写插件日志；level 如 `debug/info/warn/error`；不要写敏感数据 |
| `panel.http.request(profile, request)` | 通过管理员配置的出站 HTTP profile 发 HTTPS 请求；需要管理员在 `http_profiles` 中把本插件 ID 加入 `allowed_plugins` 和白名单域名 |

计划任务 `schedule` 使用 5 段 cron（分 时 日 月 周），或 `@hourly`、`@daily`、`@weekly`、`@monthly`、`@yearly`/`@annually`、`@every <duration>`（例如 `@every 30s`）。任务在当前用户授权下运行；用户被删除/禁用时任务会失败。任务失败/超时/重试/取消的详情由核心任务系统管理。

`panel.http.request` profile 的配置格式（由核心管理员配置，不由插件自身修改）：

```json
{
  "http_profiles": {
    "vendor-api": {
      "allowed_plugins": ["system.vendor-check"],
      "allowed_hosts": ["api.vendor.example"],
      "max_bytes": 1048576,
      "timeout_seconds": 10,
      "allow_private": false
    }
  }
}
```

允许的 `request` 字段：`method`（GET/POST/PUT/PATCH/DELETE/HEAD）、`url`（必须 HTTPS 且 host 在白名单）、`headers`、`body`（字符串，最多 2 MiB）、`max_bytes`、`timeout_ms`。返回 `{status, headers, body_base64, elapsed_ms}`；`body_base64` 是 base64 响应体。不能用它访问私网/本地面板，除非管理员显式设置 `allow_private`。

### 7.3 文件系统根目录与安全

- 文件系统 capability（`filesystem.*`）及备份 capability 必须经管理员授权的根目录；第三方插件默认没有根目录。
- 管理员通过核心配置 `plugin_file_roots` 给具体插件 ID 授权，例如：

```json
{
  "plugin_file_roots": {
    "backup.manager": ["/var/backups", "/etc/app"]
  }
}
```

- `core.file-manager` 默认根目录为 `/`（Linux）或 `C:\`（Windows），可用 `file_roots` 收紧。
- 提供者内部调用文件系统时保留**消费方**的 root 范围（`FileRootsPluginID`）；给 `core.backup-service` 授权不会自动给消费者授权，反之亦然。消费方插件必须自己声明 capability 并让管理员给它配置 roots。
- 路径由核心清理、解析符号链接并限制在授权根目录内；插件不要尝试拼接/绕过路径。

### 7.4 确认与两阶段操作

- schema 的 `risk` 和 `requires_confirmation` 是给 UI 的开发契约；插件要在调用前要求用户确认危险操作（删除、服务控制、容器控制/创建、SQL 执行、用户/组写入、覆盖等），核心不会替插件自动弹出确认框。
- `filesystem.delete` 递归删除时核心要求参数 `confirm: true`；不要未经 UI 确认自动填。
- `system.network.apply`、`system.firewall.apply` 是两阶段事务：`apply` 返回 `operation_id`，随后 `confirm` 提交或 `rollback` 回滚；过期自动回滚。插件 UI 必须实现明确的确认/回滚流程，不要 apply 后不确认。
- 审计会记录高风险调用；插件内部 provider 调用也有独立审计记录。不要尝试伪造/关闭审计。

### 7.5 常见错误码

| 错误码 | 含义 / 处理 |
|---|---|
| `CAPABILITY_DENIED` | 插件/用户没有该 capability 或根目录授权；检查 manifest/审批/roots |
| `PERMISSION_DENIED` | 当前用户角色没有此权限 |
| `UNSUPPORTED` | 当前平台/后端不支持/客户端工具缺失；UI 显示原因，不要重试成死循环 |
| `INVALID_ARGUMENT` | 参数不符合 schema；回查附录 B / `plugin api explain` |
| `NOT_FOUND` | 资源不存在；刷新列表或显示已删除 |
| `CONFLICT` | 当前状态冲突（已有版本、依赖、任务终态等） |
| `REQUEST_TOO_LARGE` | 输出/请求/响应超过限制；分页/分块 |
| `PLUGIN_INVALID` / `PLUGIN_INCOMPATIBLE` | 插件清单/模块/平台/兼容性错误；回到 build/validate |
| `PLUGIN_SIGNATURE_INVALID` / `CHECKSUM_MISMATCH` | 市场/包签名或哈希不匹配；不要绕过 |
| `PLUGIN_FUEL_EXHAUSTED` / `PLUGIN_TIMEOUT` / `PLUGIN_MEMORY_LIMIT` / `PLUGIN_STACK_OVERFLOW` | NVM 资源限制；缩小工作量/循环，或拆成 jobs |
| `PLUGIN_RUNTIME_ERROR` / `PLUGIN_HOST_DENIED` | 插件运行错误/宿主拒绝；查看日志和 manifest 权限 |
| `OS_OPERATION_FAILED` | 适配器/系统命令失败；查看 `native_code`/日志，UI 显示可理解的失败 |

### 7.6 Capability 域索引

附录 B 是完整操作参考；按域快速定位：

- 系统：`system.info.read`、`system.capabilities.read`、`system.metrics.read`、`system.disk.read`、`system.process.read`、`system.process.signal`、`system.service.read`、`system.service.control`、`system.network.read`、`system.network.apply`、`system.firewall.read`、`system.firewall.apply`、`system.scheduler.read`、`system.scheduler.apply`。
- 软件包：`package.query`、`package.install`。
- 文件：`filesystem.list/stat/read/write/mkdir/delete/rename`、`filesystem.permissions.read/write`、`filesystem.acl.read/write`、`filesystem.stream/archive/copy/hash/transfer`。
- 任务/日志：`tasks.read`、`tasks.cancel`、`logs.read`。
- 市场/插件/更新：`market.read`、`market.manage`、`market.refresh`、`plugin.install`、`plugin.update`、`plugin.read`、`update.read`、`update.apply`。
- 容器/数据库/账户/备份高层能力：`container.read/control/create`、`database.read/manage`、`system.user.read/write`、`system.group.read/write`、`backup.stream/archive/transfer/copy/hash`。
- 低层服务原语（通常只供官方服务提供者使用）：`container.runtime`、`database.client`、`system.account.read/write`、`filesystem.*`。

**管理 UI 插件优先使用高层能力**（容器、数据库、账户、备份）；直接申请低层原语会获得更危险的权限，容易绕过服务层边界。

---

## 8. 服务提供者与消费方

### 8.1 提供者 manifest

官方提供者示例见 `plugins/core/container-service/plugin.json`。最小结构：

```json
{
  "entrypoints": {"provide": "provide"},
  "capabilities": ["container.runtime"],
  "provides": [
    {
      "capability": "container.read",
      "version": "1.0.0",
      "entrypoint": "provide",
      "operations": ["status", "list", "inspect", "logs", "images", "volumes", "networks"]
    }
  ]
}
```

- `provides` 仅允许附录 B 中 `Provider capability: true` 的 capability；
- `operations` 必须是非空白名单，router 会拒绝未列出的 operation；
- 提供者入口收到一个 map：`{"capability": "...", "operation": "...", "args": {...}}`；
- 提供者自身通过 `capabilities` 申请低层原语；某个 capability 只能有一个活跃提供者；
- 消费方在安装/启用时必须有满足版本要求的活跃提供者；
- 提供者不能在仍有消费方依赖时禁用/卸载；
- `FileRootsPluginID` 保证提供者内部文件操作仍使用调用消费方的授权根目录。

### 8.2 消费方 manifest 与调用

```json
{
  "capabilities": ["container.read", "backup.hash"],
  "requires": [
    {"capability": "container.read", "version": "1.0.0"},
    {"capability": "backup.hash", "version": "1.0.0"}
  ]
}
```

```text
export fn list(args: map) -> Result {
    return panel.core.invoke("container.read", "list", {"all": true, "limit": 50});
}

export fn hash(args: map) -> Result {
    return panel.core.invoke("backup.hash", "hash", {
        "path": args.path,
        "algorithm": "sha256"
    });
}
```

要点：

- 所有 `requires` 的 capability 都必须同时出现在 `capabilities`；反过来，任何 provider capability 出现在 `capabilities` 中就必须在 `requires` 声明（否则清单无效）。
- 消费方的 `requires.version` 是**提供者 capability 的版本**，不是提供者插件版本；当前官方提供者 capability 版本为 `1.0.0`。
- 官方 `core.*` 服务插件的低层原语能力只应由提供者自身申请；普通管理插件不要声明 `container.runtime`/`database.client`/`system.account.*`/`filesystem.*` 来替代高层提供者。
- 官方提供者没有 UI；管理 UI 独立成消费方插件。
- 官方核心插件自动预装仅覆盖核心预装列表中的 9 个 ID（核心仓库 `internal/core/preinstall.go`）。新管理 UI 插件即使标记为官方，也不会自动成为预装项；需要用户在插件市场安装（或由核心维护者在核心预装列表中增加 ID 并发布核心更新，这是核心侧变更）。

### 8.3 官方提供者能力表

| 提供者插件 | 提供能力 | 操作 | 对应底层原语 |
|---|---|---|---|
| `core.container-service` | `container.read` | `status,list,inspect,logs,images,volumes,networks` | `container.runtime` |
| `core.container-service` | `container.control` | `start,stop,restart,kill,remove,image_pull,image_remove,volume_create,volume_remove,network_create,network_remove` | `container.runtime` |
| `core.container-service` | `container.create` | `create,run` | `container.runtime` |
| `core.database-service` | `database.read` | `engines,databases,tables,users` | `database.client` |
| `core.database-service` | `database.manage` | `execute` | `database.client` |
| `core.user-service` | `system.user.read` | `list` | `system.account.read` |
| `core.user-service` | `system.user.write` | `apply` | `system.account.write` |
| `core.user-service` | `system.group.read` | `list` | `system.account.read` |
| `core.user-service` | `system.group.write` | `apply` | `system.account.write` |
| `core.backup-service` | `backup.stream` | `open_read,read,close,open_write,write` | `filesystem.stream` |
| `core.backup-service` | `backup.archive` | `create,extract` | `filesystem.archive` |
| `core.backup-service` | `backup.transfer` | `create_download,create_upload` | `filesystem.transfer` |
| `core.backup-service` | `backup.copy` | `copy` | `filesystem.copy` |
| `core.backup-service` | `backup.hash` | `hash` | `filesystem.hash` |

### 8.4 新增提供者

只在任务明确要求新增服务提供者时：

1. 只能提供 schema 中 `provider: true` 的 capability；如果能力不存在，先走核心能力缺口流程。
2. 在 `provides` 中列出 capability 版本、入口和白名单操作；在 `capabilities` 中只申请必要底层原语。
3. 注册提供者后由管理员安装/批准（官方核心插件自动预装仅对预装列表生效）；第三方提供者必须人工审核授权。
4. 验证唯一提供者、消费方依赖、禁用/卸载保护、文件根传播和审计；编写消费方端到端测试。
5. 如果底层原语不够，不要在插件内直接实现系统调用/脚本；核心必须新增原生原语并经过安全评审。

---

## 9. 典型插件配方

### 9.1 容器管理插件（Docker/Podman）

- 依赖：官方提供者 `core.container-service` 已预装/启用。
- 申请：`container.read`、`container.control`、`container.create`（按实际需要）；每个都写 `requires`。
- 列表/状态：`container.read status/list/images/volumes/networks`；`all`、`limit` 参数；日志用 `tail`。
- 操作：`container.control start/stop/restart/kill/remove/image_pull/...`，参数见附录 B；删除/停止必须 UI 确认。
- 创建：`container.create create/run`，支持 image、name、command、env、ports、volumes、labels、network、restart、privileged、memory_limit_mb、cpus、hostname、user、working_dir；`privileged`、挂载卷、端口暴露需要二次确认。
- 宿主机必须安装 Docker/Podman；否则提供者返回 `UNSUPPORTED`；UI 显示后端缺失，不要伪造可用。
- 不要直接申请 `container.runtime`。

### 9.2 数据库管理插件

- 申请：`database.read`、`database.manage`；`requires` 两者。
- 引擎检测：`database.read engines`。
- 连接参数：`connection` 对象（`engine`, `host`, `port`, `user`, `password`, `database`, `socket`, `ssl_mode`）；密码只在调用参数中传递，不要日志、不要持久化到 `panel.storage`、不要放进 jobs args。
- 列表：`databases`、`tables`、`users`；表列表可带 `database`。
- 执行 SQL：`database.manage execute`，参数 `connection` + `sql`；这是高风险操作，UI 必须确认；结果有 `truncated`，必须处理截断/分页提示。
- 数据库提供者依赖宿主机 `mariadb/mysql`/`psql` 客户端；不内嵌驱动。连接真实数据库服务器的端到端验证需要环境中有可达数据库；不要声称未测试的 SQL 执行成功。
- 不要直接申请 `database.client`。

### 9.3 系统用户/用户组（FTP 账号）管理插件

- 申请：`system.user.read/write`、`system.group.read/write`（按实际需要）。
- 提供者：`core.user-service`，操作 `list` 与 `apply`。`apply` 的参数是 `{"change": {...}}`，`change` 支持 `create/update/delete/set_password/add_group/remove_group/lock/unlock`，字段包括 username、uid、gid、home、shell、groups、password、remove_home、system 等（以附录 B 为准）。
- 写操作必须 UI 确认；密码输入遮蔽，不写日志/存储；避免删除 root/Administrator/UID 0/关键组；提供者本身有保护检查，但 UI 应避免危险操作。
- **FTP 服务本身**（vsftpd/proftpd 的配置、启动、虚拟用户/配额）当前没有专用 Host API；现有能力只覆盖**系统用户/用户组**。如果任务需要 FTP 服务配置/虚拟账号/配额，这属于核心能力缺口，不能用插件原生代码绕过；先记录需求。
- 不要直接申请 `system.account.write`。

### 9.4 备份管理插件

- 申请：`backup.archive`、`backup.copy`、`backup.hash`、`backup.transfer`、`backup.stream`（按需）；每个写 `requires`。
- 归档：`backup.archive create {paths, destination, format?}`；`extract {archive, destination, format?}`；格式 `tar`、`tar.gz`、`zip`；核心拒绝路径穿越/符号链接/设备文件。解压是高风险操作，必须确认并默认拒绝覆盖。
- 复制/哈希：`backup.copy {source, destination, recursive?, overwrite?}`、`backup.hash {path, algorithm?}`。
- 流：`open_read/read/close`、`open_write/write`；区块大小有上限，见附录 B。对超大文件，UI 无法直接下载（见第 6.3 节）；后端有 `backup.transfer` 签名 URL，但 Shell bridge 当前未提供下载/打开接口。
- 定时备份：在插件方法中调用 `panel.jobs.enqueue("run_backup", args, schedule)`，导出 `run_backup` 函数；UI 轮询 `tasks.read` 查看状态；任务 args 不要放凭据/密钥。
- 根目录：管理员必须为**消费方插件 ID**配置 `plugin_file_roots`，不是只给 `core.backup-service` 配置；备份提供者使用消费方根范围。
- 不要直接申请 `filesystem.*` 来绕过提供者。

### 9.5 其他管理域

- 网络/防火墙：`system.network.read/apply`、`system.firewall.read/apply`；apply 后必须 confirm/rollback；这是事务操作，不要省略确认。
- 软件包：`package.query`、`package.install`；`package.install` 还需要核心配置 `allow_package_install=true`；高风险，UI 确认。
- 计划任务：`system.scheduler.read/apply` 或使用 `panel.jobs.enqueue`；注意本手册的事件/调度限制。
- 文件管理：优先复用 `core.file-manager` 或申请 `filesystem.*` 并配置 roots；UI 大文件传输限制同样适用。
- 进程/服务：`system.process.read/signal`、`system.service.read/control`；危险操作确认。
- 插件管理/市场：`plugin.*`、`market.*`、`update.*`；权限高，普通业务插件通常不应申请；参考 `core.plugin-center`。

---

## 10. 安全、权限和审计清单

- 最小 capability；不要申请“可能以后用得到”的高风险能力。
- 任何 provider capability 的正确用法是 `capabilities` + `requires`；不要用低层原语绕过服务提供者。
- 密码/密钥不要写日志、`panel.storage`、jobs args、市场记录或 UI 页面；使用字段名 `password` 等能让核心审计脱敏，但不能完全依赖；实现上仍要避免输出。
- 危险操作（删除/覆盖/停止/重启/容器创建/执行 SQL/账户修改/权限修改）UI 确认；网络/防火墙两阶段确认/回滚；递归删除参数 `confirm=true` 只在用户确认后设置。
- 不执行 Shell、不加载原生库、不读取任意文件、不开 socket；插件包不允许原生二进制/脚本。
- 不访问或伪造 Cookie、CSRF、Shell DOM、全局 `window.parent`；只用 `NexPanel` bridge。
- 不使用 `fetch`/XHR/WS/SSE/外部 CDN；UI CSP 禁止。
- 不把 transfer token、密码、内部 URL 返回给无关用户或写入日志；transfer URL 是 bearer secret。
- 插件存储是明文 JSON（非加密），不要存机密；需要机密存储时应报告核心能力缺口。
- 生命周期失败会回滚安装/升级/启停；不要在生命周期中进行不可重入的外部副作用。
- 权限/根目录/HTTP profile 由管理员在核心配置；插件不能扩大范围；provider 也不能扩大 consumer 的文件根范围。
- 审计/日志 redaction 不是调用方任意输出敏感数据的许可。

---

## 11. 测试与验收

### 11.1 开发期测试

```bash
node --check plugins/<category>/<name>/ui/*.js
./bin/nexpanel plugin test --dir plugins/<category>/<name>
./bin/nexpanel plugin doctor --dir plugins/<category>/<name>
./bin/nexpanel plugin build --dir plugins/<category>/<name> --release
./bin/nexpanel plugin validate plugins/<category>/<name>/dist/<id>-<version>.nxp
./bin/nexpanel plugin menu validate --dir plugins/<category>/<name>
./scripts/check-all.sh
python3 scripts/validate_market.py
```

`plugin dev` 的 Mock Host：

- 所有 schema capability 都会被接受，常见操作返回稳定 mock 数据，其余返回 echo；
- 不执行系统命令、不访问真实文件/网络、不执行 jobs；
- 可以在 UI 中演练 bridge、路由、主题、错误提示和 mock 数据；
- 不能替代真实 OS/服务提供者/签名市场测试。

### 11.2 必须验证的场景

每个插件至少检查：

- 清单能通过；未声明 capability 的 Host 调用被拒绝；
- 所有入口（列表、详情、创建/更新/删除、控制）有正常结果和错误路径；
- 空列表、后端 `UNSUPPORTED`、无权限、缺少 provider、缺少文件根目录；
- 高风险确认/取消流程；取消后不产生副作用；
- 390px 手机宽度、暗/亮主题、加载/错误状态、重试；
- 多路由 UI（如果多个菜单项）根据 route 正确显示；
- 如果消费 provider：provider 未安装/未启用时插件不能启用或会明确失败；
- 如果使用文件/备份：管理员 roots 配置正确；未授权路径返回 `CAPABILITY_DENIED`；
- 不泄露密码/token；检查日志和 UI DOM。

### 11.3 真实环境验证（按任务条件）

- 真实系统/服务控制：在测试 VM 上安装面板并实际调用；Docker/数据库等需要真实后端/客户端；不要用 mock 结果宣称真实端到端通过。
- 提供者消费者：在真实面板安装官方面板插件（自动预装）后，从市场安装消费方插件，批准 capability，配置 roots。
- Windows：仅在真实 Windows Server 上验证 Windows 特定路径；Wine 证据不等价；声明平台前确认后端支持。

### 11.4 交付前 checklist

- [ ] 源目录、ID、版本符合规范，未使用 `core.*`（除非核心官方插件任务）
- [ ] `plugin.json` 无未知字段，capabilities 最小且准确，providers/consumers 声明完整
- [ ] 所有 Host 调用 capability/operation 已声明且使用字面量（provider 动态操作例外）
- [ ] 无原生代码/脚本/外链/CDN/fetch/cookie/localStorage 依赖
- [ ] UI 路由/导航/图标/主题/390px/错误状态/确认完整
- [ ] 敏感数据保护，无日志/存储泄露
- [ ] `plugin test`、`plugin doctor`、`plugin validate`、JS 语法、`scripts/check-all.sh` 通过
- [ ] README 写明权限、平台、roots/HTTP profile 配置、限制
- [ ] 未提交 `module.nvm`、`dist/`、私有密钥
- [ ] 市场/发布流程（如果任务要求）已完成且 `validate_market.py` 通过
- [ ] 在交付说明中明确未做的真实环境测试或核心缺口

---

## 12. 计划任务、事件和长耗时操作

- `panel.jobs.enqueue(handler, args, schedule)` 只把任务持久化入队；真正执行由核心 worker 调用插件导出函数 `handler`。
- handler 函数签名接收一个 `args` map；任务运行时以入队用户身份重新鉴权；用户不存在/禁用则任务失败。
- `args` 持久化到任务记录，禁止放密码/密钥；`schedule` 支持 5 段 cron、`@hourly/@daily/@weekly/@monthly/@yearly/@annually`、`@every <duration>`。
- 任务状态可通过 `tasks.read` 查询（`list/get/logs`），取消用 `tasks.cancel`；任务有全局/单插件并发与重试限制。
- 插件调用本身最长 5 秒；不要把大型循环/工作塞进一次入口；拆分为 jobs 或在 Host API 使用流式/分页。
- 当前没有自动 `on_event` 分发；`panel.events.publish` 只是发布事件，插件不能自动订阅。需要事件驱动时先报告核心缺口。
- 当前没有 `on_schedule` 生命周期；调度一律用 jobs。
- 不要混淆：`system.scheduler.*` 是 OS 计划任务适配器能力；`panel.jobs.enqueue` 是面板自身的持久任务队列。插件自身的后台任务优先用 `panel.jobs.enqueue`。

---

## 13. 打包、签名、发布和市场

### 13.1 本地打包

```bash
./bin/nexpanel plugin build --dir plugins/<category>/<name> --release
./bin/nexpanel plugin validate plugins/<category>/<name>/dist/<id>-<version>.nxp
```

包内包含 `plugin.json`、`module.nvm`、`ui/**`、`assets/**`、`migrations/**`、可选 `README.md`、可选 `SIGNATURE.ed25519`；不包含 `source/`，不允许原生二进制/脚本。构建必须可重复；不要手工改 `module.nvm` 或 `.nxp`。

### 13.2 版本和标签

- 每个插件独立 SemVer；发布标签固定为 `<plugin-id>-v<version>`。
- 标签必须指向已合并的 `main`，manifest 的 `id`/`version` 必须与标签一致。
- 不要复用/覆盖已发布版本；修复后升级版本并重新走发布。
- 权限/入口/ABI/菜单路径变更需升级合适版本；增加 capability 会要求管理员重新批准。

### 13.3 发布流水线

`.github/workflows/release.yml` 由标签触发，使用受保护的 `NEXPANEL_SIGNING_KEY` 构建、签名并上传 `.nxp`、`.sig` 和市场记录草稿（`<id>-market-record.json`）。流水线使用 `.nexpanel-toolchain` 固定的 CLI。

发布完成后，当前流水线**不会自动改写仓库根目录的市场文件**；还需要维护者步骤：

1. 将发布记录草稿放到 `plugins/<id>.json`（替换/更新版本列表）；
2. 将包签名放到 Release；市场记录的 `archive_url`/`signature_url` 指向该 Release；
3. 用受保护的发布密钥对记录签名，写入 `signatures/plugins/<id>/<version>.json.sig`；
4. 更新 `index.json`（条目和 `latest_stable`），并重签 `signatures/index.json.sig`；
5. 运行 `python3 scripts/validate_market.py`，确认 12+ 个插件全部验证通过，提交 PR/合并。

签名命令使用核心仓库的离线工具（不要把私钥写进仓库）：

```bash
# 示例；实际私钥由维护者/受保护环境提供
go run ../nexpanel/tools/marketsign sign-doc \
  --key /secure/nexpanel-2026.key \
  --out signatures/plugins/<id>/<version>.json.sig \
  plugins/<id>.json

go run ../nexpanel/tools/marketsign sign-doc \
  --key /secure/nexpanel-2026.key \
  --out signatures/index.json.sig \
  index.json
```

或者使用 CLI `market prepare-publish` / `scripts/create-market-record.sh` 生成记录和包签名草稿（参考 `docs/RELEASING.md`）。没有发布私钥时，不要生成占位符冒充签名；把记录草稿交给维护者签名。发布公钥是 `keys/nexpanel-2026.pub.pem`（key id `nexpanel-2026`）。

### 13.4 市场文件

- `index.json`：`market_id=official`，列出每个插件的 `id/name/category/record/latest_stable`；
- `plugins/<id>.json`：版本、平台、`min_core_version`、`archive_url`、`size_bytes`、`sha256`、`signature_url`、`key_id`；
- `signatures/index.json.sig`、`signatures/plugins/<id>/<version>.json.sig`；
- `categories.json`；新分类要同步添加；
- `schemas/` 与 `scripts/validate_market.py` 是市场校验一部分。
- 市场记录只保存元数据；发布包仍由 GitHub Releases 托管。`validate_market.py` 会实际下载包并校验哈希/签名/包内 manifest。

### 13.5 安装/升级验证

- 在真实面板中刷新官方市场，安装/更新插件，确认能力批准、依赖 provider、菜单、UI、数据加载；
- 检查 `plugin.read` / 插件状态、`active`、版本、签名 key；
- 核心官方 9 个插件由安装器/首次启动自动预装最新稳定版；其他插件通过市场安装；
- 如果改了核心预装列表（核心侧变更），需要验证全新数据目录的自动预装；
- 核心更新不会覆盖已安装的插件版本，插件升级通过市场完成。

---

## 14. 已知缺口和不能假装的事

在开始一个插件任务前确认以下限制：

1. **`on_event`/`on_schedule`/`on_uninstall` 当前未接入自动调度**；使用 jobs 和显式入口。
2. **插件 iframe 不能 fetch/Socket；不能直接使用 transfer URL 下载/上传大文件**；Shell bridge 尚未暴露 transfer 打开/下载接口。大文件备份/恢复 UI 需要核心/Shell 扩展；不要伪造成功。
3. **没有 FTP 服务/虚拟用户/配额专用能力**；当前只有系统账号/组能力。FTP 服务配置属于核心能力缺口。
4. **容器/数据库提供者依赖宿主机客户端/守护进程**：Docker/Podman、mariadb/mysql/psql 必须存在；未安装返回 `UNSUPPORTED`。数据库真实执行/容器真实创建必须在有后端的测试环境验证。
5. **数据库/文件/备份凭据没有专用加密 Secret Store**；插件存储/任务参数明文，禁止存密码/密钥。
6. **高风险确认是 UI 契约**：除了递归删除 `confirm:true`、网络/防火墙事务 confirm/rollback 等显式机制，核心不会自动替插件弹出确认框。
7. **新官方核心插件不会自动预装**，除非核心把 ID 加入预装列表；业务管理插件通过市场安装。
8. **Windows 真实环境**：Wine 不能等价替代 Windows Server；跨平台声明要基于真实验证。
9. **不要直接修改核心 SDK/Host API**；能力不足时输出缺口报告，由核心侧评审/实现/发布。

---

## 15. 交付给下一位 Agent 的工作约定

- 只在本仓库 `nexpanel-plugins` 做插件源码、UI、文档、测试和市场元数据改动；核心仓库只作为参考。
- 开工前先读第 0、1、2、6、7、8 节；实现时查附录 B；语言细节查附录 A。
- 每个插件先在 README 写清楚：用途、权限、平台、提供者依赖、需要管理员配置的 roots/HTTP profile、已知限制。
- 每个功能至少有一个正常路径和错误/拒绝路径测试；不要以 `plugin dev` 的 mock 通过作为真实后端验证。
- 提交前运行第 11 节命令；把命令输出/未执行项写入交付说明。
- 如果能力缺口阻塞实现，停止并报告：缺失 capability/operation、所需参数/返回、风险、平台、安全边界、建议的核心原语；不要用不受控实现绕过。
- 如果任务包含发布：在没有受保护密钥时只准备记录草稿，不伪造 `.sig`；由维护者/CI 完成签名和合并。

---

## 附录 A — NexScript 语言参考

> 以下内容从核心仓库 `sdk/nexscript-language-spec.md` 复制，供本手册独立阅读；语法与编译器行为以核心当前实现为准。

### NexScript Language Specification (v1 draft)

NexScript is the development-time source language for NexPanel plugins. The
SDK compiler (`sdk/nexscript`, exposed as `tools/nxc` and
`nexpanel plugin build`) compiles it to the frozen NVM bytecode format in
`internal/plugin/nvm`. Target hosts never install the compiler: only the core
binary and `.nxp` plugin packages are deployed.

NexScript is deliberately small. It is not a general-purpose programming
language: there are no closures, structs, `for` loops, exceptions,
async/await, pointers, FFI, dynamic `eval`, threads or direct system calls.
All host access goes through `panel.*` calls and the core permission model.

#### Compilation pipeline

```text
source/*.nxs -> lexer -> parser -> AST -> static checks -> NVM Module
            -> nvm.Validate -> nvm.Encode -> module.nvm
```

* `nvm.Module` is the single in-memory representation; the NVM package owns
  encoding, decoding, verification and execution.
* Compilation is deterministic: the same sources produce the same constants,
  functions and bytecode.
* Every emitted instruction records a source-map entry `(function, pc, file,
  line)`. The file name is project-relative (for example `source/main.nxs`).
* Errors are reported as `file:line:col: message`.

#### Lexical structure

* Whitespace is ignored. Line comments start with `//`; block comments are
  `/* ... */`.
* Identifiers start with a Unicode letter or `_` and continue with letters,
  digits or `_`.
* Integer literals are decimal or hexadecimal (`0x2a`), 64-bit signed.
* String literals use double or single quotes and support `\n`, `\t`, `\r`,
  `\\`, `\"`, `\'`, `\0`, `\xHH`, `\uHHHH` and `\UHHHHHHHH`.
* Keywords: `import`, `export`, `fn`, `let`, `return`, `if`, `else`, `while`,
  `break`, `continue`, `true`, `false`, `null`. Keywords are not identifiers.
* Operators: `+ - * / % == != < <= > >= && || ! =`, delimiters
  `( ) { } [ ] , ; : .`, and `->`.

#### Grammar

```text
program      = { import | function } ;
import       = "import" ( dotted-ident | string ) [ ";" ] ;
function     = [ "export" ] "fn" ident "(" [ params ] ")" [ "->" type ] block ;
params       = param { "," param } [ "," ] ;
param        = ident [ ":" type ] ;
type         = ident { "." ident } { "[]" } ;

block        = "{" { statement } "}" ;
statement    = "let" ident [ ":" type ] "=" expr ";"     // create a scoped local
             | target "=" expr ";"                       // target = ident | index | field
             | "return" [ expr ] ";" ;
             | "if" "(" expr ")" block [ "else" ( if-statement | block ) ]
             | "while" "(" expr ")" block
             | "break" ";" | "continue" ";" | ";"         // empty statement
             | expr ";" ;                                // expression statement (normally a call)

expr         = or ;
or           = and { "||" and } ;
and          = equality { "&&" equality } ;
equality     = comparison { ( "==" | "!=" ) comparison } ;
comparison   = additive { ( "<" | "<=" | ">" | ">=" ) additive } ;
additive     = multiplicative { ( "+" | "-" ) multiplicative } ;
multiplicative = unary { ( "*" | "/" | "%" ) unary } ;
unary        = ( "!" | "-" | "+" ) unary | postfix ;
postfix      = primary { "(" [ args ] ")" | "[" expr "]" | "." ident } ;
args         = expr { "," expr } [ "," ] ;
primary      = int | string | "true" | "false" | "null" | ident
             | "(" expr ")"
             | "[" [ expr { "," expr } [ "," ] ] "]"
             | "{" [ map-entry { "," map-entry } [ "," ] ] "}" ;
map-entry    = ( string | ident ) ":" expr ;
```

##### Imports

`import` may appear at top level and must name a host namespace under
`panel.*` (for example `import panel.core` or `import panel.storage.put`).
Imports are declarations only: they contribute no runtime code and carry no
privileges. Any `panel.*` host call still requires a capability declaration in
`plugin.json` and administrator approval. Imports outside the `panel.*`
namespace are rejected by the compiler.

##### Functions and entrypoints

* `export fn` is exported in the NVM module and may be referenced by
  `plugin.json` entrypoints. Non-exported functions are internal.
* Function names must be unique across all `source/*.nxs` files. Function
  calls may refer to functions declared later or in another file.
* Parameter names must be unique within a function. Types are checked only for
  basic duplicate/known-name purposes; values are dynamically typed in NVM.
* A function that reaches the end implicitly returns `null`. Every compiled
  function ends with `RET`.
* Calling convention used by the core dispatcher and the dev host:
  * `argc == 0`: no arguments (for example dashboard's `get_dashboard()`).
  * `argc == 1`: the request `args` map is passed as the single argument.
  * `argc == 2`: used by an `api` dispatcher — `(method string, args map)`.
* The host context (plugin id, user, request id, permissions) is injected by
  the core runtime and is never passed by the plugin. Plugin code cannot forge
  it.

##### Locals and assignment

* `let x = expr;` creates a new local in the current block scope. Shadowing an
  outer scope is allowed; declaring the same name twice in one scope is an
  error. A `let` initializer is evaluated before the name becomes visible.
* `x = expr;` updates a visible local.
* `container[index] = value;` and `container.field = value;` update a list or
  map held in a local variable. The base must be a local variable.
* Undefined locals, functions, duplicate parameters/functions and
  `break`/`continue` outside a loop are compile errors.

##### Expressions and operators

* Integer arithmetic: `+ - * / %`, unary `-`. Division/modulo by zero raises a
  runtime VM error.
* `+` is integer addition when both operands are statically known integers and
  string concatenation when either operand is statically known to be a
  string. Unknown/dynamic operands compile to `ADD`, which accepts int+int or
  string+string at runtime. List/map concatenation does not exist and is a
  compile error when known statically.
* Comparisons: `== != < <= > >=`; equality is structural for lists/maps.
* Logical `&&` and `||` short-circuit. They compile to conditional jumps and
  evaluate to a boolean (`false`/`true` respectively) only when the short
  circuit is taken; otherwise the value of the right operand is produced.
* `!` converts truthiness to boolean; `-` negates an integer.
* List literals construct a fixed-length list with `LIST_NEW`. A list's length
  cannot change: there is no append/push opcode in NVM v1. Use index assignment
  to update elements and allocate a fixed number of elements with `null` as
  placeholders when you need a small table.
* Map literals construct a map with `MAP_NEW`; keys must be string literals or
  identifiers (treated as string keys). Duplicate keys are allowed and the
  last value wins at runtime.
* `a[b]` indexes a list with an integer or a map with a string; a missing map
  key yields `null`. `a.b` is sugar for `a["b"]`.
* Strings are Unicode scalar sequences for indexing and `len`; string `+`
  concatenates. `len(x)` supports strings, bytes, lists and maps.

##### Calls

* Callee paths beginning with `panel.` compile to `CALL_HOST` with the dotted
  name. The known host calls and their fixed arities are:

  | host call | arity |
  |---|---|
  | `panel.core.invoke(capability, operation, args)` | 3 |
  | `panel.storage.get(namespace, key)` | 2 |
  | `panel.storage.put(namespace, key, value)` | 3 |
  | `panel.storage.delete(namespace, key)` | 2 |
  | `panel.jobs.enqueue(handler, args, schedule)` | 3 |
  | `panel.events.publish(topic, payload)` | 2 |
  | `panel.logs.write(level, message, fields)` | 3 |
  | `panel.http.request(profile, request)` | 2 |

  Unknown `panel.*` calls are accepted by the compiler so the SDK can evolve
  ahead of the schema, but `nexpanel plugin build/test/validate` reject host
  call names that are absent from `sdk/host-api.schema.json`. For
  `panel.core.invoke`, the SDK quality gate requires literal string
  capability/operation arguments so the used capability can be checked against
  `plugin.json`.
* Other calls must name a function declared in the project. Calls to
  non-exported functions compile to `CALL` with the function index. Arity must
  match exactly. `len(x)` is a compiler builtin that emits `LEN`.
* Call targets with dots that are not `panel.*` (for example `obj.method()`)
  are not supported; use an explicit function call on extracted values.

#### Types

Type annotations are optional and advisory. The compiler uses them, together
with simple literal inference, to choose `ADD` versus `CONCAT`. Recognized
primitive spellings are `int`, `string`, `bool`, `list`/`array`,
`map`/`object`; any other name (for example `Result`, `RequestContext`) is
treated as dynamic/unknown. No struct types or generics exist. Runtime host
API validation is authoritative for argument shapes.

#### Source maps and errors

* Every instruction emitted for a function has a source-map entry. The file is
  the project-relative `.nxs` path and the line is the statement/expression
  line that produced the instruction.
* Lexer, parser and static-check errors include file, line and column.
* `nexscript.FormatError(err)` renders an error as a single line.
* Runtime VM errors report the function/PC; consumers can map the PC back to
  source using the module source map.

#### Public Go API

```go
func Compile(src []byte, filename string) (*nvm.Module, error)
func CompileFile(path string) (*nvm.Module, error)
func CompileSources(sources []Source) (*Result, error) // multi-file; exposes HostCalls/Capabilities

type Source struct { Name string; Content []byte }
type Result struct {
    Module       *nvm.Module
    HostCalls    []HostCall
    Capabilities []string
    Functions    []string
}
func FormatError(err error) string
```

Encoding and verification are owned by the NVM package:

```go
raw, err := nvm.Encode(mod)
mod, err = nvm.Decode(raw)
err = nvm.Validate(mod)
```

#### Example

```text
import panel.core

// One args map for entrypoints that accept arguments.
export fn get_dashboard() -> Result {
    let info = panel.core.invoke("system.info.read", "identity", {});
    let metrics = panel.core.invoke("system.metrics.read", "metrics", {});
    let tasks = panel.core.invoke("tasks.read", "list", {"limit": 5});
    return {"identity": info, "metrics": metrics, "tasks": tasks};
}

// A helper that reads a list returned by a capability. NVM v1 lists have a
// fixed length; update elements by index instead of appending.
export fn first_task_name(args: map) -> string {
    let tasks = panel.core.invoke("tasks.read", "list", {"limit": 5});
    if (len(tasks) == 0) {
        return "";
    }
    let task = tasks[0];
    return task.name;
}
```

`panel.core.invoke` capability strings must be literals so the SDK can verify
that each used capability is declared in `plugin.json`.

#### Limits

Compilation enforces NVM structural limits (constants, locals, function count,
code size) and the NVM verifier enforces instruction encoding, jump targets,
stack depth and call/return structure. Runtime limits (fuel, memory, timeout,
output size) are applied by the core VM, not by the compiler.

## 附录 B — Host API 操作参考

本附录由核心仓库 `sdk/host-api.schema.json`（Host API v1）生成，覆盖全部 61 个 capability、134 个 operation。参数中带 `?` 的字段为可选；未列出的字段必须省略（`additionalProperties: false`）。`例` 可直接作为调用参数模板；返回字段以实际核心版本/平台响应为准。

### `system.info.read`

Panel version, host name, operating system and kernel identity.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `identity()` — Return panel, OS and host identity.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.capabilities.read`

Return the OS adapter capability report, including supported backends and reasons for unsupported operations.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list()` — Return the system capability report.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.metrics.read`

CPU, memory, load, disk and network summary metrics.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `metrics()` — Return the current metrics snapshot.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.disk.read`

List mounted disks and their capacity and usage through the OS adapter.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list()` — List mounted disks with total, used and available bytes.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.process.read`

Read the process table through the OS adapter.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list({query?: string, limit?: integer})` — List processes, optionally filtered by query.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{"limit": 50, "query": ""}`

### `system.process.signal`

Send a controlled signal to a process.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `signal({pid: integer, signal: string})` — Send a signal (for example TERM or KILL) to a PID.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `OS_OPERATION_FAILED`
  - 例：`{"pid": 1234, "signal": "TERM"}`

### `system.service.read`

Read services managed by the platform service manager.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list()` — List known services and their state.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.service.control`

Start, stop, restart or reload a service.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `control({name: string, action: string})` — Apply an action to a named service.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"action": "restart", "name": "nginx"}`

### `system.network.read`

Network interfaces and routing table.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `interfaces()` — List network interfaces and addresses.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `routes()` — List the routing table.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.network.apply`

Apply a validated network plan with transaction, confirmation and automatic rollback on connectivity loss.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`。

- `apply({plan: {}})` — Apply a network change plan atomically and return the pending operation_id.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"plan": {}}`
- `confirm({operation_id: string})` — Confirm a pending network operation by operation_id, committing the change before the automatic rollback deadline.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"operation_id": "network.apply:eth0:1"}`
- `rollback({operation_id: string})` — Roll back a pending network operation by operation_id, restoring the saved interface and route snapshot.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"operation_id": "network.apply:eth0:1"}`

### `system.firewall.read`

Read the firewall status and rule summary.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `status()` — Return firewall backend status and rules.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.firewall.apply`

Apply a validated firewall rule set with transaction and confirmation.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`。

- `apply({rules: array<any>})` — Apply the supplied rule set atomically and return the pending operation_id.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"rules": []}`
- `confirm({operation_id: string})` — Confirm a pending firewall operation by operation_id, committing the rules before the automatic rollback deadline.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"operation_id": "firewall.apply:ufw:1"}`
- `rollback({operation_id: string})` — Roll back a pending firewall operation by operation_id, restoring the saved rules and enabled status.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"operation_id": "firewall.apply:ufw:1"}`

### `system.scheduler.read`

List scheduled tasks managed by cron or the platform scheduler.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list()` — List scheduled tasks with id, name, schedule, command and manager.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.scheduler.apply`

Create or replace a scheduled task through the OS adapter. Changes affect the host scheduler and require explicit administrator approval.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `apply({task: {}})` — Create or update a task identified by task.id. The adapter validates the task before the scheduler is changed.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"task": {"command": "/usr/local/bin/cleanup", "enabled": true, "id": "cleanup", "manager": "cron", "name": "Daily cache cleanup", "schedule": "0 2 * * *"}}`

### `package.query`

Look up a package in the platform package manager.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `query({name: string})` — Query a package by name.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `UNSUPPORTED`
  - 例：`{"name": "nginx"}`
- `managers()` — List detected package managers and their executable paths.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `package.install`

Install a package through the platform package manager.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `install({name: string})` — Install a package by name.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"name": "nginx"}`

### `filesystem.list`

List entries of a directory under an administrator-approved root.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list({path: string})` — List a directory.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `OS_OPERATION_FAILED`
  - 例：`{"path": "/"}`

### `filesystem.stat`

Return metadata for a path under an administrator-approved root.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `stat({path: string})` — Return file or directory metadata for a path.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `OS_OPERATION_FAILED`
  - 例：`{"path": "/etc/hostname"}`

### `filesystem.read`

Read a bounded range of a file under an approved root.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `read({path: string, offset?: integer, length?: integer})` — Read a file range.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `REQUEST_TOO_LARGE`
  - 例：`{"length": 4096, "offset": 0, "path": "/etc/hostname"}`

### `filesystem.write`

Write bounded file content under an approved root. Content is Base64 encoded in the argument.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `write({path: string, mode?: integer, data_base64: string})` — Write data to a file.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"data_base64": "aGVsbG8=", "mode": 420, "path": "/tmp/example.txt"}`

### `filesystem.mkdir`

Create a directory under an approved root.

风险：**medium**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `mkdir({path: string, mode?: integer})` — Create a directory.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `CONFLICT`, `OS_OPERATION_FAILED`
  - 例：`{"mode": 493, "path": "/tmp/newdir"}`

### `filesystem.delete`

Delete a file or directory under an approved root.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `delete({path: string, recursive?: boolean})` — Delete a file, optionally recursively for directories.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `OS_OPERATION_FAILED`
  - 例：`{"path": "/tmp/example.txt", "recursive": false}`

### `filesystem.rename`

Rename or move a file or directory under approved roots.

风险：**medium**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `rename({old_path: string, new_path: string})` — Rename old_path to new_path.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `CONFLICT`, `OS_OPERATION_FAILED`
  - 例：`{"new_path": "/tmp/b.txt", "old_path": "/tmp/a.txt"}`

### `filesystem.permissions.read`

Read the portable mode, owner and group of a path under an approved root.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `read({path: string})` — Return the mode, owner and group of a path.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"path": "/etc/hostname"}`

### `filesystem.permissions.write`

Change the mode, owner and/or group of a path under an approved root. At least one of mode, owner or group is required.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `write({path: string, mode?: string, owner?: string, group?: string})` — Update the mode, owner and/or group of a path, leaving omitted fields unchanged.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"group": "root", "mode": "0644", "owner": "root", "path": "/tmp/example.txt"}`

### `filesystem.acl.read`

Read the access-control entries of a path under an approved root.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `read({path: string})` — Return the ACL entries for a path.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"path": "/etc/hostname"}`

### `filesystem.acl.write`

Replace the access-control entries of a path under an approved root. On Linux ACL changes require getfacl/setfacl support; Windows uses native allow/deny ACEs.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `write({path: string, entries: array<{principal: string, type?: string, permissions: string, inherited?: boolean}>})` — Replace the ACL entries for a path. An empty list clears explicit entries.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"entries": [{"permissions": "rwx", "principal": "u:alice", "type": "allow"}, {"permissions": "r-x", "principal": "g:devs", "type": "allow"}], "path": "/etc/hostname"}`

### `tasks.read`

List tasks, read one task and read its logs.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list({limit?: integer})` — List tasks.
  - 返回：`list`；错误：`CAPABILITY_DENIED`
  - 例：`{"limit": 20}`
- `get({id: string})` — Read one task.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `NOT_FOUND`
  - 例：`{"id": "job-..."}`
- `logs({id: string, offset?: integer, limit?: integer})` — Read a bounded page of task logs.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `NOT_FOUND`, `REQUEST_TOO_LARGE`
  - 例：`{"id": "job-...", "limit": 200, "offset": 0}`

### `tasks.cancel`

Request cancellation of a running or queued task.

风险：**medium**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `cancel({id: string})` — Cancel a task by id.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `NOT_FOUND`, `CONFLICT`
  - 例：`{"id": "job-..."}`

### `logs.read`

Read bounded page of panel or plugin logs.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list({source?: string, level?: string, query?: string, limit?: integer})` — List log sources or recent log entries.
  - 返回：`list`；错误：`CAPABILITY_DENIED`
  - 例：`{"level": "warn", "limit": 100, "source": "panel"}`
- `read({source?: string, id?: string, offset?: integer, limit?: integer})` — Read a bounded page of log entries.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `NOT_FOUND`
  - 例：`{"limit": 200, "offset": 0, "source": "panel"}`

### `market.read`

List market sources, cached plugins and refresh status.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `sources()` — List configured market sources.
  - 返回：`list`；错误：`CAPABILITY_DENIED`
  - 例：`{}`
- `plugins()` — List cached market plugin records.
  - 返回：`list`；错误：`CAPABILITY_DENIED`
  - 例：`{}`
- `status()` — Read market refresh status.
  - 返回：`map`；错误：`CAPABILITY_DENIED`
  - 例：`{}`

### `market.manage`

Add or remove a market source.

风险：**medium**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `add_source({source: {}})` — Add a market source.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `CONFLICT`
  - 例：`{"source": {}}`
- `remove_source({id: string})` — Remove a market source by id.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `NOT_FOUND`
  - 例：`{"id": "official"}`

### `market.refresh`

Refresh cached market indexes and signatures.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `refresh({source_id?: string})` — Refresh all markets or one source.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `DOWNLOAD_FAILED`, `PLUGIN_SIGNATURE_INVALID`
  - 例：`{"source_id": "official"}`

### `plugin.install`

Install a plugin from a market source with signature and manifest verification.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `install({plugin_id: string, version?: string, approve_capabilities?: array<any>})` — Install a plugin version.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `CHECKSUM_MISMATCH`, `PLUGIN_SIGNATURE_INVALID`, `PLUGIN_INCOMPATIBLE`, `CONFLICT`
  - 例：`{"plugin_id": "web.nginx-manager", "version": "1.0.0"}`

### `plugin.update`

Switch a plugin to another installed version or roll back to the previous version.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `update({plugin_id: string, version?: string})` — Update a plugin to a version.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `NOT_FOUND`, `PLUGIN_SIGNATURE_INVALID`, `CONFLICT`
  - 例：`{"plugin_id": "web.nginx-manager", "version": "1.2.0"}`
- `rollback({plugin_id: string})` — Roll a plugin back to its previous version.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `NOT_FOUND`, `ROLLBACK_FAILED`
  - 例：`{"plugin_id": "web.nginx-manager"}`
- `enable({plugin_id: string})` — Enable an installed plugin.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `NOT_FOUND`, `CONFLICT`
  - 例：`{"plugin_id": "web.nginx-manager"}`
- `disable({plugin_id: string})` — Disable an installed plugin.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `NOT_FOUND`, `CONFLICT`
  - 例：`{"plugin_id": "web.nginx-manager"}`

### `plugin.read`

List installed plugins and read one plugin record.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list()` — List installed plugins.
  - 返回：`list`；错误：`CAPABILITY_DENIED`
  - 例：`{}`
- `get({id: string})` — Read one installed plugin.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `NOT_FOUND`
  - 例：`{"id": "web.nginx-manager"}`

### `update.read`

Check whether a signed panel update is available.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `check()` — Return current update availability.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `DOWNLOAD_FAILED`
  - 例：`{}`

### `update.apply`

Download, verify, stage and apply a signed panel update with rollback on failure.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `apply({version: string})` — Apply a panel version.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `CHECKSUM_MISMATCH`, `UPDATE_FAILED`, `CONFLICT`
  - 例：`{"version": "1.2.0"}`

### `container.runtime`

Low-level Docker/Podman runtime operations used by container service provider plugins: container lifecycle, image, volume and network management. Still requires administrator approval when requested by a non-provider plugin.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `status()` — Return container runtime availability and backend status.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `list({all?: boolean, limit?: integer})` — List containers with id, name, image, state, status and ports.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"all": true, "limit": 50}`
- `inspect({id: string})` — Inspect one container by id or name.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"id": "web"}`
- `logs({id: string, tail?: integer, timestamps?: boolean})` — Read bounded container logs by id or name, optionally bounded by tail lines and timestamps.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"id": "web", "tail": 100, "timestamps": false}`
- `images()` — List local container images.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `volumes()` — List container volumes.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `networks()` — List container networks.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `start({id: string})` — Start a stopped container.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"id": "web"}`
- `stop({id: string, timeout?: integer})` — Stop a running container.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"id": "web", "timeout": 10}`
- `restart({id: string, timeout?: integer})` — Restart a container.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"id": "web", "timeout": 10}`
- `kill({id: string, timeout?: integer})` — Kill a container immediately.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"id": "web", "timeout": 5}`
- `remove({id: string, force?: boolean, volumes?: boolean})` — Remove a container.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"force": false, "id": "web", "volumes": false}`
- `image_pull({name: string, force?: boolean})` — Pull a container image by name.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"force": false, "name": "nginx:latest"}`
- `image_remove({name: string, force?: boolean})` — Remove a local container image by name.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"force": false, "name": "nginx:latest"}`
- `volume_create({name: string})` — Create a named container volume.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"name": "web-data"}`
- `volume_remove({name: string})` — Remove a named container volume.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"name": "web-data"}`
- `network_create({name: string})` — Create a named container network.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"name": "backend"}`
- `network_remove({name: string})` — Remove a named container network.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"name": "backend"}`
- `create({image: string, name?: string, command?: array<string>, env?: {}, ports?: array<{host: integer, container: integer, protocol?: string}>, volumes?: array<{source: string, target: string, read_only?: boolean}>, labels?: {}, network?: string, restart?: string, privileged?: boolean, memory_limit_mb?: integer, cpus?: number, hostname?: string, user?: string, working_dir?: string})` — Create a container without starting it.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"image": "nginx:latest", "name": "web", "ports": [{"container": 80, "host": 8080, "protocol": "tcp"}], "restart": "unless-stopped", "volumes": [{"read_only": false, "source": "web-data", "target": "/usr/share/nginx/html"}]}`
- `run({image: string, name?: string, command?: array<string>, env?: {}, ports?: array<{host: integer, container: integer, protocol?: string}>, volumes?: array<{source: string, target: string, read_only?: boolean}>, labels?: {}, network?: string, restart?: string, privileged?: boolean, memory_limit_mb?: integer, cpus?: number, hostname?: string, user?: string, working_dir?: string})` — Create and start a container.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"image": "nginx:latest", "name": "web", "ports": [{"container": 80, "host": 8080, "protocol": "tcp"}], "restart": "unless-stopped", "volumes": [{"read_only": false, "source": "web-data", "target": "/usr/share/nginx/html"}]}`

### `database.client`

Low-level database engine detection and connection-based client operations used by database service provider plugins. Queries and results are bounded and credentials are never logged or returned.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `engines()` — Detect locally available database client engines (mysql/mariadb, postgres).
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `databases({connection: {engine: string, host?: string, port?: integer, user?: string, password?: string, database?: string, socket?: string, ssl_mode?: string}})` — List databases available through a connection.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"connection": {"engine": "mysql", "host": "127.0.0.1", "password": "<redacted>", "port": 3306, "user": "root"}}`
- `tables({connection: {engine: string, host?: string, port?: integer, user?: string, password?: string, database?: string, socket?: string, ssl_mode?: string}, database?: string})` — List tables in a database through a connection.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"connection": {"database": "app", "engine": "mysql", "host": "127.0.0.1", "password": "<redacted>", "port": 3306, "user": "root"}, "database": "app"}`
- `users({connection: {engine: string, host?: string, port?: integer, user?: string, password?: string, database?: string, socket?: string, ssl_mode?: string}})` — List database account names through a connection.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"connection": {"engine": "mysql", "host": "127.0.0.1", "password": "<redacted>", "port": 3306, "user": "root"}}`
- `execute({connection: {engine: string, host?: string, port?: integer, user?: string, password?: string, database?: string, socket?: string, ssl_mode?: string}, sql: string})` — Execute one bounded SQL statement through a connection; results are bounded and never include credentials.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"connection": {"database": "app", "engine": "mysql", "host": "127.0.0.1", "password": "<redacted>", "port": 3306, "user": "root"}, "sql": "SELECT id, name FROM users LIMIT 10"}`

### `system.account.read`

List local OS users and groups through the OS adapter.

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `users()` — List local OS users with uid, gid, home, shell and group membership.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `groups()` — List local OS groups with gid and member names.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.account.write`

Create, update, delete, lock or unlock local OS users and create, delete or change local group membership through the OS adapter.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `user_apply({change: {action: enum(create, update, delete, set_password, add_group, remove_group, lock, unlock), username: string, uid?: string, gid?: string, home?: string, shell?: string, groups?: array<string>, password?: string, remove_home?: boolean, system?: boolean}})` — Apply a structured user change (create, update, delete, set_password, add_group, remove_group, lock or unlock).
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `CONFLICT`, `OS_OPERATION_FAILED`
  - 例：`{"change": {"action": "create", "home": "/home/deploy", "password": "<redacted>", "shell": "/bin/bash", "username": "deploy"}}`
- `group_apply({change: {action: enum(create, delete, add_member, remove_member), name: string, gid?: string, member?: string, system?: boolean}})` — Apply a structured group change (create, delete, add_member or remove_member).
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `CONFLICT`, `OS_OPERATION_FAILED`
  - 例：`{"change": {"action": "create", "name": "deployers"}}`

### `filesystem.stream`

Open owner-bound file handles and read or write bounded base64 chunks for large-file plugins. Handles expire and are bound to the owning plugin.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `open_read({path: string})` — Open a bounded read handle for a file and return its stream_id.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"path": "/var/backups/site.tar.gz"}`
- `read({stream_id: string, max_bytes?: integer})` — Read the next bounded base64 chunk from an open stream; returns data and eof.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"max_bytes": 65536, "stream_id": "stream-1"}`
- `open_write({path: string, mode?: string})` — Open an owner-bound write handle for a file and return its stream_id.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"mode": "0640", "path": "/var/backups/site.tar.gz"}`
- `write({stream_id: string, data_base64: string})` — Write one bounded base64 chunk to an open stream.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"data_base64": "aGVsbG8=", "stream_id": "stream-1"}`
- `close({stream_id: string})` — Close an open stream handle and release its owner binding.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"stream_id": "stream-1"}`

### `filesystem.archive`

Create or extract tar, tar.gz and zip archives by streaming entries; traversal and symlink escapes are rejected.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `create({paths: array<string>, destination: string, format?: enum(tar, tar.gz, zip)})` — Create an archive by streaming the given source paths into the destination file.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"destination": "/var/backups/site.tar.gz", "format": "tar.gz", "paths": ["/var/www/site"]}`
- `extract({archive: string, destination: string, format?: enum(tar, tar.gz, zip)})` — Extract an archive into a destination directory, rejecting traversal and symlink escapes.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"archive": "/var/backups/site.tar.gz", "destination": "/var/www/site", "format": "tar.gz"}`

### `filesystem.copy`

Copy a file or directory tree on the server, rejecting path traversal.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `copy({source: string, destination: string, recursive?: boolean, overwrite?: boolean})` — Copy a file or directory tree on the server, rejecting path traversal.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"destination": "/var/www/site.bak", "overwrite": false, "recursive": true, "source": "/var/www/site"}`

### `filesystem.hash`

Compute a streaming cryptographic hash of a file (sha256 default or sha512).

风险：**low**；需要确认：`false`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `hash({path: string, algorithm?: enum(sha256, sha512)})` — Compute a streaming cryptographic hash of a file (sha256 default or sha512).
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"algorithm": "sha256", "path": "/var/backups/site.tar.gz"}`

### `filesystem.transfer`

Create short-lived HMAC-signed URLs for large downloads and one-time size-limited uploads served at /api/v1/transfers/{token}. Token URLs are bearer secrets and are redacted from access logs.

风险：**high**；需要确认：`true`；Provider capability：`false`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `create_download({path: string, expires_in_seconds?: integer})` — Create a short-lived HMAC-signed GET URL for downloading a file.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"expires_in_seconds": 300, "path": "/var/backups/site.tar.gz"}`
- `create_upload({path: string, overwrite?: boolean, mode?: string, expires_in_seconds?: integer, max_bytes?: integer})` — Create a short-lived HMAC-signed one-time PUT URL for uploading a file with an optional max size.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"expires_in_seconds": 300, "max_bytes": 104857600, "mode": "0640", "overwrite": false, "path": "/var/backups/upload.tar.gz"}`

### `container.read`

Plugin-provided service capability: read container runtime status, containers, logs, images, volumes and networks, backed by core container.runtime.

风险：**low**；需要确认：`false`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `status()` — Return container runtime availability and backend status.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `list({all?: boolean, limit?: integer})` — List containers with id, name, image, state, status and ports.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"all": true, "limit": 50}`
- `inspect({id: string})` — Inspect one container by id or name.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"id": "web"}`
- `logs({id: string, tail?: integer, timestamps?: boolean})` — Read bounded container logs by id or name, optionally bounded by tail lines and timestamps.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"id": "web", "tail": 100, "timestamps": false}`
- `images()` — List local container images.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `volumes()` — List container volumes.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `networks()` — List container networks.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `container.control`

Plugin-provided service capability: start, stop, restart, kill or remove containers and manage images, volumes and networks, backed by core container.runtime.

风险：**high**；需要确认：`true`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `start({id: string})` — Start a stopped container.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"id": "web"}`
- `stop({id: string, timeout?: integer})` — Stop a running container.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"id": "web", "timeout": 10}`
- `restart({id: string, timeout?: integer})` — Restart a container.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"id": "web", "timeout": 10}`
- `kill({id: string, timeout?: integer})` — Kill a container immediately.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"id": "web", "timeout": 5}`
- `remove({id: string, force?: boolean, volumes?: boolean})` — Remove a container.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"force": false, "id": "web", "volumes": false}`
- `image_pull({name: string, force?: boolean})` — Pull a container image by name.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"force": false, "name": "nginx:latest"}`
- `image_remove({name: string, force?: boolean})` — Remove a local container image by name.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"force": false, "name": "nginx:latest"}`
- `volume_create({name: string})` — Create a named container volume.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"name": "web-data"}`
- `volume_remove({name: string})` — Remove a named container volume.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"name": "web-data"}`
- `network_create({name: string})` — Create a named container network.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"name": "backend"}`
- `network_remove({name: string})` — Remove a named container network.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"name": "backend"}`

### `container.create`

Plugin-provided service capability: create or run containers with image, ports, volumes, environment and resource limits, backed by core container.runtime.

风险：**high**；需要确认：`true`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `create({image: string, name?: string, command?: array<string>, env?: {}, ports?: array<{host: integer, container: integer, protocol?: string}>, volumes?: array<{source: string, target: string, read_only?: boolean}>, labels?: {}, network?: string, restart?: string, privileged?: boolean, memory_limit_mb?: integer, cpus?: number, hostname?: string, user?: string, working_dir?: string})` — Create a container without starting it.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"image": "nginx:latest", "name": "web", "ports": [{"container": 80, "host": 8080, "protocol": "tcp"}], "restart": "unless-stopped", "volumes": [{"read_only": false, "source": "web-data", "target": "/usr/share/nginx/html"}]}`
- `run({image: string, name?: string, command?: array<string>, env?: {}, ports?: array<{host: integer, container: integer, protocol?: string}>, volumes?: array<{source: string, target: string, read_only?: boolean}>, labels?: {}, network?: string, restart?: string, privileged?: boolean, memory_limit_mb?: integer, cpus?: number, hostname?: string, user?: string, working_dir?: string})` — Create and start a container.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"image": "nginx:latest", "name": "web", "ports": [{"container": 80, "host": 8080, "protocol": "tcp"}], "restart": "unless-stopped", "volumes": [{"read_only": false, "source": "web-data", "target": "/usr/share/nginx/html"}]}`

### `database.read`

Plugin-provided service capability: list engines, databases, tables and users through core database.client.

风险：**low**；需要确认：`false`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `engines()` — Detect locally available database client engines (mysql/mariadb, postgres).
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`
- `databases({connection: {engine: string, host?: string, port?: integer, user?: string, password?: string, database?: string, socket?: string, ssl_mode?: string}})` — List databases available through a connection.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"connection": {"engine": "mysql", "host": "127.0.0.1", "password": "<redacted>", "port": 3306, "user": "root"}}`
- `tables({connection: {engine: string, host?: string, port?: integer, user?: string, password?: string, database?: string, socket?: string, ssl_mode?: string}, database?: string})` — List tables in a database through a connection.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"connection": {"database": "app", "engine": "mysql", "host": "127.0.0.1", "password": "<redacted>", "port": 3306, "user": "root"}, "database": "app"}`
- `users({connection: {engine: string, host?: string, port?: integer, user?: string, password?: string, database?: string, socket?: string, ssl_mode?: string}})` — List database account names through a connection.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"connection": {"engine": "mysql", "host": "127.0.0.1", "password": "<redacted>", "port": 3306, "user": "root"}}`

### `database.manage`

Plugin-provided service capability: execute bounded SQL statements through core database.client.

风险：**high**；需要确认：`true`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `execute({connection: {engine: string, host?: string, port?: integer, user?: string, password?: string, database?: string, socket?: string, ssl_mode?: string}, sql: string})` — Execute one bounded SQL statement through a connection; results are bounded and never include credentials.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"connection": {"database": "app", "engine": "mysql", "host": "127.0.0.1", "password": "<redacted>", "port": 3306, "user": "root"}, "sql": "SELECT id, name FROM users LIMIT 10"}`

### `system.user.read`

Plugin-provided service capability: list local OS users through core system.account.read.

风险：**low**；需要确认：`false`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list()` — List local OS users with uid, gid, home, shell and group membership.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.user.write`

Plugin-provided service capability: apply a structured local user change through core system.account.write.

风险：**high**；需要确认：`true`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `apply({change: {action: enum(create, update, delete, set_password, add_group, remove_group, lock, unlock), username: string, uid?: string, gid?: string, home?: string, shell?: string, groups?: array<string>, password?: string, remove_home?: boolean, system?: boolean}})` — Apply a structured user change (create, update, delete, set_password, add_group, remove_group, lock or unlock).
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `CONFLICT`, `OS_OPERATION_FAILED`
  - 例：`{"change": {"action": "create", "home": "/home/deploy", "password": "<redacted>", "shell": "/bin/bash", "username": "deploy"}}`

### `system.group.read`

Plugin-provided service capability: list local OS groups through core system.account.read.

风险：**low**；需要确认：`false`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `list()` — List local OS groups with gid and member names.
  - 返回：`list`；错误：`CAPABILITY_DENIED`, `UNSUPPORTED`
  - 例：`{}`

### `system.group.write`

Plugin-provided service capability: apply a structured local group change through core system.account.write.

风险：**high**；需要确认：`true`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `apply({change: {action: enum(create, delete, add_member, remove_member), name: string, gid?: string, member?: string, system?: boolean}})` — Apply a structured group change (create, delete, add_member or remove_member).
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `CONFLICT`, `OS_OPERATION_FAILED`
  - 例：`{"change": {"action": "create", "name": "deployers"}}`

### `backup.stream`

Plugin-provided service capability: open, read, write and close chunked backup streams through core filesystem.stream.

风险：**high**；需要确认：`true`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `open_read({path: string})` — Open a bounded read handle for a file and return its stream_id.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"path": "/var/backups/site.tar.gz"}`
- `read({stream_id: string, max_bytes?: integer})` — Read the next bounded base64 chunk from an open stream; returns data and eof.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"max_bytes": 65536, "stream_id": "stream-1"}`
- `close({stream_id: string})` — Close an open stream handle and release its owner binding.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`
  - 例：`{"stream_id": "stream-1"}`
- `open_write({path: string, mode?: string})` — Open an owner-bound write handle for a file and return its stream_id.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"mode": "0640", "path": "/var/backups/site.tar.gz"}`
- `write({stream_id: string, data_base64: string})` — Write one bounded base64 chunk to an open stream.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"data_base64": "aGVsbG8=", "stream_id": "stream-1"}`

### `backup.archive`

Plugin-provided service capability: create and extract backup archives through core filesystem.archive.

风险：**high**；需要确认：`true`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `create({paths: array<string>, destination: string, format?: enum(tar, tar.gz, zip)})` — Create an archive by streaming the given source paths into the destination file.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"destination": "/var/backups/site.tar.gz", "format": "tar.gz", "paths": ["/var/www/site"]}`
- `extract({archive: string, destination: string, format?: enum(tar, tar.gz, zip)})` — Extract an archive into a destination directory, rejecting traversal and symlink escapes.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"archive": "/var/backups/site.tar.gz", "destination": "/var/www/site", "format": "tar.gz"}`

### `backup.transfer`

Plugin-provided service capability: create signed backup download and one-time upload URLs through core filesystem.transfer.

风险：**high**；需要确认：`true`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `create_download({path: string, expires_in_seconds?: integer})` — Create a short-lived HMAC-signed GET URL for downloading a file.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"expires_in_seconds": 300, "path": "/var/backups/site.tar.gz"}`
- `create_upload({path: string, overwrite?: boolean, mode?: string, expires_in_seconds?: integer, max_bytes?: integer})` — Create a short-lived HMAC-signed one-time PUT URL for uploading a file with an optional max size.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"expires_in_seconds": 300, "max_bytes": 104857600, "mode": "0640", "overwrite": false, "path": "/var/backups/upload.tar.gz"}`

### `backup.copy`

Plugin-provided service capability: copy backup files or trees through core filesystem.copy.

风险：**high**；需要确认：`true`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `copy({source: string, destination: string, recursive?: boolean, overwrite?: boolean})` — Copy a file or directory tree on the server, rejecting path traversal.
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `REQUEST_TOO_LARGE`, `OS_OPERATION_FAILED`
  - 例：`{"destination": "/var/www/site.bak", "overwrite": false, "recursive": true, "source": "/var/www/site"}`

### `backup.hash`

Plugin-provided service capability: hash backup files through core filesystem.hash.

风险：**low**；需要确认：`false`；Provider capability：`true`；平台：`linux/amd64`, `linux/arm64`, `windows/amd64`。

- `hash({path: string, algorithm?: enum(sha256, sha512)})` — Compute a streaming cryptographic hash of a file (sha256 default or sha512).
  - 返回：`map`；错误：`CAPABILITY_DENIED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNSUPPORTED`, `OS_OPERATION_FAILED`
  - 例：`{"algorithm": "sha256", "path": "/var/backups/site.tar.gz"}`
