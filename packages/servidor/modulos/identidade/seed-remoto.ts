import { Effect } from "effect";

import { carregarIdentidadesLocais, lerSenhaDemo } from "./carga-local";

// Só as contas de demonstração, no banco hospedado já migrado. O papel da
// aplicação grava as identidades, como na carga local.
const url = process.env["DATABASE_URL_APP"];
if (url === undefined || url.trim() === "")
  throw new Error("Defina DATABASE_URL_APP");
await Effect.runPromise(
  carregarIdentidadesLocais(
    url,
    {
      aluno: lerSenhaDemo("MIND_DEMO_SENHA_ALUNO"),
      admin: lerSenhaDemo("MIND_DEMO_SENHA_ADMIN"),
      plataforma: lerSenhaDemo("MIND_DEMO_SENHA_PLATAFORMA"),
    },
    new Date(),
  ),
);
console.log(
  `Identidades de demonstração carregadas em ${new URL(url).hostname}.`,
);
