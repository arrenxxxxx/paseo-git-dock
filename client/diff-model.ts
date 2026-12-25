import { diffContext } from "../shared/api";

export type Line = {
  id: number;
  a?: number;
  b?: number;
  text: string;
  kind: string;
  peer?: string;
};
type Gap = { a: number; b: number; count: number };
export type Pair = {
  gap?: Gap;
  end?: { a: number; b: number };
  left?: Line;
  right?: Line;
  header?: string;
  block?: number[];
};
export type Span = { text: string; changed: boolean };

// Bound the work on minified files. Even on long lines we keep the common prefix and suffix.
export function inlineChanges(text: string, peer: string): Span[] {
  const a = Array.from(text),
    b = Array.from(peer);
  let start = 0,
    end = a.length,
    other = b.length;
  while (start < end && a[start] === b[start]) start++;
  while (end > start && other > start && a[end - 1] === b[other - 1]) {
    end--;
    other--;
  }
  const spans: Span[] = [];
  function append(value: string, changed: boolean) {
    if (!value) return;
    const last = spans.at(-1);
    if (last?.changed === changed) last.text += value;
    else spans.push({ text: value, changed });
  }
  append(a.slice(0, start).join(""), false);
  const n = end - start,
    m = other - start;
  if (!m || !n || n * m > 32768) {
    append(a.slice(start, end).join(""), true);
  } else {
    // Longest common subsequence keeps unchanged islands between separate edits.
    const stride = m + 1,
      lengths = new Uint16Array((n + 1) * stride);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        const at = i * stride + j;
        lengths[at] =
          a[start + i] === b[start + j]
            ? 1 + lengths[at + stride + 1]
            : Math.max(lengths[at + stride], lengths[at + 1]);
      }
    }
    let i = 0,
      j = 0;
    while (i < n) {
      const at = i * stride + j;
      if (j < m && a[start + i] === b[start + j]) {
        append(a[start + i++], false);
        j++;
      } else if (
        j === m ||
        lengths[at + stride] > lengths[at + 1] ||
        (lengths[at + stride] === lengths[at + 1] && a[start + i] < b[start + j])
      ) {
        append(a[start + i++], true);
      } else j++;
    }
  }
  append(a.slice(end).join(""), false);
  return spans;
}

function similarity(a: string, b: string) {
  if (a === b) return 1;
  let prefix = 0,
    suffix = 0;
  const n = Math.min(a.length, b.length);
  while (prefix < n && a[prefix] === b[prefix]) prefix++;
  while (suffix < n - prefix && a[a.length - suffix - 1] === b[b.length - suffix - 1]) suffix++;
  return (prefix + suffix) / Math.max(a.length, b.length);
}

// Match adjacent removed/added runs without changing the order of either side.
function align(before: Line[], after: Line[]) {
  const pairs: Pair[] = [];
  const n = before.length,
    m = after.length;
  let i = 0,
    j = 0;
  if (n && m && n * m <= 4096) {
    const left = before.map((x) => x.text.trim().slice(0, 256));
    const right = after.map((x) => x.text.trim().slice(0, 256));
    const stride = m + 1,
      scores = new Float32Array((n + 1) * stride);
    const steps = new Uint8Array(scores.length);
    for (let x = n - 1; x >= 0; x--) {
      for (let y = m - 1; y >= 0; y--) {
        const k = x * stride + y;
        const pair = scores[k + stride + 1] + 0.25 + similarity(left[x], right[y]);
        const remove = scores[k + stride],
          add = scores[k + 1];
        scores[k] = Math.max(pair, remove, add);
        steps[k] = pair >= Math.max(remove, add) ? 0 : remove > add ? 1 : 2;
      }
    }
    while (i < n && j < m) {
      const step = steps[i * stride + j];
      pairs.push({ left: step === 2 ? undefined : before[i++], right: step === 1 ? undefined : after[j++] });
    }
  }
  while (i < n || j < m) pairs.push({ left: before[i++], right: after[j++] });
  for (const { left, right } of pairs) {
    if (!left || !right) continue;
    left.peer = right.text;
    right.peer = left.text;
  }
  return pairs;
}

export function splitPatch(patch: string, split: boolean, ignoreSpace = false) {
  const rows: Pair[] = [],
    removed: Line[] = [],
    added: Line[] = [],
    markers: Pair[] = [];
  let lastHunk: Pair | undefined;
  let a = 1,
    b = 1,
    within = false;
  function flush() {
    if (!removed.length && !added.length) return;
    const pairs = align(removed, added);
    if (split) {
      let block: number[] | undefined;
      for (const pair of pairs) {
        if (
          ignoreSpace &&
          pair.left &&
          pair.right &&
          pair.left.text.replace(/\s/g, "") === pair.right.text.replace(/\s/g, "")
        ) {
          // A hidden whitespace edit must never be included in a visible arrow.
          block = undefined;
          continue;
        }
        if (!block) pair.block = block = [];
        if (pair.left) block.push(pair.left.id);
        if (pair.right) block.push(pair.right.id);
        rows.push(pair);
      }
      for (const marker of markers) rows.push(marker);
    } else {
      const first = rows[rows.length - removed.length - added.length - markers.length];
      first.block = [...removed, ...added].map((line) => line.id);
    }
    removed.length = added.length = markers.length = 0;
  }
  for (const [id, line] of patch.split("\n").entries()) {
    const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (match) {
      flush();
      // A zero-length range names the line before the insertion point.
      const nextA = Number(match[1]) + (match[2] === "0" ? 1 : 0);
      const nextB = Number(match[3]) + (match[4] === "0" ? 1 : 0);
      const count = nextA - a;
      const gap = count > 0 && count === nextB - b ? { a, b, count } : undefined;
      lastHunk = { header: line, gap };
      rows.push(lastHunk);
      a = nextA;
      b = nextB;
      within = true;
    } else if (!within) {
      if (/^(Binary|old mode|new mode|new file mode|deleted file mode)/.test(line))
        rows.push({ header: line });
    } else if (line.startsWith("\\")) {
      const marker = { header: line };
      if (removed.length || added.length) markers.push(marker);
      if (!split || !markers.length) rows.push(marker);
    } else if (line) {
      const kind = line[0];
      const x: Line = {
        id,
        kind,
        text: line.slice(1),
        a: kind === "+" ? undefined : a++,
        b: kind === "-" ? undefined : b++,
      };
      if (kind === "-") removed.push(x);
      else if (kind === "+") added.push(x);
      else {
        flush();
        if (split) rows.push({ left: x, right: x });
      }
      if (!split) rows.push({ left: x });
    }
  }
  flush();
  if (lastHunk) lastHunk.end = { a, b };
  return rows;
}

export function withContext(
  rows: Pair[],
  start: number,
  base: string | undefined,
  open: Record<number, number>,
  split: boolean,
) {
  const lines = base?.split("\n");
  if (lines?.at(-1) === "") lines.pop();
  const visible: (Pair & { offset?: number })[] = [];
  function fold(gap: Gap, trailing = false) {
    if (!lines) {
      visible.push({ gap });
      return;
    }
    const level = open[gap.a] ?? 0;
    // Git already supplied one context range. Reveal 2x, then 4x, then the entire gap.
    const extra = level >= 3 ? gap.count : diffContext * (2 ** level - 1);
    const leading = !trailing && gap.a === 1 && gap.b === 1;
    const before = leading ? 0 : extra;
    const after = trailing ? 0 : extra;
    const hidden = gap.count - before - after;
    const remaining = hidden < 2 ? 0 : hidden;
    const marker = remaining ? before : leading ? gap.count : 0;
    for (let i = 0; i <= gap.count; ) {
      if (i === marker && gap.count > 1) {
        visible.push({ gap: { ...gap, count: remaining } });
        i += remaining;
      }
      if (i === gap.count) break;
      const a = gap.a + i;
      const line = { a, b: gap.b + i, id: -a, kind: " ", text: lines[a - 1] };
      visible.push(split ? { left: line, right: line } : { left: line });
      i++;
    }
  }
  let end: Pair["end"];
  for (let offset = start; offset < rows.length; offset++) {
    const row = rows[offset];
    if (row.end) end = row.end;
    if (row.gap) fold(row.gap);
    visible.push(row.header ? { header: row.header, offset } : row);
  }
  if (lines && end && lines.length >= end.a) fold({ ...end, count: lines.length - end.a + 1 }, true);
  return visible;
}
