import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

const CLIENT_COOKIE = "nail_client_session";
const SESSION_ISSUER = "atelie-nail";

function applicationSecret() {
  const value = process.env.NAIL_APP_SESSION_SECRET;
  if (!value || value.length < 64) throw new Error("Configure uma chave própria de aplicação com pelo menos 64 caracteres.");
  return value;
}

export function assertAppSecurityConfigured() { applicationSecret(); }

function deriveKey(purpose: string) {
  return scryptSync(applicationSecret(), `atelie-nail:${purpose}:v1`, 32);
}

export function normalizeCpf(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 11 || /^([0-9])\1+$/.test(digits)) return null;
  const sum1 = digits.slice(0, 9).split("").reduce((sum, n, i) => sum + Number(n) * (10 - i), 0);
  const d1 = (sum1 * 10) % 11 % 10;
  const sum2 = digits.slice(0, 10).split("").reduce((sum, n, i) => sum + Number(n) * (11 - i), 0);
  const d2 = (sum2 * 10) % 11 % 10;
  return digits[9] === String(d1) && digits[10] === String(d2) ? digits : null;
}

export function encryptCpf(cpf: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey("cpf-encryption"), iv);
  const encrypted = Buffer.concat([cipher.update(cpf, "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptCpf(envelope: string) {
  const [version, ivPart, tagPart, dataPart] = envelope.split(".");
  if (version !== "v1" || !ivPart || !tagPart || !dataPart) throw new Error("Formato de CPF cifrado inválido.");
  const decipher = createDecipheriv("aes-256-gcm", deriveKey("cpf-encryption"), Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
}

export function cpfLookupHash(cpf: string) {
  return createHmac("sha256", deriveKey("cpf-index")).update(cpf).digest("hex");
}

export function hashOtp(phone: string, code: string) {
  return createHmac("sha256", deriveKey("otp")).update(`${phone}:${code}`).digest("hex");
}

export function safeEqualHex(left: string, right: string) {
  if (!/^[0-9a-f]{64}$/i.test(left) || !/^[0-9a-f]{64}$/i.test(right)) return false;
  return timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
}

export async function createClientSession(clientId: number, provider: "google" | "phone", sessionVersion = 0) {
  const key = new TextEncoder().encode(applicationSecret());
  return new SignJWT({ clientId, provider, sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(SESSION_ISSUER)
    .setAudience(process.env.MANUS_PROJECT_ID || "nailflow")
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(key);
}

export async function readClientSession(token: string | undefined) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(applicationSecret()), {
      issuer: SESSION_ISSUER,
      audience: process.env.MANUS_PROJECT_ID || "nailflow",
      algorithms: ["HS256"],
    });
    if (!Number.isInteger(payload.clientId) || !Number.isInteger(payload.sessionVersion) || (payload.provider !== "google" && payload.provider !== "phone")) return null;
    return { clientId: Number(payload.clientId), provider: payload.provider as "google" | "phone", sessionVersion: Number(payload.sessionVersion) };
  } catch {
    return null;
  }
}

export function clientCookieName() { return CLIENT_COOKIE; }
export const clientCookieOptions = { httpOnly: true, secure: true, sameSite: "none" as const, path: "/" };
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
