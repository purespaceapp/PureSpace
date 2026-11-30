
import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export const OFFICE_CLIENT_COOKIE_NAME =
  "purespace_office_client_session";

const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 días

type OfficeClientSessionPayload = {
  clientId: string;
  iat: number;
  exp: number;
};

function getSessionSecret(): string {
  const secret = process.env.OFFICE_CLIENT_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "OFFICE_CLIENT_SESSION_SECRET debe existir y tener al menos 32 caracteres."
    );
  }

  return secret;
}

function sign(value: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(value)
    .digest("base64url");
}

export function createOfficeClientSessionToken(
  clientId: string
): string {
  if (!clientId || typeof clientId !== "string") {
    throw new Error("Se necesita un ID válido de Office Client.");
  }

  const now = Math.floor(Date.now() / 1000);

  const payload: OfficeClientSessionPayload = {
    clientId,
    iat: now,
    exp: now + SESSION_DURATION_SECONDS,
  };

  const encodedPayload = Buffer.from(
    JSON.stringify(payload)
  ).toString("base64url");

  const signature = sign(encodedPayload);

  return `${encodedPayload}.${signature}`;
}

export function verifyOfficeClientSessionToken(
  token: string
): OfficeClientSessionPayload | null {
  try {
    if (!token || typeof token !== "string") {
      return null;
    }

    const parts = token.split(".");

    if (parts.length !== 2) {
      return null;
    }

    const [encodedPayload, receivedSignature] = parts;

    if (!encodedPayload || !receivedSignature) {
      return null;
    }

    const expectedSignature = sign(encodedPayload);

    const receivedBuffer = Buffer.from(
      receivedSignature,
      "base64url"
    );

    const expectedBuffer = Buffer.from(
      expectedSignature,
      "base64url"
    );

    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(receivedBuffer, expectedBuffer)
    ) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as OfficeClientSessionPayload;

    if (
      !payload ||
      typeof payload.clientId !== "string" ||
      !payload.clientId ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);

    if (payload.exp <= now || payload.iat > now) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function getOfficeClientSessionCookieOptions() {
  return {
    name: OFFICE_CLIENT_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  };
}
