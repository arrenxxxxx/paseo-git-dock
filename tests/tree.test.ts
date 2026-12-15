import { test } from "node:test";
import assert from "node:assert/strict";
import { rowsFor, visibleRows } from "../client/file-tree";

test("single-child folders collapse, while a leaf and a branch point remain separate", () => {
  const prefix = "core/src/main/java/org/example/service/internal";
  const files = [prefix + "/api/one/A.java", prefix + "/dao/two/B.java", prefix + "/Entry.java"].map(
    (path) => ({ path, status: "??" }),
  );
  const rows = rowsFor(files, false, true);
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
    rowsFor(files.slice(0, 1), false, true).map((r) => r.label),
    ["unstaged", prefix + "/api/one", "A.java"],
  );
});
test("flat rows preserve the parent path, selection key and status side", () => {
  const rows = rowsFor(
    [
      { path: "a/src/A.java", status: "AM" },
      { path: "b/src/A.java", status: "UU" },
    ],
    true,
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
