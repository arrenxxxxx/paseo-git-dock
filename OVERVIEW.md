# Git Desk

A Git tool window for Paseo with a Simplified Chinese interface. Select a repository, inspect local changes, browse a commit graph or compare branches and individual revisions. Register it in the workspace or Explorer.

Git Desk checks the workspace root and its immediate child directories for Git worktrees. Each Git command runs in the selected repository. Comparisons use either two committed snapshots or the common ancestor and the right revision. Use Refresh to reload after external edits.

Requires Paseo 0.21.3 or later, Git on the daemon PATH and a trusted workspace. Developed on Linux. Git identity and an existing noninteractive credential helper or SSH agent are needed for commits and remote operations respectively.

Reads local Git data and file patches. Explicit actions can change files, staging, branches, tags and history, run configured Git hooks and contact remotes. Plus and minus actions stage and unstage files immediately. Partially staged files appear in both groups. Commits include the entire index. There is no plugin telemetry. No automatic fetching. The host Git configuration and hooks still apply.

Discovery is one level deep. Renames appear as deletion and addition. The viewer displays patch context, with no binary viewer or three-way conflict editor. Commands are capped at 120 seconds and 8 MiB of output per stream.
