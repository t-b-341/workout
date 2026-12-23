type Row = Record<string, unknown>;

/** Just enough of a Dexie table, in memory, for the sync and settings code. */
class FakeTable {
  rows = new Map<string, Row>();
  constructor(private pk: string) {}

  private select(test: (row: Row) => boolean) {
    const matches = () => [...this.rows.values()].filter(test);
    return {
      toArray: async () => structuredClone(matches()),
      primaryKeys: async () => matches().map((row) => String(row[this.pk])),
      and: (extra: (row: Row) => boolean) => this.select((row) => test(row) && extra(row)),
      delete: async () => matches().forEach((row) => this.rows.delete(String(row[this.pk]))),
    };
  }

  get = async (id: string) => structuredClone(this.rows.get(id));
  put = async (row: Row) => void this.rows.set(String(row[this.pk]), structuredClone(row));
  bulkPut = async (rows: Row[]) => {
    for (const row of rows) await this.put(row);
  };
  delete = async (id: string) => void this.rows.delete(id);
  bulkDelete = async (ids: string[]) => ids.forEach((id) => this.rows.delete(id));
  count = async () => this.rows.size;
  toArray = () => this.toCollection().toArray();
  toCollection = () => this.select(() => true);
  where = (field: string) => ({
    equals: (value: unknown) => this.select((row) => row[field] === value),
    anyOf: (values: unknown[]) => this.select((row) => values.includes(row[field])),
    startsWith: (prefix: string) => this.select((row) => String(row[field]).startsWith(prefix)),
  });
}

export type FakeDb = Record<string, FakeTable>;

export function createFakeDb(): FakeDb {
  const tables = new Map<string, FakeTable>();
  return new Proxy({} as FakeDb, {
    get(_, name: string) {
      if (name === 'then') return undefined;
      if (name === 'transaction') {
        return async (...args: unknown[]) => (args.at(-1) as () => Promise<unknown>)();
      }
      if (!tables.has(name)) tables.set(name, new FakeTable(name === 'meta' ? 'key' : 'id'));
      return tables.get(name);
    },
  });
}
