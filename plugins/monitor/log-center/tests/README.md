# 测试说明

- `nexpanel plugin test --dir plugins/monitor/log-center`

## 验收场景

1. 面板日志（Mock 支持 logs.read）：查询返回 mock 条目并展示；点击查看调用 read 显示详情；
2. 面板日志降级：在真实核心（logs.read 未实现/UNSUPPORTED）或无授权时，页面显示明确横幅与原因，不展示假日志；
3. 文件浏览：授权目录列表展示目录/文件/大小/修改时间；进入子目录、返回上级；
4. 分段读取：读取文件 offset/length，上一段/下一段更新 offset；显示截断标记；
5. 过滤：仅对当前片段行过滤，并显示显示行数/总行数及“不是全文搜索”说明；
6. 二进制：base64 非文本内容显示十六进制摘要，不强行当文本解析；
7. 越权路径：目录或文件不在授权 roots 内时显示 CAPABILITY_DENIED 错误。
