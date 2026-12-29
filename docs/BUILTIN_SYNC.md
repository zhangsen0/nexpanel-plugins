# 测试夹具同步（历史文件名）

核心生产二进制**不包含** `core.*` 插件；官方插件全部通过官方市场发布和更新。
核心仓库的 `builtin-plugins/` 仅用于测试夹具，本文件描述测试夹具的同步方式。同步流程如下。

## 同步

确保核心仓库已经 checkout：

```bash
git -C ../nexpanel status --short
./scripts/sync-builtins.sh ../nexpanel
```

脚本只覆盖 `plugins/core/*` 对应目录，保留 `builtin-plugins/embed.go`。

## 同步后验证

```bash
cd ../nexpanel
go test ./...
go vet ./...
CGO_ENABLED=0 go build -o /tmp/paneld ./cmd/paneld
/tmp/paneld --self-test
```

核心测试会解码 `builtin-plugins/*/module.nvm`，并用测试夹具插件加载/调用路径
验证 manifest、NVM、UI 文件和导航配置。

## 回滚

测试夹具同步失败或核心测试失败时：

1. 不提交核心夹具同步 PR；
2. 在插件仓库修复或 revert 对应插件改动；
3. 重新运行同步脚本和核心测试；
4. 如已合并，核心仓库通过普通 PR revert 夹具快照，不直接手工修改生成文件。

## 自动化

`.github/workflows/sync-builtins.yml` 是手动触发入口。它需要以下 Secret：

- `NEXPANEL_CORE_SYNC_TOKEN`：可向核心仓库推送分支并创建 PR 的凭据；
- `NEXPANEL_SIGNING_KEY`：仅当同步流程需要生成签名包时使用。

自动 PR 生成后仍必须由维护者评审；该流程仅同步测试夹具，不发布插件，也不改变生产二进制。
