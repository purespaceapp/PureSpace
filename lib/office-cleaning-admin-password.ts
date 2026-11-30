
import "server-only";

import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;

export async function hashOfficeCleaningAdminPassword(
  password: string
): Promise<string> {
  if (!password || password.length < 8) {
    throw new Error("Password must contain at least 8 characters.");
  }

  const salt = randomBytes(16).toString("hex");

  const derivedKey = (await scrypt(
    password,
    salt,
    KEY_LENGTH
  )) as Buffer;

  return `scrypt:${salt}:${derivedKey.toString("hex")}`;
}

export async function verifyOfficeCleaningAdminPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  try {
    if (!password || !storedHash) return false;

    const parts = storedHash.split(":");

    if (parts.length !== 3 || parts[0] !== "scrypt") {
      return false;
    }

    const [, salt, storedKeyHex] = parts;

    if (!/^[a-f0-9]{32}$/i.test(salt)) return false;
    if (!/^[a-f0-9]{128}$/i.test(storedKeyHex)) return false;

    const storedKey = Buffer.from(storedKeyHex, "hex");

    const derivedKey = (await scrypt(
      password,
      salt,
      KEY_LENGTH
    )) as Buffer;

    return (
      storedKey.length === derivedKey.length &&
      timingSafeEqual(storedKey, derivedKey)
    );
  } catch {
    return false;
  }
}
