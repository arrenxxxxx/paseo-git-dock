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
    const parents = commit.parents.split(" ").filter((id) => visible.has(id));
    const next = lanes.slice();
    next.splice(column, 1);
    let insert = column;
    for (const [i, id] of parents.entries()) {
      if (!next.some((l) => l.id === id))
        next.splice(insert++, 0, { id, color: i === 0 ? color : nextColor++ });
    }
    const edges: Edge[] = [];
    lanes.forEach((lane, from) => {
      if (from !== column) edges.push({ from, to: next.indexOf(lane), color: lane.color });
    });
    for (const id of parents) {
      const to = next.findIndex((l) => l.id === id);
      edges.push({ from: column, to, color: next[to].color });
    }
    columns = Math.max(columns, column + 1, next.length);
    const incoming = lanes.map((l) => l.color);
    lanes = next;
    return { ...commit, column, color, incoming, edges };
  });
  return { rows, columns };
}
