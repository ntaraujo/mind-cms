import {
  alvosDaConfiguracao,
  chaveDoAlvoConfiguracao,
  configuracaoContrato,
  configuracaoEscoposApi,
  contextoMinhaConfiguracao,
  cursoIdSchema,
  empresaIdSchema,
  objetoDaSobrescrita,
  resolverCadeiasConfiguracao,
  resolverEscalar,
  resolverMinhaConfiguracao,
  sobrescritaIdSchema,
  usuarioIdSchema,
  type CredencialGestao,
  type ContextoConfiguracao,
  type EmpresaId,
  type GravarSobrescrita,
  type LerBemEstarLigado,
  type LerConfiguracao,
  type OrigemSobrescrita,
  type Sobrescrita,
  type UsuarioId,
} from "@mind/contrato";

import { Effect } from "effect";

import type { Definidores } from "./contexto";
import type { SaidaEventos } from "./saida";

const indexar = (registro: GravarSobrescrita) =>
  JSON.stringify([
    registro.dado.chave,
    chaveDoAlvoConfiguracao(registro.alvo),
    objetoDaSobrescrita(registro.dado),
  ]);

const autorizar = (
  credencial: CredencialGestao,
  escopo: keyof typeof configuracaoEscoposApi,
  empresaId: EmpresaId | null,
): OrigemSobrescrita | null => {
  if (credencial.tipo === "chave-api") {
    const { contexto } = credencial;
    return empresaId === contexto.empresaId &&
      contexto.escopos.includes(configuracaoEscoposApi[escopo])
      ? { tipo: "chaveApi", chaveApiId: contexto.chaveApiId }
      : null;
  }
  const { contexto } = credencial;
  return contexto.papeis.includes("plataforma") ||
    (contexto.papeis.includes("admin") && empresaId === contexto.empresaId)
    ? { tipo: "usuario", usuarioId: contexto.usuarioId }
    : null;
};

const dataEmDias = (inicio: Date, dias: number) => {
  const dia = new Date(inicio);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
};

const semearAtribuicoes = (inicio: Date): readonly Sobrescrita[] =>
  [
    {
      empresa: "empresa-lumen",
      curso: "curso-conversas-dificeis",
      dias: 12,
      textoVisivel: "Pedido para todas as lideranças até o fim do ciclo",
    },
    {
      empresa: "empresa-ponte",
      curso: "curso-riscos-psicossociais-no-trabalho",
      dias: 40,
      textoVisivel: null,
    },
  ].map(({ empresa, curso, dias, textoVisivel }, indice) => ({
    id: sobrescritaIdSchema.parse(`sobrescrita-demo-${indice + 1}`),
    alvo: { camada: "empresa", empresaId: empresaIdSchema.parse(empresa) },
    dado: {
      chave: "trilhaObrigatoria",
      valor: {
        objeto: { tipo: "curso", cursoId: cursoIdSchema.parse(curso) },
        prazoEm: dataEmDias(inicio, dias),
      },
    },
    origem: { tipo: "codigo" },
    expiraEm: null,
    textoVisivel: textoVisivel,
  }));

const semearBemEstar = ["empresa-lumen", "empresa-ponte"].map(
  (id): Sobrescrita => ({
    id: sobrescritaIdSchema.parse(`sobrescrita-bem-estar-${id}`),
    dado: { chave: "bemEstarLigado", valor: true },
    alvo: { camada: "empresa", empresaId: empresaIdSchema.parse(id) },
    origem: {
      tipo: "usuario",
      usuarioId: usuarioIdSchema.parse("usuario-equipe-plataforma"),
    },
    expiraEm: null,
    textoVisivel: null,
  }),
);

export const criarMockConfiguracao = (
  { autenticada, comSessaoOuChaveApi }: Definidores,
  saida: SaidaEventos,
  inicio: Date,
) => {
  const registros = new Map(
    [...semearBemEstar, ...semearAtribuicoes(inicio)].map((r) => [r.id, r]),
  );
  const porIdentidade = new Map(
    [...registros.values()].map((r) => [indexar(r), r.id]),
  );
  const candidatos = (contexto: ContextoConfiguracao) => {
    const alvos = new Set(
      alvosDaConfiguracao(contexto).map(chaveDoAlvoConfiguracao),
    );
    return [...registros.values()].filter((r) =>
      alvos.has(chaveDoAlvoConfiguracao(r.alvo)),
    );
  };
  const resolver = ({ chave, contexto }: LerConfiguracao, agora: number) => {
    return resolverCadeiasConfiguracao(
      chave,
      candidatos(contexto).filter((registro) => registro.dado.chave === chave),
      agora,
    );
  };

  const efetivas = (empresaId: EmpresaId, alunoId: UsuarioId, agora: Date) => {
    const contexto = { empresaId, recorte: null, alunoId };
    return [
      ...resolver({ chave: "prioridadeTrilha", contexto }, agora.getTime()),
      ...resolver({ chave: "trilhaObrigatoria", contexto }, agora.getTime()),
    ].flatMap(({ vencedora }) => ("id" in vencedora ? [vencedora] : []));
  };

  const lerBemEstarLigado: LerBemEstarLigado = ({ empresaId }) =>
    Effect.sync(() =>
      resolverEscalar(
        "bemEstarLigado",
        candidatos({ empresaId, recorte: null, alunoId: null }),
        Date.now(),
      ),
    );

  const registrarAlteracao = (
    { id, alvo, dado }: Sobrescrita,
    acao: "gravada" | "removida",
  ) => {
    const agora = new Date();
    const chave = dado.chave;
    if (alvo.camada === "global") {
      saida.registrarConfiguracaoGlobal(agora, { id, alvo, chave, acao });
      return;
    }
    saida.registrar(alvo.empresaId, agora, {
      tipo: "configuracao.alterada",
      payload: { id, alvo, chave, acao },
    });
  };

  const registrarNegacao = (
    credencial: CredencialGestao,
    rota: keyof typeof configuracaoContrato,
  ) => {
    if (credencial.tipo !== "sessao") return;
    saida.registrar(credencial.contexto.empresaId, new Date(), {
      tipo: "auditoria.registro_solicitado",
      payload: {
        usuarioId: credencial.contexto.usuarioId,
        acao: "acesso_negado",
        recurso: `configuracao.${rota}`,
      },
    });
  };

  const router = {
    minhaConfiguracao: autenticada(
      configuracaoContrato.minhaConfiguracao,
    ).handler(({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("aluno")) {
            registrarNegacao(
              { tipo: "sessao", contexto: context },
              "minhaConfiguracao",
            );
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          return resolverMinhaConfiguracao(
            candidatos(contextoMinhaConfiguracao(context)),
            Date.now(),
          );
        }),
      ),
    ),
    cadeia: comSessaoOuChaveApi(configuracaoContrato.cadeia).handler(
      ({ context: { credencial }, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const leitura =
              "contexto" in input
                ? input
                : {
                    chave: input.chave,
                    contexto: {
                      empresaId: credencial.contexto.empresaId,
                      recorte: null,
                      alunoId: input.usuarioId,
                    },
                  };
            if (
              autorizar(credencial, "ler", leitura.contexto.empresaId) === null
            ) {
              registrarNegacao(credencial, "cadeia");
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            return resolver(leitura, Date.now());
          }),
        ),
    ),
    sobrescritas: comSessaoOuChaveApi(
      configuracaoContrato.sobrescritas,
    ).handler(({ context: { credencial }, input, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const alvo = input.alvo;
          const empresaId =
            alvo === null
              ? credencial.contexto.empresaId
              : alvo.camada === "global"
                ? null
                : alvo.empresaId;
          if (autorizar(credencial, "ler", empresaId) === null) {
            registrarNegacao(credencial, "sobrescritas");
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          return [...registros.values()].filter(
            (r) =>
              (input.chave === null || r.dado.chave === input.chave) &&
              (alvo === null
                ? r.alvo.camada !== "global" && r.alvo.empresaId === empresaId
                : chaveDoAlvoConfiguracao(r.alvo) ===
                  chaveDoAlvoConfiguracao(alvo)),
          );
        }),
      ),
    ),
    gravarSobrescrita: comSessaoOuChaveApi(
      configuracaoContrato.gravarSobrescrita,
    ).handler(({ context: { credencial }, input, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const { alvo } = input;
          const origem = autorizar(
            credencial,
            "alterar",
            alvo.camada === "global" ? null : alvo.empresaId,
          );
          if (origem === null) {
            registrarNegacao(credencial, "gravarSobrescrita");
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          const chave = indexar(input);
          const anteriorId = porIdentidade.get(chave);
          const anterior =
            anteriorId === undefined ? undefined : registros.get(anteriorId);
          if (
            anterior !== undefined &&
            JSON.stringify(anterior.dado) === JSON.stringify(input.dado) &&
            anterior.expiraEm === input.expiraEm &&
            anterior.textoVisivel === input.textoVisivel &&
            JSON.stringify(anterior.origem) === JSON.stringify(origem)
          )
            return anterior;
          const registro: Sobrescrita = {
            ...input,
            id:
              anterior === undefined
                ? sobrescritaIdSchema.parse(crypto.randomUUID())
                : anterior.id,
            origem,
          };
          registros.set(registro.id, registro);
          porIdentidade.set(chave, registro.id);
          registrarAlteracao(registro, "gravada");
          return registro;
        }),
      ),
    ),
    removerSobrescrita: comSessaoOuChaveApi(
      configuracaoContrato.removerSobrescrita,
    ).handler(({ context: { credencial }, input, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const alvo = "alvo" in input ? input.alvo : null;
          const empresaId =
            alvo === null
              ? credencial.contexto.empresaId
              : alvo.camada === "global"
                ? null
                : alvo.empresaId;
          if (autorizar(credencial, "alterar", empresaId) === null) {
            registrarNegacao(credencial, "removerSobrescrita");
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          const reg = registros.get(input.id);
          if (
            reg === undefined ||
            (alvo === null
              ? reg.alvo.camada === "global" || reg.alvo.empresaId !== empresaId
              : chaveDoAlvoConfiguracao(reg.alvo) !==
                chaveDoAlvoConfiguracao(alvo))
          )
            return { removida: false };
          registros.delete(input.id);
          porIdentidade.delete(indexar(reg));
          registrarAlteracao(reg, "removida");
          return { removida: true };
        }),
      ),
    ),
  };
  return { router, lerBemEstarLigado, efetivas, candidatos };
};
