import { spawn } from "node:child_process";

const port = process.env.PORT ?? "10000";
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}
const child = spawn(
  process.execPath,
  ["node_modules/expo/bin/cli", "start", "--web", "--host", "lan", "--port", port],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      EXPO_NO_TELEMETRY: "1",
      EXPO_UNSTABLE_HEADLESS: "1",
      EXPO_NO_WEB_SETUP: "0",
      EXPO_NO_DEPENDENCY_VALIDATION: "0",
      BROWSER: "none",
    },
  },
);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("error", (error) => {
  console.error(error);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
