
import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "purespace_office_cleaning_admin_session";
const SESSION_DURATION = 7 * 24 * 60 * 60;

export type OfficeCleaningAdminRole = "admin" | "manager";

export interface OfficeCleaningAdminSession {
  id: string;
  email: string;
  role: OfficeCleaningAdminRole;
}

interface SessionPayload extends OfficeCleaningAdminSession {
  iat: number;
  exp: number;
}

function getSessionSecret(): string {
  const secret = process.env.OFFICE_CLEANING_ADMIN_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "OFFICE_CLEANING_ADMIN_SESSION_SECRET is missing or too short."
    );
  }

  return secret;
}

function signPayload(payload: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
}

function isValidPayload(value: unknown): value is SessionPayload {
  if (!value || typeof value !== "object") return false;

  const payload = value as Record<string, unknown>;

  return (
    typeof payload.id === "string" &&
    typeof payload.email === "string" &&
    (payload.role === "admin" || payload.role === "manager") &&
    typeof payload.iat === "number" &&
    typeof payload.exp === "number" &&
    payload.exp > Math.floor(Date.now() / 1000) &&
    payload.iat <= Math.floor(Date.now() / 1000)
  );
}

function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");

    if (parts.length !== 2) return null;

    const [encodedPayload, receivedSignature] = parts;

    if (!encodedPayload || !receivedSignature) return null;

    const expectedSignature = signPayload(encodedPayload);

    const receivedBuffer = Buffer.from(receivedSignature, "base64url");
    const expectedBuffer = Buffer.from(expectedSignature, "base64url");

    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(receivedBuffer, expectedBuffer)
    ) {
      return null;
    }

    const decoded = Buffer.from(
      encodedPayload,
      "base64url"
    ).toString("utf8");

    const payload: unknown = JSON.parse(decoded);

    return isValidPayload(payload) ? payload : null;
  } catch {
    return null;
  }
}

export async function createOfficeCleaningAdminSession(
  admin: OfficeCleaningAdminSession
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);

  const payload: SessionPayload = {
    id: admin.id,
    email: admin.email.trim().toLowerCase(),
    role: admin.role,
    iat: now,
    exp: now + SESSION_DURATION,
  };

  const encodedPayload = Buffer.from(
    JSON.stringify(payload)
  ).toString("base64url");

  const signature = signPayload(encodedPayload);
  const token = `${encodedPayload}.${signature}`;

  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION,
  });
}

export async function getOfficeCleaningAdminSession(): Promise<OfficeCleaningAdminSession | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;

    if (!token) return null;

    const payload = verifyToken(token);

    if (!payload) return null;

    return {
      id: payload.id,
      email: payload.email,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export async function clearOfficeCleaningAdminSession(): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
