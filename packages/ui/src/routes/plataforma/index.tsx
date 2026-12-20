import { createFileRoute, redirect } from "@tanstack/react-router";

/** O painel abre em Cursos e jornadas, a primeira tela do menu. */
export const Route = createFileRoute("/plataforma/")({
  beforeLoad: () => {
    throw redirect({ to: "/plataforma/cursos" });
  },
});
