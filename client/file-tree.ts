import { canRestore, type Entry } from "../shared/api";

export const conflicted = (f: Entry) => ["DD", "AU", "UD", "UA", "DU", "AA", "UU"].includes(f.status);
export const staged = (f: Entry) => !conflicted(f) && f.status[0] !== " " && f.status[0] !== "?";
// Both HEAD → index and index → worktree must be modifications of an existing file.
export const hasThreeVersions = (f: Entry) => f.status === "MM";
export const hasHistory = (f: Entry) => f.status !== "??" && f.status[0] !== "A" && f.status !== " A";

export function stageAction(file: Entry, indexed: boolean) {
  if (conflicted(file)) return "resolveConflict";
  if (indexed) return "unstage";
  return file.status === "??" ? "addToGit" : "stage";
}

type Row = { key: string; depth: number; label: string; indexed: boolean } & (
  | { kind: "group"; count: number; entries: Entry[] }
  | { kind: "folder"; count: number; path: string; rollback: string[] }
  | { kind: "file"; file: Entry; parent: string; status: string }
);
type Dir = { folders: Map<string, Dir>; files: Entry[]; count: number; rollback: string[] };
const directory = (): Dir => ({ folders: new Map(), files: [], count: 0, rollback: [] });
const basename = (f: Entry) => f.path.slice(f.path.lastIndexOf("/") + 1);
const order = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export type FileView = "tree" | "modules" | "flat";

export function compactPath(path: string) {
  const parts = path.split("/");
  return parts.length > 3 ? parts.slice(0, 2).join("/") + "/…/" + parts.at(-1) : path;
}

function folders(path: string, view: FileView) {
  if (view === "flat") return [];
  const parts = path.split("/").slice(0, -1);
  if (view === "tree" || !parts.length) return parts;
  // Keep the full module path as the key, even when two modules share a name.
  const src = parts.lastIndexOf("src");
  return [src > 0 ? parts.slice(0, src).join("/") : parts[0]];
}

export function rowsFor(files: Entry[], view: FileView, local: boolean) {
  const rows: Row[] = [];
  function section(title: string, entries: Entry[], indexed = false) {
    if (!entries.length) return;
    const root = directory();
    for (const f of entries) {
      let dir = root;
      const restore = title === "unstaged" && canRestore(f);
      for (const segment of folders(f.path, view)) {
        if (!dir.folders.has(segment)) dir.folders.set(segment, directory());
        dir = dir.folders.get(segment)!;
        dir.count++;
        if (restore) dir.rollback.push(f.path);
      }
      dir.files.push(f);
    }
    if (title)
      rows.push({ kind: "group", key: title, depth: 0, label: title, count: entries.length, entries, indexed });
    function visit(dir: Dir, prefix: string, depth: number) {
      for (const [part, first] of [...dir.folders].sort(([a], [b]) => order.compare(a, b))) {
        let label = part,
          child = first;
        // Only collapse directory-to-directory links. A file must keep its own selectable row.
        while (!child.files.length && child.folders.size === 1) {
          const [next, below] = child.folders.entries().next().value!;
          label += "/" + next;
          child = below;
        }
        const path = prefix + label + "/";
        rows.push({
          kind: "folder", key: title + ":" + path, label, path, depth,
          count: child.count, indexed, rollback: child.rollback,
        });
        visit(child, path, depth + 1);
      }
      for (const file of dir.files.sort(
        (a, b) => order.compare(basename(a), basename(b)) || order.compare(a.path, b.path),
      )) {
        const status = !local ? file.status : conflicted(file) ? "U" : file.status[indexed ? 0 : 1];
        const parent = file.path.slice(prefix.length, Math.max(0, file.path.lastIndexOf("/")));
        rows.push({
          kind: "file",
          key: title + ":" + file.path,
          depth,
          indexed,
          file,
          label: basename(file),
          status,
          parent: view === "modules" ? parent.replace(/^src\//, "") : parent,
        });
      }
    }
    visit(root, "", title ? 1 : 0);
  }
  if (!local) section("", files);
  else {
    const untracked = files.filter((f) => f.status === "??");
    const separate = untracked.length > 1000;
    section("conflict", files.filter(conflicted));
    section("staged", files.filter(staged), true);
    section(
      "unstaged",
      files.filter((f) => !conflicted(f) && f.status[1] !== " " && (!separate || f.status !== "??")),
    );
    if (separate) section("untracked", untracked);
  }
  return rows;
}

export function visibleRows(rows: Row[], closed: Set<string>) {
  let skipBelow = Infinity;
  return rows.filter((r) => {
    if (r.depth > skipBelow) return false;
    skipBelow = r.kind !== "file" && closed.has(r.key) ? r.depth : Infinity;
    return true;
  });
}

export function fileType(name: string) {
  switch (name.split(".").pop()?.toLowerCase()) {
    case "java":
      return "Coffee";
    case "xml":
    case "html":
    case "svg":
      return "FileCode";
    case "json":
    case "jsonl":
      return "FileJson";
    case "sql":
      return "Database";
    case "yml":
    case "yaml":
    case "properties":
    case "toml":
      return "Settings";
    case "xlsx":
    case "xls":
    case "csv":
      return "Sheet";
    case "png":
    case "jpg":
    case "gif":
    case "webp":
      return "Image";
    case "ts":
    case "tsx":
    case "js":
    case "py":
    case "kt":
    case "vue":
      return "Code";
    default:
      return "FileText";
  }
}
