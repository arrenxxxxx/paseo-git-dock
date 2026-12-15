# <img src="assets/icon.png" width="36" height="36" alt=""> Git Dock for Paseo

[简体中文](README.md) · **English** · [MIT](LICENSE)

Review code, stage changes, commit and compare branches in a Paseo workspace or Explorer. If your workspace contains several Git repositories, click the repository name in the upper left to switch between them.

![Git Dock 0.2.0 in dark mode, with files grouped by staging status and a side-by-side diff of search.ts showing 8 additions and 4 deletions](assets/workspace-en.jpg)

<details>
<summary>Explore the commit graph, branch comparison and diff colors</summary>

**Commit history** · Filter by branch and follow the colored lines through merges.

![Branch list, commit graph and history](assets/log-en.jpg)

**Branch comparison** · Compare from the merge base to review a feature branch.

![Side-by-side branch comparison in light mode](assets/compare-en.jpg)

**Diff colors** · Open More to preview a palette and adjust inline highlights.

![Palette editor with a dark diff preview](assets/colors-en.jpg)

</details>

## Install

Use Paseo 0.21.3 or later with Git on the daemon host’s PATH. Plugins run with the host’s permissions. Use trusted workspaces only.

```sh
paseo plugin add npm:paseo-git-dock
```

Choose either the [npm release](https://www.npmjs.com/package/paseo-git-dock) or the development version. To install the latter, run `paseo plugin add git:arrenxxxxx/paseo-git-dock`.

Press **Ctrl + K** (**⌘ + K** on macOS) and search for **Git Dock**. Open a repository or the parent folder of several repositories.

## Read the workspace

The screenshot shows the Aurora interface in 0.2.0 with a sample repository, `atlas-web`.

- **`↑ 2 ↓ 0` beside the branch** means the current branch is two commits ahead of its upstream and zero behind. Hover over the counts or tap them to see the upstream name. Git Dock uses local Git data. Click **Fetch** to refresh remote-tracking branches.
- **Changes 8** counts eight changed files. A partially staged file appears under both **Staged** and **Unstaged** so you can review each part separately.
- **`+8 −4` beside the filename** counts eight added lines and four deleted lines in the current diff. On wider screens, switch between **Unified** and **Side by side**. In the latter view, **Ignore whitespace** updates the counts to reflect the visible changes.

## Choose which changes to keep

Click a file to preview it. Right-click or long-press and choose **Show diff** for a separate tab. Here’s how the **Unstaged** view works.

![The staging area has 10 and the working tree has 20. The left arrow keeps 20 on both sides. The right arrow keeps 10 on both sides.](docs/images/arrows-en.svg)

**Arrows take effect immediately.** Click line numbers to work on individual lines. In **Staged**, **→** unstages a block and leaves the working tree intact.

- Click **Undo last action** repeatedly to step back. After two actions, **Undo all** appears at the top.
- The main panel tracks arrow and line actions across files in the same repository and comparison. Each separate diff tab has its own history. Whole-file actions and commits are excluded.
- **Commit** uses the staging area by default. **Select files** commits each checked file in full, including unstaged changes.

## Compare branches

Choose two revisions under **Compare** without checking either out. **Compare tips** shows how the branches differ today. **From merge base** shows what changed on the right branch since it diverged.

![Compare tips uses the latest main and topic commits. From merge base compares their common ancestor with the latest topic commit.](docs/images/compare-en.svg)

Comparisons between historical revisions are read-only. Choose **Local worktree** to copy a block from the left revision into your working tree with **→**.

## Diff colors

Open **More → Diff colors** in the main Git Dock panel. Follow the Paseo theme or choose a fixed light or dark palette. Pick a swatch or enter `#RRGGBB`, check the preview and click **Save**. The main panel and separate diff tabs share these settings on this device.

![Light and dark presets for deleted, modified and added lines with inline highlights](docs/images/colors-en.svg)

<details>
<summary>Shortcuts, more tools and languages</summary>

| Branches | Push | Pull | Log | Changes |
| --- | --- | --- | --- | --- |
| Ctrl + Shift + B | Ctrl + Shift + K | Ctrl + T | Alt + 9 | Alt + 0 |

Use ⌘ instead of Ctrl on macOS. Customize shortcuts in Paseo settings.

- **Branch name** opens checkout, merge, rebase, upstream and tag actions. **More** manages remotes, worktrees, patches and ignore rules.
- **Log** filters by author, date and path. Right-click a commit to cherry-pick, revert, reset or start an interactive rebase.
- **Stash** saves and restores individual files. Shelves are Git stashes labeled `[Shelf]`. Clearing stashes also removes shelves.
- **Conflicts** let you accept either side or edit the merge result. Regular diffs do not accept direct text edits.

The interface follows Paseo’s language setting for Simplified Chinese, English, Spanish, French, Japanese, Korean, Brazilian Portuguese, Russian and Arabic. Git output, paths and commit messages retain their original text.

</details>

<details>
<summary>Limits and local development</summary>

- Set **Scan depth** in the toolbar per workspace. 0 checks only the root. The default of 1 includes direct children. Discovery stops descending at any `.git` file or directory. Each repository is independent. Git uses the host’s credentials, SSH agent, signing setup, filters and hooks. No telemetry or automatic fetch.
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

Pushes to `main` run type checks, tests and a package dry run. Pushing a `vMAJOR.MINOR.PATCH` tag (for example, `v0.2.0`) runs the same checks and, if they pass, publishes the tagged version via npm trusted publishing.

</details>

Git Dock is an independent community project inspired by the Git tool window in IntelliJ IDEA. It is unaffiliated with JetBrains.
