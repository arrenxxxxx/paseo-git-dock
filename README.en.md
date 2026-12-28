# <img src="assets/icon.png" width="36" height="36" alt=""> Git Dock for Paseo

[简体中文](README.md) · **English** · [MIT](LICENSE)

Open **Log → All branches** and select two commits on the Git graph to see a side-by-side diff. Review changes in chat with `/git-diff`, then open Git Dock to group files by module and stage individual lines.

![Git graph with HEAD, branches and a tag above a side-by-side diff of search.ts](assets/graph-en.jpg)

Screenshots show Git Dock components with sample data for the fictional `atlas-web` repository.

## Install

Use Paseo 0.21.3 or later with Git on the daemon host’s PATH. Plugins run with the host’s permissions. Use trusted workspaces only.

```sh
paseo plugin add arrenxxxxx/git-dock
```

This installs the version listed in the Paseo registry. Alternatively, choose the [npm release](https://www.npmjs.com/package/paseo-git-dock) (`paseo plugin add npm:paseo-git-dock`) or the development version (`paseo plugin add git:arrenxxxxx/paseo-git-dock`). Install only one source.

Run `paseo plugin update git-dock` to review and install updates.

Press **Ctrl + K** (**⌘ + K** on macOS) and search for **Git Dock**. Open a repository or the parent folder of several repositories.

## Review diffs in chat

Enter **`/git-diff`** in an existing conversation to see uncommitted changes, including staged and untracked files. The slash command works without a model call or Gen UI.

![Read-only chat card with inline highlights in search.ts and two collapsed files](assets/v0.4.0/chat-en.jpg)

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

## Browse changes by folder, module or file

Use the **File view** icon beside the path filter. Filtering always uses the full path.

- **Compact tree** is the default. It combines single-child folders and shortens paths such as `main/java/…/handler`. Hover on desktop for the full path.
- **Group by module** groups files by the path before the last `src`. For example, `app/api/src/main` and `app/api/src/test` share the `app/api` group. The second line identifies `main` or `test`. Other paths use their top-level folder. Root files stay at the top level.
- **Files first** sorts by filename and shows the containing folder on a second line.

Under **Settings → Plugins → Git Dock → Folder colors**, the default rule gives a green background to `test`, `tests`, `__tests__`, `spec` and folders ending in `-test`, `-tests`, `_test` or `_tests`. Rules cover folders and their contents. A filename such as `foo_test.go` alone does not trigger a match.

Try `src/integrationTest, *-it` as one rule. Separate patterns with commas. Matching ignores case and `*` stays within one path segment. The first matching rule wins. Use the arrows to reorder rules. Choose from seven background colors or enter R, G and B values (0–255) separately for light and dark mode. Preview and save to apply across repositories on this device.

<img src="assets/v0.4.0/folders-en.jpg" width="590" alt="Folder colors with a green test folder preview and RGB fields">

## Choose which changes to keep

![Compact layout in IDEA Darcula with a file tree and a side-by-side diff of search.ts](assets/v0.4.0/workspace-en.jpg)

When the base file is available, the diff starts with four context lines on either side of a change. Click **Skipped lines** for eight lines per side, then sixteen, then the rest. At file boundaries only the side next to the edit expands. Each gap expands or collapses independently, with both panes in sync.

Click a file to preview it. Right-click or long-press and choose **Show diff** for a separate tab. Here’s how the **Unstaged** view works.

![The staging area has 10 and the working tree has 20. The left arrow keeps 20 on both sides. The right arrow keeps 10 on both sides.](docs/images/arrows-en.svg)

**Arrows take effect immediately.** Click line numbers to work on individual lines. In **Staged**, **→** unstages a block and leaves the working tree intact.

- Click **Undo last action** repeatedly to step back. After two actions, **Undo all** appears at the top.
- The main panel tracks arrow and line actions across files in the same repository and comparison. Each separate diff tab has its own history. Whole-file actions and commits are excluded.
- **Commit** uses the staging area by default. **Select files** commits each checked file in full, including unstaged changes.

## Compare commits in Log

**Log** follows the current branch by default. Click **All branches** to widen the graph or **HEAD** to return. Double circles mark merges and solid dots mark selected non-merge commits. Blue badges mark HEAD, green badges mark branches and gold badges mark tags. The sidebar check marks the checked-out branch. The highlight marks the log scope. Filter by author, date or path.

- Click commit A, then Ctrl-click B (⌘-click on macOS). Inspect the A → B tree below the log. Select a file to read its diff, or use **⇄** to reverse direction.
- Alternatively, select A, right-click B and choose **Compare**, or choose **Set comparison base** before selecting B. Click a single commit to return to its details.
- Select **Compare with local worktree** to see the net changes from a commit to tracked files on disk. This includes staged and unstaged edits and excludes untracked files.

Right-click a commit to browse its files, create a patch or set Cherry-pick and Revert options. **More** contains rebase and reset. Right-click a branch to check it out, show its log or compare. Merge and rebase show the direction before confirmation. Rename and delete are under **More**.

## Compare branches

Choose revisions in **Compare** without checking them out. With `main` on the left and `topic` on the right, the three modes work as follows.

- **Compare directly** runs the equivalent of `git diff main topic` to compare both tips.
- **Target branch changes only** uses `git diff main...topic` to compare the common ancestor with `topic`.
- **Compare with worktree** uses `git diff main` to compare the left revision with tracked files on disk. **→** writes a block from that revision to your working tree. Comparisons between historical revisions are read-only.

![The two starting points for Compare directly and Target branch changes only](docs/images/compare-en.svg)

![Comparing two commits in light mode](assets/v0.4.0/compare-en.jpg)

## Layout, theme and diff colors

Open **Settings → Plugins → Git Dock** in Paseo, click **Edit** beside **Layout · Theme & diff colors**, choose Compact (side-by-side by default) or Spacious (unified by default), then save. Layout and colors are independent. Narrow panels always use unified diffs. In Spacious, check a file to stage it or uncheck it to unstage. In manual file selection mode, checkboxes only select files for the commit.

![Spacious layout in Ocean with Files first and unified diff](assets/v0.4.0/spacious-en.jpg)

In the same dialog, choose Paper, Ocean, Forest, Iris, Amber, IDEA Darcula or Classic 0.2.1. Follow the Paseo theme or choose a fixed light or dark palette. Pick a swatch or enter `#RRGGBB`, check the preview and click **Save**. Each preset remembers custom colors separately for light and dark modes. The main panel and separate diff tabs share these settings on this device.

<img src="assets/v0.4.0/colors-en.jpg" width="560" alt="Layout, seven themes and inline highlight preview">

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

Pushes to `main` run type checks, tests and a package dry run. Pushing a `vMAJOR.MINOR.PATCH` tag (for example, `v0.4.0`) runs the same checks and, if they pass, publishes the tagged version via npm trusted publishing.

</details>

Git Dock is an independent community project inspired by the Git tool window in IntelliJ IDEA. It is unaffiliated with JetBrains.
