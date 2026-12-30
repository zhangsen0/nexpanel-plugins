# 插件发布

## 版本和标签

每个插件独立 SemVer。发布标签固定为：

```text
<plugin-id>-v<version>
```

例如 `example.hello-v1.0.0`。标签前必须合并到 `main`，且 manifest 的
`id`/`version` 与标签一致。

## 本地预发布检查

```bash
./scripts/get-nexpanel.sh
./scripts/check-all.sh
./scripts/build-one.sh plugins/examples/hello
./scripts/build-one.sh plugins/core/dashboard
```

## 包签名

私钥不得进入仓库。使用受保护的离线私钥或 CI Secret：

```bash
export NEXPANEL_SIGNING_KEY_FILE=/secure/nexpanel-2026.key
export NEXPANEL_KEY_ID=nexpanel-2026
./scripts/create-market-record.sh \
  plugins/examples/hello \
  https://github.com/zhangsen0/nexpanel-plugins \
  https://github.com/zhangsen0/nexpanel-plugins/releases/download/example.hello-v1.0.0/example.hello-1.0.0.nxp \
  https://github.com/zhangsen0/nexpanel-plugins/releases/download/example.hello-v1.0.0/example.hello-1.0.0.sig \
  dist/example.hello-market.json
```

`create-market-record.sh` 会通过 CLI 构建包、写包签名并生成市场记录草稿。
对于正式发布，建议在受保护 CI 中执行，产物只允许从 `main` 的标签生成。

## GitHub Release

1. 确认标签指向 `main` 的受审核提交；
2. 运行 `release.yml`（或受保护的等效发布任务）；
3. 上传 `.nxp` 和 `.sig`；
4. 将 `.nxp` 的 SHA-256、大小和签名 key id 写入市场记录草稿；
5. 运行 `Publish market metadata` workflow 签名并提交市场记录/索引：

   ```bash
   gh workflow run publish-market.yml \
     --repo zhangsen0/nexpanel-plugins \
     -f tag=<plugin-id>-v<version> \
     -f category=<category>
   ```

   已存在的插件可省略 `category`；新插件必须提供 `categories.json` 中已有的分类。workflow 会下载 market record 草稿、更新 `plugins/<id>.json`/`index.json`、使用 `NEXPANEL_SIGNING_KEY` secret 签名记录和索引、运行 `validate_market.py` 后推送 `main`。
6. 刷新市场并验证安装/升级/回滚。

`release.yml` 本身不会触发第二步；请由维护者/发布 Agent 在 Release 成功后显式触发 `publish-market.yml`。

发布失败时：

- 不删除已有旧版本；
- 不覆盖已发布标签中的包；
- 在市场记录中撤回错误版本或回到旧版本；
- 在插件 CHANGELOG 和 Release Notes 记录原因。

## ABI / 权限变化

如果新版本：

- 更改入口签名 → 升级主版本，并提交核心/插件兼容 ADR；
- 增加 capability → 管理员必须重新批准，不能静默继承旧授权；
- 删除/重命名菜单路由 → 先保留兼容路由或说明 breaking change；
- 改变最低核心版本 → 在市场记录 `min_core_version` 和 manifest 同时更新。
