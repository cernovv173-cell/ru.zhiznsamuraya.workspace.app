import { randomBytes, scryptSync } from "node:crypto";
import {
  chmodSync,
  lstatSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { emitKeypressEvents } from "node:readline";

const ENV_PATH = ".env";
const SCRYPT_OPTIONS = { N: 32_768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };

const readHidden = (prompt) =>
  new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== "function") {
      reject(new Error("Запустите команду в интерактивном терминале."));
      return;
    }

    emitKeypressEvents(input);
    const wasRaw = input.isRaw;
    let value = "";
    process.stdout.write(prompt);
    input.setRawMode(true);
    input.resume();

    const finish = (error) => {
      input.off("keypress", onKeypress);
      input.setRawMode(wasRaw ?? false);
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };

    const onKeypress = (character, key = {}) => {
      if (key.ctrl && key.name === "c") {
        finish(new Error("Отменено."));
      } else if (key.name === "return" || key.name === "enter") {
        finish();
      } else if (key.name === "backspace") {
        value = Array.from(value).slice(0, -1).join("");
      } else if (character && !key.ctrl && !key.meta) {
        value += character;
      }
    };

    input.on("keypress", onKeypress);
  });

const setEnvValue = (lines, key, value) => {
  const matcher = new RegExp(`^\\s*${key}\\s*=`);
  const first = lines.findIndex((line) => matcher.test(line));
  const next = lines.filter((line) => !matcher.test(line));
  const replacement = `${key}=${value}`;
  next.splice(
    first < 0 ? next.length : Math.min(first, next.length),
    0,
    replacement,
  );
  return next;
};

const main = async () => {
  let current = "";
  try {
    const info = lstatSync(ENV_PATH);
    if (!info.isFile() || info.isSymbolicLink()) {
      throw new Error("Файл .env должен быть обычным локальным файлом.");
    }
    current = readFileSync(ENV_PATH, "utf8");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  let password = await readHidden(
    "Новый пароль администратора (минимум 8 символов): ",
  );
  const confirmation = await readHidden("Повторите пароль: ");
  if (password.length < 8 || password.trim().length < 8) {
    password = "";
    throw new Error(
      "Пароль должен содержать не менее 8 непробельных символов.",
    );
  }
  if (password !== confirmation) {
    password = "";
    throw new Error("Пароли не совпали; файл настроек не изменён.");
  }

  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, SCRYPT_OPTIONS);
  password = "";

  let lines = current.replace(/\r\n/gu, "\n").split("\n");
  lines = lines.filter((line) => !/^\s*ADMIN_PASSWORD\s*=/u.test(line));
  lines = setEnvValue(lines, "ADMIN_PASSWORD_SALT", salt.toString("hex"));
  lines = setEnvValue(lines, "ADMIN_PASSWORD_HASH", hash.toString("hex"));

  const secretLine = lines.find((line) => /^\s*SESSION_SECRET\s*=/u.test(line));
  const sessionSecret = secretLine?.slice(secretLine.indexOf("=") + 1).trim();
  if (
    !sessionSecret ||
    sessionSecret.length < 64 ||
    /replace|placeholder/iu.test(sessionSecret)
  ) {
    lines = setEnvValue(
      lines,
      "SESSION_SECRET",
      randomBytes(48).toString("base64url"),
    );
  }

  const content = `${lines.join("\n").replace(/\n*$/u, "")}\n`;
  const temporaryPath = join(
    dirname(ENV_PATH),
    `.env.${process.pid}.${randomBytes(6).toString("hex")}.tmp`,
  );
  writeFileSync(temporaryPath, content, {
    encoding: "utf8",
    mode: 0o600,
    flag: "wx",
  });
  renameSync(temporaryPath, ENV_PATH);
  chmodSync(ENV_PATH, 0o600);
  process.stdout.write(
    "Пароль сохранён как salted scrypt-хеш; открытый пароль в .env не записывается.\n",
  );
};

main().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : "Не удалось обновить пароль."}\n`,
  );
  process.exitCode = 1;
});
