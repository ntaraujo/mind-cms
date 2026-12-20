import {
  alvosDaConfiguracao,
  chavesMinhaConfiguracao,
  contextoMinhaConfiguracao,
  escopoDoAlvo,
  eventoDominioIdSchema,
  objetoDaSobrescrita,
  resolverCadeiasConfiguracao,
  resolverMinhaConfiguracao,
  sobrescritaIdSchema,
  type AlvoConfiguracao,
  type ContextoAutenticado,
  type ContextoConfiguracao,
  type FiltroSobrescritas,
  type GravarSobrescrita,
  type IdentidadeServicoRecomendacao,
  type RemoverSobrescrita,
  type LerConfiguracao,
  type OrigemSobrescrita,
  type RegistroSobrescrita,
  type SobrescritaConfiguracao,
} from "@mind/contrato";
import { and, asc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { Clock, Data, Effect } from "effect";

import {
  ServicoBanco,
  type BancoComContexto,
  type ContextoBanco,
  type ContextoExecucaoBanco,
  type TransacaoComContexto,
} from "../../src/banco/servico";
import { sobrescritasConfiguracao as tabela } from "./banco";

const mesmoAlvo = (alvo: AlvoConfiguracao) => {
  const { empresaId, alvoId } = escopoDoAlvo(alvo);
  return and(
    eq(tabela.camada, alvo.camada),
    empresaId === null
      ? isNull(tabela.empresaId)
      : eq(tabela.empresaId, empresaId),
    alvoId === null ? isNull(tabela.alvoId) : eq(tabela.alvoId, alvoId),
  );
};

const camposRegistro = { id: tabela.id, registro: tabela.registro };

export const lerConfiguracao = (
  contexto: ContextoBanco,
  entrada: LerConfiguracao,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const agora = yield* Clock.currentTimeMillis;
        const linhas = yield* transacao.consultas
          .select(camposRegistro)
          .from(tabela)
          .where(
            and(
              eq(tabela.chave, entrada.chave),
              or(...alvosDaConfiguracao(entrada.contexto).map(mesmoAlvo)),
            ),
          );
        return resolverCadeiasConfiguracao(
          entrada.chave,
          linhas.map(({ id, registro }) => ({ id, ...registro })),
          agora,
        );
      }),
    );
  });

export const registrarNegacaoMinhaConfiguracao = (
  contexto: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const agora = yield* Clock.currentTimeMillis;
        yield* transacao.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          versao: 1,
          empresa: contexto.empresaId,
          ocorridoEm: new Date(agora).toISOString(),
          tipo: "auditoria.registro_solicitado",
          payload: {
            usuarioId: contexto.usuarioId,
            acao: "acesso_negado",
            recurso: "configuracao.minhaConfiguracao",
          },
        });
      }),
    );
  });

const lerConfiguracaoEfetiva = (
  contexto: ContextoBanco,
  alvo: ContextoConfiguracao,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const agora = yield* Clock.currentTimeMillis;
        const alvos = alvosDaConfiguracao(alvo);
        const linhas = yield* transacao.consultas
          .select(camposRegistro)
          .from(tabela)
          .where(
            and(
              inArray(tabela.chave, chavesMinhaConfiguracao),
              or(...alvos.map(mesmoAlvo)),
            ),
          );
        return resolverMinhaConfiguracao(
          linhas.map(({ id, registro }) => ({ id, ...registro })),
          agora,
        );
      }),
    );
  });

export const lerMinhaConfiguracao = (
  credencial: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
) => lerConfiguracaoEfetiva(credencial, contextoMinhaConfiguracao(credencial));

type AlunoDaConfiguracao = Pick<ContextoAutenticado, "empresaId" | "usuarioId">;

type VinculoAtivoParaConfiguracao = AlunoDaConfiguracao & {
  readonly turmaId:
    | Extract<
        NonNullable<ContextoConfiguracao["recorte"]>,
        { camada: "turma" }
      >["id"]
    | null;
};

type ConsultarVinculoAtivoParaConfiguracao = (
  ator: IdentidadeServicoRecomendacao,
  alvo: AlunoDaConfiguracao,
) => Effect.Effect<VinculoAtivoParaConfiguracao | null, Error>;

class VinculoInvalidoParaConfiguracao extends Data.TaggedError(
  "VinculoInvalidoParaConfiguracao",
)<{}> {}

/** Porta interna de Configuração; a composição fornece o leitor de Identidade. */
export const criarLeitorDeAtribuicoesEfetivas =
  (
    banco: BancoComContexto,
    ator: IdentidadeServicoRecomendacao,
    consultarVinculoAtivo: ConsultarVinculoAtivoParaConfiguracao,
  ) =>
  (alvo: AlunoDaConfiguracao) =>
    Effect.gen(function* () {
      const vinculo = yield* consultarVinculoAtivo(ator, alvo);
      if (
        vinculo === null ||
        vinculo.empresaId !== alvo.empresaId ||
        vinculo.usuarioId !== alvo.usuarioId
      )
        return yield* new VinculoInvalidoParaConfiguracao();

      const { obrigatorios, prioridades } = yield* lerConfiguracaoEfetiva(
        { empresaId: alvo.empresaId, usuarioId: ator.usuarioId },
        {
          ...contextoMinhaConfiguracao(alvo),
          recorte:
            vinculo.turmaId === null
              ? null
              : { camada: "turma", id: vinculo.turmaId },
        },
      ).pipe(Effect.provideService(ServicoBanco, banco));
      return { obrigatorios, prioridades };
    });

export const listarSobrescritas = (
  contexto: ContextoExecucaoBanco,
  filtro: FiltroSobrescritas,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const escopo =
          filtro.alvo !== null
            ? mesmoAlvo(filtro.alvo)
            : "empresaId" in contexto
              ? eq(tabela.empresaId, contexto.empresaId)
              : eq(tabela.camada, "global");
        const linhas = yield* transacao.consultas
          .select(camposRegistro)
          .from(tabela)
          .where(
            and(
              escopo,
              filtro.chave === null
                ? undefined
                : eq(tabela.chave, filtro.chave),
            ),
          )
          .orderBy(asc(tabela.id));
        return linhas.map(({ id, registro }) => ({ id, ...registro }));
      }),
    );
  });

const registrarAlteracao = (
  transacao: TransacaoComContexto,
  { id, alvo, dado }: SobrescritaConfiguracao,
  acao: "gravada" | "removida",
) =>
  Effect.gen(function* () {
    const agora = yield* Clock.currentTimeMillis;
    const envelope = {
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      versao: 1,
      ocorridoEm: new Date(agora).toISOString(),
    };
    const chave = dado.chave;
    if (alvo.camada === "global") {
      yield* transacao.registrarEvento({
        ...envelope,
        tipo: "configuracao.alterada",
        empresa: null,
        payload: { id, alvo, chave, acao },
      });
    } else {
      yield* transacao.registrarEvento({
        ...envelope,
        tipo: "configuracao.alterada",
        empresa: alvo.empresaId,
        payload: { id, alvo, chave, acao },
      });
    }
  });

class SobrescritaNaoRetornada extends Data.TaggedError(
  "SobrescritaNaoRetornada",
)<{ chave: GravarSobrescrita["dado"]["chave"] }> {}

export const gravarSobrescrita = (
  contexto: ContextoExecucaoBanco,
  entrada: GravarSobrescrita,
  origem: OrigemSobrescrita,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    const registro: RegistroSobrescrita = { ...entrada, origem };
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const [gravada] = yield* transacao.consultas
          .insert(tabela)
          .values({
            id: sobrescritaIdSchema.parse(crypto.randomUUID()),
            registro,
          })
          .onConflictDoUpdate({
            target: [
              tabela.chave,
              tabela.camada,
              tabela.empresaId,
              tabela.alvoId,
              tabela.objeto,
            ],
            set: { registro },
            setWhere: ne(tabela.registro, registro),
          })
          .returning(camposRegistro);
        if (gravada !== undefined) {
          const resultado: SobrescritaConfiguracao = {
            id: gravada.id,
            ...gravada.registro,
          };
          yield* registrarAlteracao(transacao, resultado, "gravada");
          return resultado;
        }
        const objeto = objetoDaSobrescrita(entrada.dado);
        // Escrita idêntica: o upsert reteve o lock da linha, sem modificar nem publicar.
        const [existente] = yield* transacao.consultas
          .select(camposRegistro)
          .from(tabela)
          .where(
            and(
              eq(tabela.chave, entrada.dado.chave),
              mesmoAlvo(entrada.alvo),
              objeto === null
                ? isNull(tabela.objeto)
                : eq(tabela.objeto, objeto),
            ),
          );
        if (existente === undefined)
          return yield* new SobrescritaNaoRetornada({
            chave: entrada.dado.chave,
          });
        return { id: existente.id, ...existente.registro };
      }),
    );
  });

export const removerSobrescrita = (
  contexto: ContextoExecucaoBanco,
  entrada: RemoverSobrescrita,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return yield* banco.executar(contexto, (transacao) =>
      Effect.gen(function* () {
        const [removida] = yield* transacao.consultas
          .delete(tabela)
          .where(
            and(
              eq(tabela.id, entrada.id),
              "alvo" in entrada
                ? mesmoAlvo(entrada.alvo)
                : "empresaId" in contexto
                  ? eq(tabela.empresaId, contexto.empresaId)
                  : eq(tabela.camada, "global"),
            ),
          )
          .returning(camposRegistro);
        if (removida === undefined) return { removida: false };
        yield* registrarAlteracao(
          transacao,
          { id: removida.id, ...removida.registro },
          "removida",
        );
        return { removida: true };
      }),
    );
  });
