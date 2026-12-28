type Lane = { id: string; color: number };
type Edge = { from: number; to: number; color: number };

// The bottom of each row is the top of the next. Keep colors attached to
// pending parents even when another lane opens or closes beside them.
export function logGraph(raw: string, search = "") {
  const query = search.trim().toLowerCase();
  const commits = raw
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [parents, id, date, author, refs, ...subject] = line.split("\x1f");
      return { parents, id, date, author, refs, subject: subject.join(" ") };
    })
    .filter(
      (c) =>
        c.id &&
        (!query || [c.id, c.date, c.author, c.refs, c.subject].join(" ").toLowerCase().includes(query)),
    );
  const visible = new Set(commits.map((c) => c.id));
  let lanes: Lane[] = [];
  let columns = 1,
    nextColor = 0;
  const rows = commits.map((commit) => {
    const index = lanes.findIndex((l) => l.id === commit.id);
    const column = index < 0 ? lanes.length : index;
    const color = lanes[column]?.color ?? nextColor++;
    const ids = commit.parents.split(" ");
    const parents = ids.filter((id) => visible.has(id));
    const next = lanes.slice();
    next.splice(column, 1);
    let insert = column;
    for (const id of parents) {
      const pending = next.findIndex((l) => l.id === id);
      const first = id === ids[0];
      // A side branch can reach the fork before the main line. In that
      // case keep the first parent's lane on the left when they join.
      if (pending === -1 || (first && pending >= column)) {
        if (pending !== -1) next.splice(pending, 1);
        next.splice(insert++, 0, { id, color: first ? color : nextColor++ });
      }
    }
    const edges: Edge[] = [];
    const positions = new Map(next.map((lane, i) => [lane.id, i]));
    lanes.forEach((lane, from) => {
      if (from === column) return;
      const to = positions.get(lane.id)!;
      edges.push({ from, to, color: next[to].color });
    });
    for (const id of parents) {
      const to = positions.get(id)!;
      edges.push({ from: column, to, color: next[to].color });
    }
    columns = Math.max(columns, column + 1, next.length);
    const incoming = lanes.map((l) => l.color);
    lanes = next;
    return { ...commit, merge: ids.length > 1, column, color, incoming, edges };
  });
  return { rows, columns };
}
