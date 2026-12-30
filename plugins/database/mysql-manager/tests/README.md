# 测试说明

- `nexpanel plugin test --dir plugins/database/mysql-manager`
- 依赖官方 `core.database-service` Provider 与本地 mysql / mariadb 客户端。

## 验收场景

1. 引擎读取：显示检测到的客户端及版本；无客户端时列表为空并提示；
2. 连接：主机为空且无 socket 时前端拦截；连接失败展示核心错误且表单保留（不含已保存口令）；
3. 连接成功：数据库列表加载；切换表 / 用户标签正常；
4. 预览：表名转义正确（mysql 标识符引号），返回结果表格显示 NULL 与行数/截断提示；
5. SQL：只读语句普通确认；写语句必须输入 EXECUTE；取消不执行；错误原样显示；
6. 安全：断开或刷新后口令清空；存储命名空间无任何写入。
