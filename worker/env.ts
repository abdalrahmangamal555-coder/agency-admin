export interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  ASSETS: Fetcher;
}
export type AppEnv = { Bindings: Env; Variables: { userId: string | null; role: string } };
