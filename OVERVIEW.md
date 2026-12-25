# Git Dock

Review side-by-side diffs, stage selected lines and commit across multiple Git repositories in Paseo workspaces or Explorer. When a file contains two unrelated edits, commit one and leave the other in your working tree.

Use `/git-diff` in an existing chat for uncommitted changes. Append `staged` or a commit ID to review the index or a commit. Cards store comparison parameters, so previews can change when reopened. Manual commands make no model calls. AI diffs are off by default. When enabled, new interactive sessions with tool support can use `show_git_diff` to display a read-only card after the reply.

In Log, select A and Ctrl-click B (⌘-click on macOS) to review the A → B file tree. You can also right-click the second commit to compare, or compare one commit with tracked files in your worktree. Branch actions include checkout, history, merge and rebase. Manage remotes, worktrees, stashes and patches, and resolve text conflicts.

The file pane starts in Compact tree. Switch to Group by module or Files first beside the path filter. Folder colors highlights test directories in green by default. Set path rules and RGB backgrounds for light and dark themes. With a base file available, click a diff gap to expand context from four lines on each side to eight, sixteen or all remaining lines.

Open **Settings → Plugins → Git Dock** in Paseo, click **Edit** beside **Layout · Theme & diff colors**, choose Compact (side-by-side by default) or Spacious (unified by default), then save. Layout and colors are independent. Narrow panels always use unified diffs. In Spacious, check a file to stage it or uncheck it to unstage. In manual file selection mode, checkboxes only select files for the commit.

Preview and save one of seven presets in the same dialog. The panel and separate diff tabs share it on this device. Git Dock follows Paseo’s language setting for English, Simplified Chinese, Arabic, Spanish, French, Japanese, Korean, Brazilian Portuguese and Russian.

Requires Paseo 0.21.3 or later, Git on the daemon PATH and a trusted workspace. Developed on Linux with Git 2.53. Configure Git identity, signing and noninteractive credentials on the host. Plugin settings set the default scan depth. The repository menu lets you override it per workspace. The default includes the root and direct children. Discovery stops at each .git file or nonempty .git directory.

The plugin reads local Git history, configuration and files. Explicit actions can change files, staging, refs, repositories and published history, run configured hooks or contact remotes. Fetch, staging and diff arrows take effect immediately. Use Undo last action or Undo all above the diff for arrow and selected-line actions within the current comparison. Each diff tab tracks its own session history. Whole-file actions and commits are excluded. Commit uses the entire index by default. File selection commits whole selected files including unstaged changes. Shelves use labeled Git stashes. No telemetry or automatic fetch.

Interactive rebase is limited to linear ranges within the last 500 commits. Text merge editing is limited to regular files up to 4 MB. Renames appear as deletion and addition. Each command is capped at 120 seconds and 8 MiB per output stream.
