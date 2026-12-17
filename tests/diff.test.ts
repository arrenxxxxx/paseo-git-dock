import { test } from "node:test";
import assert from "node:assert/strict";
import { inlineChanges, splitPatch } from "../client/diff-model";
import { diffColors, dockColors, themeMode, ink, updateDiff } from "../client/diff-colors";
import { presets } from "../client/presets";

test("pair edits around insertions without changing Git patch selection IDs", () => {
  const patch =
    "@@ -4,3 +4,4 @@\n unchanged\n-let x = 10;\n-let y = 20;\n+trace();\n+let x = 11;\n+let y = 21;\n";
  const paired = splitPatch(patch, true);
  assert.deepEqual(
    paired.slice(1).map((x) => [x.left?.id, x.right?.id]),
    [
      [1, 1],
      [undefined, 4],
      [2, 5],
      [3, 6],
    ],
  );
  assert.equal(paired[3].left?.peer, "let x = 11;");
  assert.equal(paired[3].right?.b, 6);
  const unified = splitPatch(patch, false);
  assert.deepEqual(
    unified.slice(1).map((x) => x.left?.id),
    [1, 2, 3, 4, 5, 6],
  );
  assert.equal(unified[5].left?.peer, "let x = 10;");
  assert.equal(splitPatch("@@ -1 +1 @@\n-foo bar\n+foo  bar\n", true, true).length, 1);
});
test("mark separate edits, code points, very long lines and no-newline pairs", () => {
  const changes = (a: string, b: string) =>
    inlineChanges(a, b)
      .filter((x) => x.changed)
      .map((x) => x.text);
  assert.deepEqual(changes("f(10, '猫🐱')", "f(11, '猫🐶')"), ["0", "🐱"]);
  assert.deepEqual(changes("abcd", "abxcd"), []);
  assert.deepEqual(changes("abxcd", "abcd"), ["x"]);
  const huge = "a".repeat(4000);
  assert.deepEqual(changes("p" + huge + "q", "p" + "b".repeat(4000) + "q"), [huge]);
  const rows = splitPatch("@@ -1 +1 @@\n-foo\n\\ No newline at end of file\n+bar\n", true);
  assert.equal(rows[1].left?.peer, "bar");
  assert.equal(rows[1].right?.id, 3);
});
test("device settings have independent modes and preserve text contrast", () => {
  assert.equal(diffColors.scope, "device");
  const values = diffColors.schema.parse({});
  const previous = { light: { ...values.light, modified: "#123456" }, dark: values.dark };
  assert.deepEqual(diffColors.schema.parse(previous), {
    ...previous, mode: "followTheme", preset: "paper", layout: "compact", wrapLines: true,
  });
  assert.notDeepEqual(values.light, values.dark);
  assert.equal(themeMode("#000"), "dark");
  assert.equal(themeMode("rgb(32, 34, 39)"), "dark");
  assert.equal(themeMode("#FAFAFA"), "light");
  assert.equal(ink("#111111", "#222222"), "#FFFFFF");
  assert.equal(ink("#EEEEEE", "#FAFAFA"), "#000000");
  assert.equal(
    diffColors.schema.safeParse({ ...values, light: { ...values.light, connector: "oops" } }).success,
    false,
  );
});

test("retired preview layout falls back to Paper without losing saved color edits", () => {
  const light = { ...presets.paper.light.diff, added: "#123456" };
  const values = diffColors.schema.parse({ preset: "observatory", custom: { paper: { light } } });
  assert.equal(values.preset, "paper");
  assert.deepEqual(dockColors("light", values).diff, light);
  const edited = updateDiff(values, "light", { ...light, added: "#654321" });
  assert.equal(dockColors("light", diffColors.schema.parse(edited)).diff.added, "#654321");
});

for (const [name, pair] of Object.entries(presets))
  test(`${name} keeps text readable in both modes`, () => {
    for (const mode of ["light", "dark"] as const) {
      const c = pair[mode];
      assert.equal(themeMode(c.surface0), mode);
      for (const bg of [c.surface0, c.surface1, c.surface2, c.control, c.selected, c.input]) {
        for (const fg of [c.foreground, c.foregroundMuted, c.link]) assert.equal(ink(bg, fg), fg);
      }
      for (const bg of Object.values(c.diff)) {
        assert.equal(ink(bg, c.foreground), c.foreground);
      }
      assert.equal(ink(c.primary, c.onPrimary), c.onPrimary);
      assert.equal(ink(c.statusDanger, c.onDanger), c.onDanger);
      assert.equal(ink(c.accent, c.accentForeground), c.accentForeground);
    }
  });

test("block arrows group only visible edits and keep original IDs across newline markers", () => {
  const patch =
    "@@ -1,4 +1,4 @@\n-one\n+first\n same\n-a b\n-old\n\\ No newline at end of file\n+a  b\n+new\n";
  for (const split of [true, false]) {
    const rows = splitPatch(patch, split);
    assert.deepEqual(
      rows.filter((r) => r.block).map((r) => r.block!.slice().sort()),
      [
        [1, 2],
        [4, 5, 7, 8],
      ],
    );
  }
  assert.deepEqual(
    splitPatch(patch, true, true)
      .filter((r) => r.block)
      .map((r) => r.block),
    [
      [1, 2],
      [5, 8],
    ],
  );
  const inserts = "@@ -1,2 +1,2 @@\n-before\n same\n+after\n";
  assert.deepEqual(
    splitPatch(inserts, true)
      .filter((r) => r.block)
      .map((r) => r.block),
    [[1], [3]],
  );
});
