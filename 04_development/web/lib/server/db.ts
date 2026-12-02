import { Pool, type PoolClient } from "pg";
import { requireEnv } from "./env";

/** PostgreSQL 접속 풀. 개발 서버의 코드 다시 불러오기 때문에 풀이 여러 개 생기지 않도록 전역에 둔다. */
const globalForDb = globalThis as unknown as { __basetemplatePool?: Pool };

export function getPool(): Pool {
  if (!globalForDb.__basetemplatePool) {
    globalForDb.__basetemplatePool = new Pool({ connectionString: requireEnv("DATABASE_URL") });
  }
  return globalForDb.__basetemplatePool;
}

/** fn 을 트랜잭션 하나로 실행한다. 오류가 나면 전부 되돌린다. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** PostgreSQL 오류 코드 (23505 unique 위반, 23503 FK 위반 등) */
export function pgErrorCode(e: unknown): string | undefined {
  return typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : undefined;
}
