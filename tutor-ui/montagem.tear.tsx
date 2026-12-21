import { choice, env, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import {
  Sheet,
  SheetTrigger,
} from "../../mind-cms/packages/ui/src/componentes/ui/sheet";

export default test({
  id: "sonda-montagem",
  maxSteps: 1,
  hosts: {
    ui: browser({
      act: async () => {},
      observe: (page) => page.evaluate(() => document.body.innerText),
    }),
  },
  choices: () => [choice(env.advance(1))],
});

export function mount(root) {
  createRoot(root).render(
    <Sheet>
      <SheetTrigger>Abrir</SheetTrigger>
    </Sheet>,
  );
}
