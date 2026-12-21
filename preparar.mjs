import { realpathSync, symlinkSync } from "node:fs";
import { join } from "node:path";

const react = realpathSync(
  join(import.meta.dir, "../mind-cms/packages/ui/node_modules/react"),
);
const destino = join(import.meta.dir, "node_modules/react");
symlinkSync(react, destino, process.platform === "win32" ? "junction" : "dir");
if (realpathSync(destino) !== react)
  throw new Error("Link do React divergente");
console.log("React do Mind vinculado ao ambiente externo do Tear.");
