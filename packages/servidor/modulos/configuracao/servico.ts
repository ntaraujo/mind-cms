import {
  eventoDominioIdSchema,
  padroesConfiguracao,
  type AlvoConfiguracao,
  type ConfiguracaoResolvida,
  type GravarSobrescrita,
  type IdentificadorSobrescrita,
  type LerConfiguracao,
  type OrigemSobrescrita,
  type PassoConfiguracao,
  type SobrescritaConfiguracao,
} from "@mind/contrato";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { Clock, Effect } from "effect";

import {
  ServicoBanco,
  type ContextoBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { sobrescritasConfiguracao as tabela } from "./banco";

const mesmoAlvo = (alvo: AlvoConfiguracao) => {
  if (alvo.camada === "global") {
    return and(eq(tabela.camada, alvo.camada), isNull(tabela.empresaId));
  }

  const id =
    alvo.camada === "turma"
      ? alvo.turmaId
      : alvo.camada === "trilha"
        ? alvo.trilhaId
        : alvo.camada === "aluno"
          ? alvo.alunoId
          : null;
  return and(
    eq(tabela.camada, alvo.camada),
    eq(tabela.empresaId, alvo.empresaId),
    id === null ? isNull(tabela.alvoId) : eq(tabela.alvoId, id),
  );
};

const ordem = {
  global: 1,
  empresa: 2,
  turma: 3,
  trilha: 3,
  aluno: 4,
} satisfies Record<AlvoConfiguracao["camada"], number>;

export const lerConfiguracao = (
  contexto: ContextoBanco,
  chave: LerConfiguracao["chave"],
  recorte: LerConfiguracao["contexto"]["recorte"],
  alunoId: LerConfiguracao["contexto"]["alunoId"],
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const agora = yield* Clock.currentTimeMillis;
        const { empresaId } = contexto;
        const alvos: AlvoConfiguracao[] = [
          { camada: "global" },
          { camada: "empresa", empresaId },
        ];
        if (recorte?.camada === "turma") {
          alvos.push({ camada: "turma", empresaId, turmaId: recorte.id });
        }
        if (recorte?.camada === "trilha") {
          alvos.push({ camada: "trilha", empresaId, trilhaId: recorte.id });
        }
        if (alunoId !== null) {
          alvos.push({ camada: "aluno", empresaId, alunoId });
        }

        const linhas = yield* transacao.consultas
          .select({ registro: tabela.registro })
          .from(tabela)
          .where(and(eq(tabela.chave, chave), or(...alvos.map(mesmoAlvo))));
        const vigentes = linhas
          .map(({ registro }) => registro)
          .filter(
            ({ expiraEm }) => expiraEm === null || Date.parse(expiraEm) > agora,
          )
          .sort((a, b) => ordem[a.alvo.camada] - ordem[b.alvo.camada]);

        const padrao: PassoConfiguracao = {
          dado: padroesConfiguracao[chave],
          alvo: { camada: "padrao" },
          origem: { tipo: "codigo" },
          expiraEm: null,
          textoVisivel: null,
        };
        const cadeia = [padrao, ...vigentes];
        return {
          vencedora: vigentes.reduce<PassoConfiguracao>(
            (_, passo) => passo,
            padrao,
          ),
          cadeia,
        } satisfies ConfiguracaoResolvida;
      }),
    );
  });

const habilitarAlteracaoGlobal = (
  transacao: TransacaoComContexto,
  alvo: AlvoConfiguracao,
) =>
  alvo.camada === "global"
    ? transacao.consultas
        .execute(sql`select set_config('app.configuracao_global', 'sim', true)`)
        .pipe(Effect.asVoid)
    : Effect.void;

const registrarAlteracao = (
  transacao: TransacaoComContexto,
  contexto: ContextoBanco,
  entrada: IdentificadorSobrescrita,
  acao: "gravada" | "removida",
) =>
  Effect.gen(function* () {
    const agora = yield* Clock.currentTimeMillis;
    yield* transacao.registrarEvento({
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      tipo: "configuracao.alterada",
      versao: 1,
      empresa: contexto.empresaId,
      ocorridoEm: new Date(agora).toISOString(),
      payload: { ...entrada, acao },
    });
  });

export const gravarSobrescrita = (
  contexto: ContextoBanco,
  entrada: GravarSobrescrita,
  origem: OrigemSobrescrita,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    const registro: SobrescritaConfiguracao = { ...entrada, origem };
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* habilitarAlteracaoGlobal(transacao, entrada.alvo);
        yield* transacao.consultas
          .insert(tabela)
          .values({ registro })
          .onConflictDoUpdate({
            target: [
              tabela.chave,
              tabela.camada,
              tabela.empresaId,
              tabela.alvoId,
            ],
            set: { registro },
          });
        yield* registrarAlteracao(
          transacao,
          contexto,
          { alvo: entrada.alvo, chave: entrada.dado.chave },
          "gravada",
        );
        return registro;
      }),
    );
  });

export const removerSobrescrita = (
  contexto: ContextoBanco,
  entrada: IdentificadorSobrescrita,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        yield* habilitarAlteracaoGlobal(transacao, entrada.alvo);
        const removidas = yield* transacao.consultas
          .delete(tabela)
          .where(and(eq(tabela.chave, entrada.chave), mesmoAlvo(entrada.alvo)))
          .returning({ chave: tabela.chave });
        const removida = removidas.length > 0;
        if (removida) {
          yield* registrarAlteracao(transacao, contexto, entrada, "removida");
        }
        return { removida };
      }),
    );
  });
