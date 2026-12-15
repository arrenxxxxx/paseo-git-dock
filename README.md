# Git Desk for Paseo

在一个 Paseo 工作区中切换多个独立仓库，查看本地变更、分支、提交图和两次提交间的差异。界面使用简体中文，操作借鉴 IntelliJ IDEA 的 Git 工具窗口与暂存区模式。独立社区项目，与 JetBrains 无隶属关系。

Git Desk is an independent Git tool window for Paseo. Open a repository or its parent folder, choose a worktree, then review local changes, browse the graph and compare two branches without checking either out. The interface is in Simplified Chinese. See [English overview](OVERVIEW.md) for requirements and limits.

## 安装

需要 Paseo 0.21.3 或以上版本。开发和验证环境为 Linux、Git 2.53。插件使用宿主提供的运行库，无需构建。

```sh
paseo plugin add git:arrenxxxxx/paseo-git-desk
```

在工作区按 Ctrl+K（macOS 用 Cmd+K）搜索 Git Desk，也可以从 Explorer 添加面板。宽屏下文件树和差异并排，窄屏下点文件进入差异，点返回回到树。

## 日常操作

- **仓库**　左上角切换仓库，可按名称和当前分支搜索。扫描工作区根和第一层子目录，支持 .git 文件形式的 worktree。按变更文件数排序。外部编辑、切分支或拉取后点刷新。不会自动 fetch。
- **变更**　选文件打开 Diff，支持并排、统一视图和按块定位。连续的单子目录合并为一行，平铺时文件名在前、父路径在后。右侧加号暂存，减号取消暂存。部分暂存的文件会出现在两个分组，分别打开对应差异。红色表示未跟踪，绿色表示新增，删除带删除线。提交包含仓库中所有已暂存文件，包括其他工具暂存的文件。确认页会列出路径。回滚仅丢弃受支持的已跟踪文件的未暂存修改。
- **日志**　显示提交图、引用、摘要、作者、日期和哈希。选一次提交看文件和补丁，合并提交与第一父提交比较。选为比较起点，再选另一条并点比较。可执行 Cherry-pick、Revert 或从提交新建分支。默认加载 150 条，最多 1000 条。搜索只过滤已加载记录。
- **比较**　左右版本可分别选择本地分支、远程跟踪分支或标签。两端比较对应 git diff A B，共同祖先模式对应 git diff A...B。两种模式均排除未提交内容。切换到仅左侧或仅右侧提交，可查看最近 150 条独有提交。手动选择的版本固定在选中时的哈希，分支更新后请重新选择。
- **分支**　从分支菜单检出、比较、显示日志、创建分支或标签、重命名当前分支、删除已合并本地分支、Merge 或 Rebase。检出远程分支会创建跟踪分支。检出标签会进入 detached HEAD。支持包含未跟踪文件的 Stash 和保留原记录的 Apply。
- **同步**　Fetch 更新远程跟踪引用。Pull 只允许快进。Push 需要已配置上游，推送当前 HEAD 到该上游。使用宿主现有的凭据助手或 SSH agent。
- **冲突**　在外部编辑器解决冲突后回到变更页刷新，逐个暂存并继续，或选择中止。变基改写历史，中止、回滚可能丢弃修改。建议先在测试仓库熟悉操作。

## 边界

插件与宿主同权限，只在可信工作区使用。Git 命令沿用本地配置、过滤器和 hooks。无遥测。仅在明确执行相关操作时调用远程 Git 命令。大目录、二进制补丁和非 UTF-8 路径支持有限。重命名显示为删除和新增。单条命令限时 120 秒，每个输出流上限 8 MiB。命令报错后请刷新确认实际状态。

当前版本没有三方冲突编辑器、逐行暂存、交互式变基或 IDE 级语法高亮。不会自动跨仓库批量提交。

## 开发

使用 Node.js 24 和 npm。测试创建临时仓库和本地裸仓库，不向外部仓库推送。

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
paseo plugin install "$PWD"
# 修改后
paseo plugin reload git-desk
```

[MIT License](LICENSE)
