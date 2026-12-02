import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/**
 * 비밀번호 해시 (03_design/tech-design.md 2장: Node.js 내장 crypto.scrypt, 솔트 포함).
 * 저장 형식: scrypt$N$r$p$솔트(base64)$해시(base64)
 * 04_development/db/setup.sh 의 관리자 계정 해시도 같은 형식으로 만든다. 바꿀 때는 둘 다 바꿀 것.
 */

const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 64;
const SALT_LEN = 16;

function scryptAsync(password: string, salt: Buffer, keyLen: number, n: number, r: number, p: number) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keyLen, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const key = await scryptAsync(password, salt, KEY_LEN, N, R, P);
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [n, r, p] = parts.slice(1, 4).map(Number);
  if (![n, r, p].every((x) => Number.isInteger(x) && x > 0)) return false;
  const salt = Buffer.from(parts[4], "base64");
  const expected = Buffer.from(parts[5], "base64");
  if (expected.length === 0) return false;
  const actual = await scryptAsync(password, salt, expected.length, n, r, p);
  return timingSafeEqual(actual, expected);
}

/** 사용자가 없을 때도 비슷한 시간이 걸리도록 비교에 쓰는 가짜 해시 */
let dummyHash: Promise<string> | null = null;
export function getDummyHash(): Promise<string> {
  if (!dummyHash) dummyHash = hashPassword(randomBytes(16).toString("hex"));
  return dummyHash;
}
