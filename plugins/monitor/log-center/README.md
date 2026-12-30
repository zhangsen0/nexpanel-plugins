# 日志中心（monitor.log-center）

优先通过核心 `logs.read` 查看面板日志；当核心未实现该能力或未授权时，优雅降级为管理员授权目录内的日志文件浏览与分段读取。

## 使用的能力

- `logs.read`（list / read）— 参数严格限定为 Schema 定义的 `source/level/query/limit` 与 `source/id/offset/limit`；
- `filesystem.list`（list）、`filesystem.stat`（stat）、`filesystem.read`（read，offset/length）— 仅限插件被授权的 file roots。

## 功能

- **面板日志**：来源、级别、查询关键词、limit（1–200）表单；有界分页结果；条目详情通过 `logs.read:read` 读取；
- **降级提示**：当 `logs.read` 返回 `UNSUPPORTED` / 未实现时显示醒目横幅，明确「无法查看核心审计日志或其它插件日志」，并引导使用授权目录文件浏览；`CAPABILITY_DENIED`（未授权）显示错误原因，不冒充成功；
- **授权目录日志文件**：输入路径进入目录、上级目录、按类型（目录/符号链接/文件）展示大小与修改时间；点击文件先 stat 再读取 offset/length 片段（默认 64KiB，最大 256KiB）；上一段/下一段翻页；
- **片段过滤**：前端仅对本次已读取内容做区分大小写子串过滤，并标注「不是全文搜索」；
- **二进制处理**：`encoding=base64` 时按可打印比例判断，文本按 UTF-8 解码显示；否则显示前 256 字节十六进制摘要并注明非文本；
- **插件日志**：通过 `panel.logs.write` 记录本插件读取动作；核心没有插件日志读取接口，本插件不展示、不声称能查看核心审计日志。

## 边界

- 不读取授权目录之外的日志；
- 大文件分段读取不等于实时流；不提供全量索引或实时 tail；
- 若 Schema 未来移除/变更 `logs.read`，参数仍以 Schema 为准，本插件不会猜测未定义参数。

## 测试

见 `tests/README.md`。
