import type { Filters } from "./api";
export function logArgs(limit: number, tip?: string, exclude?: string, f: Filters = {}) {
  return [
    "log",
    "--parents",
    "--date-order",
    "--decorate=short",
    "--date=format:%Y-%m-%d %H:%M:%S",
    "--format=%P%x1f%H%x1f%ad%x1f%an%x1f%D%x1f%s",
    "-n",
    String(limit),
    ...(f.author ? ["--author=" + f.author] : []),
    ...(f.text ? ["--fixed-strings", "-i", "--grep=" + f.text] : []),
    ...(f.since ? ["--since=" + f.since] : []),
    ...(f.until ? ["--until=" + f.until] : []),
    ...(f.firstParent ? ["--first-parent"] : []),
    ...(f.noMerges ? ["--no-merges"] : []),
    ...(f.follow && f.path ? ["--follow"] : []),
    ...(tip ? [tip] : ["--exclude=refs/stash", "--all"]),
    ...(exclude ? ["^" + exclude] : []),
    "--",
    ...(f.path ? [f.path] : []),
  ];
}
