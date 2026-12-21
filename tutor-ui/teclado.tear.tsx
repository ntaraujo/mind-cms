import { choice, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../../mind-cms/packages/ui/src/componentes/ui/sheet";

export default test({
  id: "sonda-teclado",
  maxSteps: 1,
  hosts: {
    ui: browser({
      act: async (page) => {
        await page.keyboard.press("Tab");
        await page.keyboard.press("Enter");
      },
      observe: (page) =>
        page.evaluate(() => ({ texto: document.body.innerText })),
    }),
  },
  choices: () => [choice({ ui: { kind: "abrir" } })],
  act: (w, a) => w.hosts.ui.send(a.ui),
});

export function mount(root) {
  createRoot(root).render(
    <Sheet>
      <SheetTrigger>Abrir</SheetTrigger>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>Tutor</SheetTitle>
          <SheetDescription>Aula fictícia.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>,
  );
}
