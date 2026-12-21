# Project Notes

- Put local ad-hoc test files under `local-test-files/`.
- Keep production code and committed source files outside `local-test-files/`.
- 排查、分析问题前，必须先检查当前 Git 分支、本地未提交改动与远端状态（例如 `git status --short --branch`、`git fetch` 及与上游分支的 ahead/behind 差异），确认当前是否为最新代码；若落后于远端且无冲突，需先提示或安全同步后再下结论，避免基于过期代码误判。
