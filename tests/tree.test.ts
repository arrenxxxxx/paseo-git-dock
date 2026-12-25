import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultFolderRules, folderMatcher } from "../client/folder-colors";
import { compactPath, rowsFor, visibleRows } from "../client/file-tree";

test("folder rollback includes nested tracked worktree changes only", () => {
  const rows = rowsFor([
    { path: "skills/a/b/test.py", status: " D" },
    { path: "skills/readme", status: "MM" },
    { path: "skills/new", status: "??" },
    { path: "skills/conflict", status: "UU" },
    { path: "skills/staged", status: "D " },
    { path: "skills-old/test.py", status: " D" },
  ], "tree", true);
  assert.deepEqual(
    rows.flatMap((r) => r.kind === "folder" && r.rollback.length ? [[r.path, r.rollback]] : []),
    [
      ["skills/", ["skills/a/b/test.py", "skills/readme"]],
      ["skills/a/b/", ["skills/a/b/test.py"]],
      ["skills-old/", ["skills-old/test.py"]],
    ],
  );
});

test("single-child folders collapse, while a leaf and a branch point remain separate", () => {
  const prefix = "core/src/main/java/org/example/service/internal";
  const files = [prefix + "/api/one/A.java", prefix + "/dao/two/B.java", prefix + "/Entry.java"].map(
    (path) => ({ path, status: "??" }),
  );
  const rows = rowsFor(files, "tree", true);
  assert.deepEqual(
    rows.map((r) => r.label),
    ["unstaged", prefix, "api/one", "A.java", "dao/two", "B.java", "Entry.java"],
  );
  assert.deepEqual(
    visibleRows(rows, new Set([rows[2].key])).map((r) => r.label),
    ["unstaged", prefix, "api/one", "dao/two", "B.java", "Entry.java"],
  );
  assert.equal(visibleRows(rows, new Set([rows[1].key])).length, 2);
  assert.deepEqual(
    rowsFor(files.slice(0, 1), "tree", true).map((r) => r.label),
    ["unstaged", prefix + "/api/one", "A.java"],
  );
});
test("flat rows preserve the parent path, selection key and status side", () => {
  const rows = rowsFor(
    [
      { path: "a/src/A.java", status: "AM" },
      { path: "b/src/A.java", status: "UU" },
    ],
    "flat",
    true,
  );
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length);
  assert.deepEqual(
    rows.flatMap((r) => (r.kind === "file" ? [[r.label, r.parent, r.status, r.indexed]] : [])),
    [
      ["A.java", "b/src", "U", false],
      ["A.java", "a/src", "A", true],
      ["A.java", "a/src", "M", false],
    ],
  );
});

test("module groups retain real paths and isolate duplicate names and rollback targets", () => {
  const paths = ["a/api/src/main/java/org/demo/A.java", "a/api/src/test/java/org/demo/A.java",
    "b/api/src/main/java/org/demo/A.java", "materials/sql/init.sql", "README.md"];
  const rows = rowsFor(paths.map(path => ({ path, status: " M" })), "modules", true);
  const groups = rows.filter(r => r.kind === "folder");
  assert.deepEqual(groups.map(r => r.path), ["a/api/", "b/api/", "materials/"]);
  assert.deepEqual(groups[0].rollback, paths.slice(0, 2));
  assert.deepEqual(visibleRows(rows, new Set([groups[0].key])).flatMap(
    r => r.kind === "file" ? [r.file.path] : []), paths.slice(2));
  assert.deepEqual(rows.flatMap(r => r.kind === "file" ? [compactPath(r.parent)] : []),
    ["main/java/…/demo", "test/java/…/demo", "main/java/…/demo", "sql", ""]);
});

test("folder rules match directory boundaries and ignore file names", () => {
  const tone = folderMatcher(defaultFolderRules, "dark");
  for (const path of ["core/src/test/java/org/example/", "api-test/src/main/", "tests/A.ts",
    "app/Unit_Tests/", "ui/__tests__/app.ts", "spec/a.rb"])
    assert.equal(tone(path), "#273828", path);
  for (const path of ["core/src/main/java/ServiceTest.java", "contest/", "latest/src/", "app/test", "a_test.go"])
    assert.equal(tone(path), undefined, path);
});

test("folder rules respect priority, literal special characters and single-segment wildcards", () => {
  const tone = folderMatcher([
    { pattern: "src/test， .config, api-*/docs", tone: "link" }, ...defaultFolderRules,
  ], "dark");
  assert.equal(tone("app/src/test/dao/"), "#1D3D3B");
  assert.equal(tone("app/test/dao/"), "#273828");
  assert.equal(tone("app/.config/"), "#1D3D3B");
  assert.equal(tone("app/xconfig/"), undefined);
  assert.equal(tone("api-ui/docs/"), "#1D3D3B");
  assert.equal(tone("api-ui/src/docs/"), undefined);
  assert.equal(folderMatcher([], "dark")("test/"), undefined);
});
