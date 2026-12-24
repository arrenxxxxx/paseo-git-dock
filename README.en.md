# <img src="assets/icon.png" width="36" height="36" alt=""> Git Dock for Paseo

[简体中文](README.md) · **English** · [MIT](LICENSE)

Type `/git-diff` in Paseo chat to review changes. Open Git Dock to stage a file, a hunk or just a few lines before committing. Switch repositories from the upper left of the panel.

![Compact layout in IDEA Darcula with a file tree and a side-by-side diff of search.ts](assets/workspace-en.jpg)

The screenshots show Git Dock 0.3.0 components with sample data for a fictional repository, `atlas-web`.

## Install

Use Paseo 0.21.3 or later with Git on the daemon host’s PATH. Plugins run with the host’s permissions. Use trusted workspaces only.

```sh
paseo plugin add npm:paseo-git-dock
```

Choose either the [npm release](https://www.npmjs.com/package/paseo-git-dock) or the development version. To install the latter, run `paseo plugin add git:arrenxxxxx/paseo-git-dock`.

To review and install updates to the npm version, run `paseo plugin update git-dock`.

Press **Ctrl + K** (**⌘ + K** on macOS) and search for **Git Dock**. Open a repository or the parent folder of several repositories.

## Review diffs in chat

Enter **`/git-diff`** in an existing conversation to see uncommitted changes, including staged and untracked files. The slash command works without a model call or Gen UI.

![Read-only chat card with inline highlights in search.ts and two collapsed files](assets/chat-en.jpg)

Click a filename to expand or collapse it. Toggle unified or side-by-side view, wrap lines, jump between hunks or collapse the preview at the end of a file. Expand opens a separate read-only view. **Open in Git Dock** takes you to the main panel. For patch files it opens the repository only.

| Review target | Command |
| --- | --- |
| Staging area | `/git-diff staged` |
| A commit | `/git-diff 452597c5` |
| One file in a nested repository | `/git-diff {"repo":"atlas-web","target":"uncommitted","paths":["src/search.ts"]}` |
| Two commits | `/git-diff {"from":"816d31ec","to":"452597c5"}` |
| A Git patch inside the repository | `/git-diff {"patchFile":"review.patch"}` |

Substitute your own commit IDs and paths. The workspace-relative `repo` defaults to `.`. Both `paths` and `patchFile` are relative to the repository root. Use a `.patch` or `.diff` file with `diff --git` headers, up to 8 MiB. Symlinks in the patch path are rejected.

**Cards store comparison parameters.** Reopening a card reads current data, so working tree, index and patch previews can change. Use commit IDs for a repeatable review.

**AI diffs are off by default.** When off, Git Dock adds no tool or prompt to new sessions. Enable AI diffs in plugin settings to offer `show_git_diff` to new interactive sessions that support tools. The model specifies the comparison and receives a queue acknowledgment. The card appears after the turn completes successfully. Switching off blocks further calls from existing sessions too. Manual commands and previous cards remain available.

## Read the workspace

- **`↑ 4 ↓ 0` beside the branch** means the current branch is four commits ahead of its upstream and zero behind. Hover over the counts or tap them to see the upstream name. Git Dock uses local Git data. Click **Fetch** to refresh remote-tracking branches.
- **Changes 8** counts eight changed files. A partially staged file appears under both **Staged** and **Unstaged** so you can review each part separately.
- **`+5 −2` beside the filename** counts five added lines and two deleted lines in the current diff. On wider screens, switch between **Unified** and **Side by side**. In the latter view, **Ignore whitespace** updates the counts to reflect the visible changes.
- **Wrap lines** is on by default. Turn it off to read long lines using the horizontal scrollbar at the bottom of the diff or a sideways swipe. Both diff views share this preference on your device.

## Choose which changes to keep

Click a file to preview it. Right-click or long-press and choose **Show diff** for a separate tab. Here’s how the **Unstaged** view works.

![The staging area has 10 and the working tree has 20. The left arrow keeps 20 on both sides. The right arrow keeps 10 on both sides.](docs/images/arrows-en.svg)

**Arrows take effect immediately.** Click line numbers to work on individual lines. In **Staged**, **→** unstages a block and leaves the working tree intact.

- Click **Undo last action** repeatedly to step back. After two actions, **Undo all** appears at the top.
- The main panel tracks arrow and line actions across files in the same repository and comparison. Each separate diff tab has its own history. Whole-file actions and commits are excluded.
- **Commit** uses the staging area by default. **Select files** commits each checked file in full, including unstaged changes.

## Find a commit

In **Log**, choose a branch and filter by author, date or path. Select a commit to inspect its files and diff. Right-click to cherry-pick, revert, reset or start an interactive rebase.

![Forest theme showing branches, commit graph and the selected commit’s diff](assets/log-en.jpg)

## Compare branches

Choose two revisions under **Compare** without checking either out. **Compare tips** shows how the branches differ today. **From merge base** shows what changed on the right branch since it diverged.

![Compare tips uses the latest main and topic commits. From merge base compares their common ancestor with the latest topic commit.](docs/images/compare-en.svg)

Comparisons between historical revisions are read-only. Choose **Local worktree** to copy a block from the left revision into your working tree with **→**.

![Comparing two commits in light mode](assets/compare-en.jpg)

## Layout, theme and diff colors

Open **Settings → Plugins → Git Dock** in Paseo, click **Edit** beside **Layout · Theme & diff colors**, choose Compact (tree and side-by-side diff) or Spacious (flat list and unified diff), then save. Layout and colors are independent. Narrow panels always use unified diffs. In Spacious, check a file to stage it or uncheck it to unstage. In manual file selection mode, checkboxes only select files for the commit.

![Spacious layout in Ocean with a flat file list and unified diff](assets/spacious-en.jpg)

In the same dialog, choose Paper, Ocean, Forest, Iris, Amber, IDEA Darcula or Classic 0.2.1. Follow the Paseo theme or choose a fixed light or dark palette. Pick a swatch or enter `#RRGGBB`, check the preview and click **Save**. Each preset remembers custom colors separately for light and dark modes. The main panel and separate diff tabs share these settings on this device.

<img src="assets/colors-en.jpg" width="560" alt="Layout, seven themes and inline highlight preview">

<details>
<summary>Shortcuts, more tools and languages</summary>

| Branches | Push | Pull | Log | Changes |
| --- | --- | --- | --- | --- |
| Ctrl + Shift + B | Ctrl + Shift + K | Ctrl + T | Alt + 9 | Alt + 0 |

Use ⌘ instead of Ctrl on macOS. Customize shortcuts in Paseo settings.

- **Branch name** opens checkout, merge, rebase, upstream and tag actions. Select **… (More)** beside **Push** for worktrees, the reflog, ignored files and patch actions.
- Click the **repository name** to switch, create or clone a repository. Use the arrow beside **Fetch** to choose a remote and set pruning for one fetch.
- Open **… (More)** to manage remotes and local excludes for the current repository.
- **Stash** saves and restores individual files. Shelves are Git stashes labeled `[Shelf]`. Clearing stashes also removes shelves.
- **Conflicts** let you accept either side or edit the merge result. Regular diffs do not accept direct text edits.

The interface follows Paseo’s language setting for Simplified Chinese, English, Spanish, French, Japanese, Korean, Brazilian Portuguese, Russian and Arabic. Git output, paths and commit messages retain their original text.

</details>

<details>
<summary>Limits and local development</summary>

- Set the default scan depth in the Git Dock plugin settings. Select **Repository → Scan depth** to override it for a workspace or choose **Use default depth** and click **Apply**. 0 checks only the root. The default of 1 includes direct children. Discovery stops descending at any `.git` file or nonempty `.git` directory. Each repository is independent. Git uses the host’s credentials, SSH agent, signing setup, filters and hooks. No telemetry or automatic fetch.
- Arrows work on changes to tracked text files. Undo history is session-only and clears on reload. Undo all checks the affected targets first and stops if their content changed externally. Refresh after external edits.
- Renames appear as deletions and additions. Conflict editing supports regular text files up to 4 MB. Interactive rebase supports linear ranges within the last 500 commits. Coordinate with collaborators before rewriting published history.
- Commands time out after 120 seconds with an 8 MiB limit per output stream. Check the console if a multi-step operation fails.

Developed with Node.js 24, npm, Linux and Git 2.53. Tests use temporary repositories.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
paseo plugin install "$PWD"
paseo plugin reload git-dock
```

Pushes to `main` run type checks, tests and a package dry run. Pushing a `vMAJOR.MINOR.PATCH` tag (for example, `v0.3.0`) runs the same checks and, if they pass, publishes the tagged version via npm trusted publishing.

</details>

Git Dock is an independent community project inspired by the Git tool window in IntelliJ IDEA. It is unaffiliated with JetBrains.
