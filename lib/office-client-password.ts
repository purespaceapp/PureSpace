
import "server-only";

import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";

const KEY_LENGTH = 64;

const SCRYPT_OPTIONS = {
  N: 16384,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024,
};

function deriveKey(
  password: string,
  salt: Buffer
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      KEY_LENGTH,
      SCRYPT_OPTIONS,
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(derivedKey as Buffer);
      }
    );
  });
}

export async function hashOfficeClientPassword(
  password: string
): Promise<string> {
  if (typeof password !== "string" || password.length < 8) {
    throw new Error(
      "La contraseña debe tener al menos 8 caracteres."
    );
  }

  const salt = randomBytes(16);
  const derivedKey = await deriveKey(password, salt);

  return [
    "scrypt",
    SCRYPT_OPTIONS.N,
    SCRYPT_OPTIONS.r,
    SCRYPT_OPTIONS.p,
    salt.toString("hex"),
    derivedKey.toString("hex"),
  ].join("$");
}

export async function verifyOfficeClientPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  try {
    if (
      typeof password !== "string" ||
      typeof storedHash !== "string"
    ) {
      return false;
    }

    const parts = storedHash.split("$");

    if (parts.length !== 6 || parts[0] !== "scrypt") {
      return false;
    }

    const [, n, r, p, saltHex, hashHex] = parts;

    if (
      Number(n) !== SCRYPT_OPTIONS.N ||
      Number(r) !== SCRYPT_OPTIONS.r ||
      Number(p) !== SCRYPT_OPTIONS.p ||
      !/^[0-9a-f]{32}$/i.test(saltHex) ||
      !/^[0-9a-f]{128}$/i.test(hashHex)
    ) {
      return false;
    }

    const salt = Buffer.from(saltHex, "hex");
    const originalHash = Buffer.from(hashHex, "hex");

    const derivedKey = await deriveKey(password, salt);

    return (
      originalHash.length === derivedKey.length &&
      timingSafeEqual(originalHash, derivedKey)
    );
  } catch {
    return false;
  }
}
