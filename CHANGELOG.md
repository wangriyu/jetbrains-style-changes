# 0.2.6

- Commit checked files from the All Changes menu or with `Cmd+Enter` on macOS and `Ctrl+Enter` on Windows and Linux.
- Keep checked-file commits, stashes and changelist moves scoped to the checkboxes even when another tree row has focus.
- Disable the staged commit menu when nothing is staged. Choose a repository when several have staged changes.
- Keep repository actions in the view menu independent of the focused row. Context menus retain their explicit target.

# 0.2.5

- Discard checked working-tree changes from the All Changes menu. Review the repository and file list before confirming. Staged changes are preserved.
- Fetch, pull, push, and switch branches for a selected repository through VS Code's built-in Git commands.

# 0.2.4

- Add public source repository and issue-report links.
- Keep the existing published overview image available while release metadata is updated.

# 0.2.3

- Add a Marketplace overview screenshot with a full-size image link.

# 0.2.2

- Marketplace release under `wangriyu.jetbrains-style-changes`.
- Unified multi-repository changes view with persistent Changelists, precise selected-file commit and selected-file Stash.
- English and Chinese interface, native diff and merge navigation.

# 0.2.1

- 插件展示名与中英文简介采用 JetBrains-style Changes，视图标题保留 All Changes / 全部变更。
- 扩展 ID、命令、配置、工作区 Changelist 数据沿用现有标识。

# 0.2.0

- 持久化命名 Changelist、当前列表、新改动自动归属及跨仓任务整理。
- 按状态 / 按变更列表分组，支持右键移动、拖拽、重命名与删除。
- 精确提交所选文件当前完整内容，保留未选文件的暂存内容。
- 仅 Stash 所选文件，支持未跟踪、删除、重命名及部分暂存快照。
- 所选文件操作提供单仓范围确认、内容变化检查与中英文提示。

# 0.1.1

- 原生 Changes 与 All Changes / 全部变更共用 Source Control 入口。
- 工具栏提供全部展开，支持深层目录、筛选结果和折叠记忆。
- 标题、菜单、提示和操作确认随编辑器环境显示中文或英文。

# 0.1.0

- 独立的 RepoLens 插件 ID、命令、配置与侧栏。
- 冲突、已跟踪变更、未跟踪文件分区及仓库分组。
- 目录树 / 平铺切换、搜索筛选、默认大组折叠与展开记忆。
- 文件与目录复选，批量暂存和取消暂存。
- 工作区、新增文件、暂存与冲突的差异查看。
- 单文件放弃更改、单仓已暂存提交、原生 Stash 保存和保留式应用入口。
- 默认两级异步仓库发现、Git 初始化提示与诊断信息。
