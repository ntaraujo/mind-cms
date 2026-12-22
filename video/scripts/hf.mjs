// Roda o CLI do HyperFrames deste projeto sem enviar telemetria.
// Uso: node scripts/hf.mjs <comando> [opções], por exemplo `node scripts/hf.mjs render`.
// HYPERFRAMES_BROWSER_PATH, se definida, aponta um Chrome já instalado.

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const cli = join(dirname(createRequire(import.meta.url).resolve("hyperframes/package.json")), "bin", "hyperframes.mjs");
const r = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
  cwd: raiz,
  stdio: "inherit",
  env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1" },
});
process.exit(r.status ?? 1);
