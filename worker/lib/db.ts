export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
export const today = () => new Date().toISOString().slice(0, 10);

export async function all<T = Record<string, unknown>>(db: D1Database, sql: string, ...params: unknown[]) {
  return (await db.prepare(sql).bind(...params).all<T>()).results;
}
export async function first<T = Record<string, unknown>>(db: D1Database, sql: string, ...params: unknown[]) {
  return (await db.prepare(sql).bind(...params).first<T>()) ?? null;
}
export async function run(db: D1Database, sql: string, ...params: unknown[]) {
  return db.prepare(sql).bind(...params).run();
}

/** Insert a row from a plain object. Returns the id. */
export async function insert(db: D1Database, table: string, data: Record<string, unknown>) {
  const row = { id: uid(), ...data };
  const keys = Object.keys(row).filter((k) => row[k as keyof typeof row] !== undefined);
  await db
    .prepare(`INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`)
    .bind(...keys.map((k) => (row as Record<string, unknown>)[k] ?? null))
    .run();
  return row.id as string;
}

/** Update only the whitelisted columns that are present in `data`. */
export async function update(db: D1Database, table: string, id: string, data: Record<string, unknown>, allowed: string[]) {
  const keys = Object.keys(data).filter((k) => allowed.includes(k) && data[k] !== undefined);
  if (!keys.length) return;
  await db
    .prepare(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
    .bind(...keys.map((k) => data[k] ?? null), id)
    .run();
}
