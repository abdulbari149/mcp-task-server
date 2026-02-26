import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const DEFAULT_SCRYPT_PARAMS = {
  N: 16384,
  r: 8,
  p: 1,
  keylen: 32,
};

function parseScryptHash(hash) {
  const parts = String(hash || "").split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    throw new Error("Invalid secret hash format");
  }

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], "base64url");
  const expected = Buffer.from(parts[5], "base64url");

  if (!N || !r || !p || !salt.length || !expected.length) {
    throw new Error("Invalid secret hash parameters");
  }

  return { N, r, p, salt, expected };
}

export function hashSecret(secret, params = {}) {
  const N = Number(params.N || DEFAULT_SCRYPT_PARAMS.N);
  const r = Number(params.r || DEFAULT_SCRYPT_PARAMS.r);
  const p = Number(params.p || DEFAULT_SCRYPT_PARAMS.p);
  const keylen = Number(params.keylen || DEFAULT_SCRYPT_PARAMS.keylen);
  const salt = randomBytes(16);
  const derived = scryptSync(String(secret || ""), salt, keylen, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export function verifySecretHash(secret, hash) {
  const parsed = parseScryptHash(hash);
  const derived = scryptSync(String(secret || ""), parsed.salt, parsed.expected.length, {
    N: parsed.N,
    r: parsed.r,
    p: parsed.p,
  });

  if (derived.length !== parsed.expected.length) {
    return false;
  }

  return timingSafeEqual(derived, parsed.expected);
}

