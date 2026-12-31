import { afterEach, describe, expect, it, vi } from "vitest";
import { createClientSession, cpfLookupHash, decryptCpf, encryptCpf, normalizeCpf, readClientSession } from "./security";

const TEST_KEY = "s".repeat(64);
const VALID_CPF_FIXTURE = "52998224725";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("client identity security", () => {
  it("accepts a checksum-valid CPF and rejects repeated or invalid digits", () => {
    expect(normalizeCpf("529.982.247-25")).toBe(VALID_CPF_FIXTURE);
    expect(normalizeCpf("111.111.111-11")).toBeNull();
    expect(normalizeCpf("529.982.247-24")).toBeNull();
  });

  it("encrypts CPF at rest and indexes it with an HMAC", () => {
    vi.stubEnv("NAIL_APP_SESSION_SECRET", TEST_KEY);
    const ciphertext = encryptCpf(VALID_CPF_FIXTURE);
    expect(ciphertext).not.toContain(VALID_CPF_FIXTURE);
    expect(decryptCpf(ciphertext)).toBe(VALID_CPF_FIXTURE);
    expect(cpfLookupHash(VALID_CPF_FIXTURE)).toMatch(/^[0-9a-f]{64}$/);
    expect(cpfLookupHash(VALID_CPF_FIXTURE)).toBe(cpfLookupHash(VALID_CPF_FIXTURE));
  });

  it("uses the dedicated application secret, not the platform signing key", () => {
    vi.stubEnv("MANUS_JWT_SECRET", "platform-session-secret-for-other-purpose");
    vi.stubEnv("NAIL_APP_SESSION_SECRET", "short");
    expect(() => encryptCpf(VALID_CPF_FIXTURE)).toThrow(/64 caracteres/);
  });

  it("signs client sessions with an application-specific audience and expiry", async () => {
    vi.stubEnv("NAIL_APP_SESSION_SECRET", TEST_KEY);
    vi.stubEnv("MANUS_PROJECT_ID", "nail-test-project");
    const token = await createClientSession(17, "google");
    await expect(readClientSession(token)).resolves.toEqual({ clientId: 17, provider: "google", sessionVersion: 0 });
    await expect(readClientSession("invalid-token")).resolves.toBeNull();
  });
});
