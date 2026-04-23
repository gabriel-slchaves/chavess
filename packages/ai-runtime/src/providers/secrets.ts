import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { resolveChavessHome } from "@chavess/db";

const ALGORITHM = "aes-256-gcm";
const SECRET_FILE = "secret.key";

export function encryptSecret(secret: string): string {
  const key = getMasterKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(":");
}

export function decryptSecret(encryptedSecret: string): string {
  const [version, ivRaw, tagRaw, encryptedRaw] = encryptedSecret.split(":");
  if (version !== "v1" || !ivRaw || !tagRaw || !encryptedRaw) {
    throw new Error("Unsupported encrypted secret format.");
  }
  const decipher = createDecipheriv(ALGORITHM, getMasterKey(), Buffer.from(ivRaw, "base64url"));
  decipher.setAuthTag(Buffer.from(tagRaw, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedRaw, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function getMasterKey(): Buffer {
  const envKey = process.env.CHAVESS_MASTER_KEY;
  if (envKey) {
    return normalizeKey(envKey);
  }

  const keyPath = join(resolveChavessHome(), SECRET_FILE);
  if (!existsSync(keyPath)) {
    mkdirSync(dirname(keyPath), { recursive: true });
    writeFileSync(keyPath, randomBytes(32).toString("base64url"), { encoding: "utf8", mode: 0o600 });
  }
  return normalizeKey(readFileSync(keyPath, "utf8").trim());
}

function normalizeKey(value: string): Buffer {
  const parsed = Buffer.from(value, value.length >= 43 ? "base64url" : "utf8");
  if (parsed.length === 32) {
    return parsed;
  }
  return Buffer.from(value.padEnd(32, "0").slice(0, 32), "utf8");
}
