type Connection = { from: string; to: string; label: string; limit: number | null };
type Visit = {
  id: string; via?: string; label?: string; depth: number; rails: number[];
  fork?: boolean; reference?: boolean; next?: boolean; standalone?: boolean;
};

// Show each Mix once. Follow a straight run down the page, indent only at a
// fork and point back to shared destinations instead of drawing across rows.
export function journeyOutline(ids: string[], paths: Connection[]): Visit[] {
  const visible = new Set(ids);
  const links = new Map<string, Map<string, Set<string>>>();
  const entered = new Set<string>(), connected = new Set<string>();
  for (const { from, to, label, limit } of paths) {
    if (from === to || !visible.has(from) || !visible.has(to)) continue;
    connected.add(from);
    connected.add(to);
    if (limit === null) entered.add(to);
    const routes = links.get(from) ?? new Map<string, Set<string>>();
    const labels = routes.get(to) ?? new Set<string>();
    labels.add(label);
    routes.set(to, labels);
    links.set(from, routes);
  }
  const order: Visit[] = [], seen = new Set<string>();
  const linked = ids.filter(id => connected.has(id));
  // A loop may have no starting point. Visit any remaining component once.
  for (const root of [...linked.filter(id => !entered.has(id)), ...linked]) {
    if (seen.has(root)) continue;
    const stack: Visit[] = [{ id: root, depth: 0, rails: [] }];
    while (stack.length) {
      const row = stack.pop()!;
      order.push(row);
      if (seen.has(row.id)) {
        row.reference = true;
        continue;
      }
      seen.add(row.id);
      const destinations = [...(links.get(row.id) ?? [])];
      row.next = destinations.length > 0;
      const fork = destinations.length > 1;
      for (let i = destinations.length - 1; i >= 0; i--) {
        const [id, labels] = destinations[i];
        const more = i < destinations.length - 1;
        stack.push({
          id, via: row.id, label: labels.size === 1 ? [...labels][0] : labels.size + " paths",
          fork, depth: row.depth + Number(fork),
          // Cap the indentation so even deeply nested journeys fit a phone.
          rails: more && row.depth < 3 ? [...row.rails, row.depth] : row.rails
        });
      }
    }
  }
  for (const id of ids) if (!connected.has(id)) order.push({ id, depth: 0, rails: [], standalone: true });
  return order;
}
