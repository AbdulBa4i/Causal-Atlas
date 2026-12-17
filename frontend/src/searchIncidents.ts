type SearchableIncident = {
  incident_id: string;
  title: string;
  status: string;
  root_cause_node: string;
};

export function searchIncidents<T extends SearchableIncident>(items: readonly T[], query: string): T[] {
  const term = query.trim().toLowerCase();
  if (!term) return items.slice(0, 6);

  return items.filter(item =>
    [item.incident_id, item.title, item.status, item.root_cause_node]
      .some(value => value?.toLowerCase().includes(term))
  );
}
