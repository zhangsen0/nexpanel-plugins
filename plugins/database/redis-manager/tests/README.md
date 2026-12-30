# 测试说明

- `nexpanel plugin test --dir plugins/database/redis-manager`

## 验收场景

1. 页面显著展示降级说明与不可用范围；
2. 服务筛选：Mock Host 无 redis 服务时显示空态提示（不报错）；
3. 存在 redis/valkey 服务时显示状态并支持详情；
4. 启停/重启/重载需确认，取消不发请求，失败展示核心错误；
5. 页面不出现任何 Key 浏览、命令行或连接配置入口。
