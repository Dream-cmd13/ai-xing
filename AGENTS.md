# Project Notes

- Put local ad-hoc test files under `local-test-files/`.
- Keep production code and committed source files outside `local-test-files/`.
- 排查、分析问题前，必须先检查当前 Git 分支、本地未提交改动与远端状态（例如 `git status --short --branch`、`git fetch` 及与上游分支的 ahead/behind 差异），确认当前是否为最新代码；若落后于远端且无冲突，需先提示或安全同步后再下结论，避免基于过期代码误判。
- 正式服部署与域名约定：当前系统**不使用宝塔**，也不通过手工上传 `dist.zip` 替换；正式环境统一通过**黑塔**点击拉取更新部署，正式访问域名为 `https://remix.btitib.com/login`。发布前须同步核对目标分支（历史手册为 `main`）、数据库迁移、MCP `mcp_get_readiness()` 发布契约以及 `admin-user-manager` 边缘函数是否配套。
