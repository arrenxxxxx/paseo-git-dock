export type Line = {
  id: number;
  a?: number;
  b?: number;
  text: string;
  kind: string;
  peer?: string;
};
export type Pair = { left?: Line; right?: Line; header?: string; block?: number[] };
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
  let a = 0,
    b = 0,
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
    const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (match) {
      flush();
      a = Number(match[1]);
      b = Number(match[2]);
      within = true;
      rows.push({ header: line });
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
  return rows;
}
