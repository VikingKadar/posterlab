// Isolated local demo. Never load a developer's real integration settings.
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

for (const name of [".env", ".env.local", ".env.development", ".env.development.local"]) {
  if (existsSync(name)) throw new Error("Run the local store in a clean checkout without " + name);
}
const require = createRequire(import.meta.url);
const childEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(?:PATH|PATHEXT|HOME|USERPROFILE|WINDIR|SYSTEMROOT|APPDATA|LOCALAPPDATA|TEMP|TMP|COMSPEC|SYSTEMDRIVE|HOMEDRIVE|HOMEPATH|LANG|TERM|PROGRAMFILES(?:\(X86\))?|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS|NODE_EXTRA_CA_CERTS|NODE_USE_SYSTEM_CA)$/i.test(key)));
const proc = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev",
  "--hostname", "127.0.0.1", "--port", "3282"], {
  stdio: "inherit", windowsHide: true,
  env: {
    ...childEnv, NEXT_TELEMETRY_DISABLED: "1", POSTERLAB_FLOWS: "1",
    OPTIONAL_MEASUREMENT_ENABLED: "false", NEXT_PUBLIC_ALLOW_INDEXING: "false",
    NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3282",
    DATA_DIR: ".data/local-store", RECOVERY_LINK_SECRET: randomBytes(32).toString("hex"),
  }
});
proc.once("exit", code => { process.exitCode = code ?? 1; });
