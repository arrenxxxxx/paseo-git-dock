# Git Dock

Git Dock adds a Git tool window and dedicated diff tabs to Paseo workspaces and Explorer. It follows Paseo’s language setting for English, Simplified Chinese, Arabic, Spanish, French, Japanese, Korean, Brazilian Portuguese and Russian.

Choose a repository, review changes, stage files or selected lines, commit, browse the log, compare revisions and inspect file history. The branch menu provides checkout, merge, rebase and tag actions. The panel also supports remotes, worktrees, stashes, patches and text conflict resolution. Open the console for operation results.

Requires Paseo 0.21.3 or later, Git on the daemon PATH and a trusted workspace. Developed on Linux with Git 2.53. Configure Git identity, signing and noninteractive credentials on the host. Scan depth is configurable per workspace. The default includes the root and direct children. Discovery stops at each .git file or directory.

The plugin reads local Git history, configuration and files. Explicit actions can change files, staging, refs, repositories and published history, run configured hooks or contact remotes. Fetch, staging and diff arrows take effect immediately. Use Undo last action or Undo all above the diff for arrow and selected-line actions within the current comparison. Each diff tab tracks its own session history. Whole-file actions and commits are excluded. Commit uses the entire index by default. File selection commits whole selected files including unstaged changes. Shelves use labeled Git stashes. No telemetry or automatic fetch.

Interactive rebase is limited to linear ranges within the last 500 commits. Text merge editing is limited to regular files up to 4 MB. Renames appear as deletion and addition. Each command is capped at 120 seconds and 8 MiB per output stream.
