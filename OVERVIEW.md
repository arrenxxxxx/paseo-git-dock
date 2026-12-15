# Git Dock

Review side-by-side diffs, stage selected lines and commit across multiple Git repositories in Paseo workspaces or Explorer. When a file contains two unrelated edits, commit one and leave the other in your working tree.

Select a file in Changes to preview it, or right-click or long-press to open a separate diff tab. Trace a change through the commit graph in Log, or use Compare to see what a branch added since its merge base. The branch menu provides checkout, merge, rebase and tag actions. You can also manage remotes, worktrees, stashes and patches, and resolve text conflicts.

Preview and save a palette under More → Diff colors. The panel and separate diff tabs share it on this device. Git Dock follows Paseo’s language setting for English, Simplified Chinese, Arabic, Spanish, French, Japanese, Korean, Brazilian Portuguese and Russian.

Requires Paseo 0.21.3 or later, Git on the daemon PATH and a trusted workspace. Developed on Linux with Git 2.53. Configure Git identity, signing and noninteractive credentials on the host. Scan depth is configurable per workspace. The default includes the root and direct children. Discovery stops at each .git file or directory.

The plugin reads local Git history, configuration and files. Explicit actions can change files, staging, refs, repositories and published history, run configured hooks or contact remotes. Fetch, staging and diff arrows take effect immediately. Use Undo last action or Undo all above the diff for arrow and selected-line actions within the current comparison. Each diff tab tracks its own session history. Whole-file actions and commits are excluded. Commit uses the entire index by default. File selection commits whole selected files including unstaged changes. Shelves use labeled Git stashes. No telemetry or automatic fetch.

Interactive rebase is limited to linear ranges within the last 500 commits. Text merge editing is limited to regular files up to 4 MB. Renames appear as deletion and addition. Each command is capped at 120 seconds and 8 MiB per output stream.
