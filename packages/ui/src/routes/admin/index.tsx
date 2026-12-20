import { createFileRoute, redirect } from "@tanstack/react-router";

import { recortePadrao } from "../../lib/periodo-painel";

/** O painel começa no Dashboard, no recorte com que ele abre. */
export const Route = createFileRoute("/admin/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/dashboard", search: recortePadrao });
  },
});
