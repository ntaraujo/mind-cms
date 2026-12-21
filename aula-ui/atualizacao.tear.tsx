import { assert, choice, reply, test } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import React from "../../mind-cms/packages/ui/node_modules/react";
import { createRoot } from "../../mind-cms/packages/ui/node_modules/react-dom/client";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from "../../mind-cms/packages/ui/node_modules/@tanstack/react-router";
import { Route as Aula } from "../../mind-cms/packages/ui/src/routes/_aluno/aulas.$aulaId";
import { criarRotasVisaoAluno } from "../../mind-cms/packages/mock/src/visao-aluno";
import { Route as Aluno } from "../../mind-cms/packages/ui/src/routes/_aluno";

export default test({
  id: "falha-atualizacao-apos-conclusao",
  maxSteps: 4,
  hosts: {
    ui: browser({
      act: async (page, a) => {
        if (a.kind === "concluir")
          await page
            .getByRole("button", { name: "Marcar como concluída" })
            .click();
        if (a.kind === "curso")
          await page.getByRole("link", { name: "Curso fictício" }).click();
        if (a.kind === "retornar")
          await page.getByRole("link", { name: "Voltar à aula A" }).click();
      },
      observe: (page) =>
        page.evaluate(() => ({
          titulo: document.querySelector("h1")?.textContent,
          texto: document.body.innerText,
          concluir: [...document.querySelectorAll("button")].some(
            (b) =>
              b.textContent?.includes("Marcar como concluída") && !b.disabled,
          ),
          processando:
            document.querySelector("button svg.animate-spin") !== null,
          pendente: document
            .querySelector("article footer")
            ?.getAttribute("aria-busy"),
        })),
    }),
  },
  services: ["api"],
  state: () => ({ fase: 0, resultado: "" }),
  choices(w) {
    if (w.state.fase === 0) return [choice({ ui: { kind: "concluir" } })];
    if (w.state.fase === 1) return [choice({ ui: { kind: "curso" } })];
    if (w.state.fase === 2) return [choice({ ui: { kind: "retornar" } })];
    if (w.state.fase === 3 && w.calls.length)
      return [
        choice({
          api: {
            call: w.calls[0].id,
            part: reply.json(200, { resultado: "certificado" }),
            resultado: "certificado",
          },
        }),
      ];
    return [];
  },
  act(w, a) {
    w.state.fase++;
    if ("ui" in a) w.hosts.ui.send(a.ui);
    else {
      w.state.resultado = a.api.resultado;
      w.services.api.reply(a.api.call, a.api.part);
    }
  },
  check(w) {
    const s = w.snapshots.ui;
    if (w.state.fase === 0)
      assert(s.concluir, "aula-inicial-disponivel", JSON.stringify(s));
    if (w.state.fase === 2)
      assert(s.titulo === "Curso fictício", "curso-exibido");
    if (w.state.fase === 3)
      assert(
        s.titulo === "Aula A" && !s.concluir,
        "aula-a-pendente-apos-retorno",
      );
    if (w.state.fase === 4) {
      assert(
        s.texto.includes("Você concluiu o curso."),
        "certificado-preservado",
      );
      assert(
        s.texto.includes("A aula foi concluída, mas não conseguimos atualizar"),
        "falha-atualizacao-visivel",
        JSON.stringify(s),
      );
      assert(
        !s.texto.includes("falha interna fictícia"),
        "causa-atualizacao-nao-exposta",
      );
      assert(
        !s.processando,
        "falha-atualizacao-libera-pendencia",
        JSON.stringify(s),
      );
      assert(
        s.pendente === "false",
        "falha-atualizacao-encerra-pendencia",
        JSON.stringify(s),
      );
      assert(
        s.texto.includes("Aula concluída."),
        "conclusao-confirmada-visivel",
        JSON.stringify(s),
      );
      assert(
        !s.concluir,
        "conclusao-confirmada-nao-repetida",
        JSON.stringify(s),
      );
    }
  },
});

export function mount(root, ctx) {
  const curso = {
    id: "curso-1",
    titulo: "Curso fictício",
    jornada: { pilar: "flow", nome: "Jornada fictícia", tema: "Tema" },
  };
  let concluida = false;
  const cliente = {
    identidade: {
      sessaoAtual: async () => ({ papeis: ["aluno"] }),
      perfil: async () => ({ nome: "Estudante fictício" }),
    },
    notificacoes: {
      caixa: async () => ({ naoLidas: 0 }),
      acompanhar: async () =>
        (async function* () {
          await new Promise(() => {});
        })(),
    },
    conteudo: {
      aula: async ({ aulaId }) => ({
        aula: {
          id: aulaId,
          titulo: aulaId === "aula-a" ? "Aula A" : "Aula B",
          tipo: "texto",
          duracaoMinutos: 5,
          blocos: [],
        },
        curso,
        modulo: { posicao: 1, titulo: "Módulo" },
        anterior:
          aulaId === "aula-b" ? { id: "aula-a", titulo: "Aula A" } : null,
        proxima:
          aulaId === "aula-a" ? { id: "aula-b", titulo: "Aula B" } : null,
      }),
    },
    progresso: {
      daAula: async ({ aulaId }) => ({
        tipo: "texto",
        situacao:
          aulaId === "aula-a" && concluida ? "concluida" : "nao_iniciada",
      }),
      meu: async () => ({ reflexoes: [] }),
      concluirAulaTexto: async ({ aulaId }) => {
        const r = await (
          await fetch(`${ctx.urls.api}/concluir/${aulaId}`, { method: "POST" })
        ).json();
        if (r.resultado === "erro") {
          const rotas = criarRotasVisaoAluno(() => ({ handler: (fn) => fn }), {
            saida: { registrar: () => {} },
          });
          try {
            await rotas.inicioDoAluno({
              context: { papeis: [], empresaId: "empresa", usuarioId: "aluno" },
              input: { usuarioId: "aluno" },
            });
          } catch (erro) {
            erro.defined = true;
            throw erro;
          }
        }
        concluida = true;
        return {
          certificadosEmitidos:
            r.resultado === "certificado" ? [{ tipo: "curso" }] : [],
        };
      },
    },
  };
  const raiz = createRootRoute({
    component: Outlet,
    beforeLoad: () => ({ cliente }),
  });
  const aluno = Aluno.update({ getParentRoute: () => raiz, id: "/_aluno" });
  const aula = Aula.update({
    getParentRoute: () => aluno,
    id: "/aulas/$aulaId",
    path: "/aulas/$aulaId",
  });
  const cursoRoute = createRoute({
    getParentRoute: () => aluno,
    path: "/cursos/$cursoId",
    component: () =>
      React.createElement(
        "div",
        null,
        React.createElement("h1", null, "Curso fictício"),
        React.createElement(
          Link,
          { to: "/aulas/$aulaId", params: { aulaId: "aula-a" } },
          "Voltar à aula A",
        ),
      ),
  });
  const router = createRouter({
    routeTree: raiz.addChildren([aluno.addChildren([aula, cursoRoute])]),
    history: createMemoryHistory({ initialEntries: ["/aulas/aula-a"] }),
  });
  router.invalidate = async () => {
    throw new Error("falha interna fictícia");
  };
  createRoot(root).render(React.createElement(RouterProvider, { router }));
}
