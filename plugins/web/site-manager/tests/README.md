# 测试说明

运行：`nexpanel plugin test --dir plugins/web/site-manager`（静态检查通过）。Mock Host 下可用 `nexpanel plugin dev` 预览。

## 验收场景

1. 站点：新增（必填/绝对路径校验）、编辑、删除（需输入站点名）、容量提示；保存站点记录不包含敏感字段；
2. 文件：浏览 `/etc`（Mock 返回目录列表）；进入子目录、上级、刷新；新建目录、新建文件、编辑并保存（base64 编码）；重命名；删除文件/目录需输入名称确认；
3. 文件错误：读取二进制文件提示不可编辑；超大文件（truncated）禁用保存；路径越权由核心返回 PERMISSION_DENIED 并展示；
4. 服务：筛选 Web 服务；启动/停止/重启/重载逐次确认；UNSUPPORTED 时展示错误；
5. 边界提示：页面显著说明不生成/校验 Web 配置、不签发证书。
