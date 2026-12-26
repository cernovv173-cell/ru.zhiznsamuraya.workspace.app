import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type ProjectRegistrarCredentials = {
  readonly login: string;
  readonly password: string;
};

export type EncryptedProjectRegistrarCredentials = {
  readonly encryptedPayload: string;
  readonly iv: string;
  readonly authTag: string;
};

const getEncryptionKey = (value: string): Buffer => {
  if (!/^[\da-f]{64}$/iu.test(value)) {
    throw new Error("Credential encryption key must be a 32-byte hex value.");
  }
  return Buffer.from(value, "hex");
};

export const encryptProjectRegistrarCredentials = (
  credentials: ProjectRegistrarCredentials,
  encryptionKey: string,
  projectId: string,
): EncryptedProjectRegistrarCredentials => {
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    "aes-256-gcm",
    getEncryptionKey(encryptionKey),
    iv,
  );
  cipher.setAAD(Buffer.from(projectId, "utf8"));
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(credentials), "utf8"),
    cipher.final(),
  ]);

  return {
    encryptedPayload: encrypted.toString("base64url"),
    iv: iv.toString("base64url"),
    authTag: cipher.getAuthTag().toString("base64url"),
  };
};

export const decryptProjectRegistrarCredentials = (
  encrypted: EncryptedProjectRegistrarCredentials,
  encryptionKey: string,
  projectId: string,
): ProjectRegistrarCredentials => {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(encryptionKey),
    Buffer.from(encrypted.iv, "base64url"),
  );
  decipher.setAAD(Buffer.from(projectId, "utf8"));
  decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(encrypted.encryptedPayload, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  const parsed: unknown = JSON.parse(plaintext);

  if (
    !parsed ||
    typeof parsed !== "object" ||
    !("login" in parsed) ||
    typeof parsed.login !== "string" ||
    !("password" in parsed) ||
    typeof parsed.password !== "string"
  ) {
    throw new Error("Stored project credentials are invalid.");
  }

  return { login: parsed.login, password: parsed.password };
};
