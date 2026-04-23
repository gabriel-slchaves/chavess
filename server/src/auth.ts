import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import type express from "express";
import type { ChavessDb } from "@chavess/db";
import type { AuthUser } from "@chavess/shared";

const scrypt = promisify(scryptCallback);
const COOKIE_NAME = "chavess_session";
const SESSION_DAYS = 30;

export async function hashPassword(password: string): Promise<string> {
  assertPassword(password);
  const salt = randomBytes(16).toString("base64url");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:v1:${salt}:${derived.toString("base64url")}`;
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  const [method, version, salt, hash] = passwordHash.split(":");
  if (method !== "scrypt" || version !== "v1" || !salt || !hash) {
    return false;
  }
  const expected = Buffer.from(hash, "base64url");
  const actual = (await scrypt(password, salt, expected.length)) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createSession(db: ChavessDb, userId: string, res: express.Response): void {
  const token = randomBytes(32).toString("base64url");
  db.createSession({
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString(),
  });
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 24 * 60 * 60}`,
  );
}

export function clearSessionCookie(res: express.Response): void {
  res.setHeader("Set-Cookie", `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

export function getAuthUser(db: ChavessDb, req: express.Request): AuthUser | null {
  const token = readCookie(req.headers.cookie ?? "", COOKIE_NAME);
  if (!token) {
    return null;
  }
  return db.getSessionUser(hashToken(token));
}

export function requireAuthUser(db: ChavessDb, req: express.Request): AuthUser {
  const user = getAuthUser(db, req);
  if (!user) {
    const error = new Error("Authentication required.");
    Object.assign(error, { statusCode: 401 });
    throw error;
  }
  return user;
}

export function destroySession(db: ChavessDb, req: express.Request, res: express.Response): void {
  const token = readCookie(req.headers.cookie ?? "", COOKIE_NAME);
  if (token) {
    db.deleteSession(hashToken(token));
  }
  clearSessionCookie(res);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

function readCookie(header: string, name: string): string | null {
  for (const part of header.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");
    if (key === name) {
      return valueParts.join("=");
    }
  }
  return null;
}

function assertPassword(password: string): void {
  if (password.length < 8) {
    throw new Error("Password must have at least 8 characters.");
  }
}
