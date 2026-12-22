import {
  aplicarMascaramento,
  categoriaDadoPessoalSchema,
  type ContagensMascaramentoSaida,
  type ContextoAutenticado,
  type EmpresaId,
  type MascararTextoEntrada,
} from "@mind/contrato";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import {
  EscopoAuditoriaNaoEncontrado,
  exigirPlataforma,
  gravarAuditoria,
  type ConsultarEmpresaParaAuditoria,
} from "./auditoria";
import { contagensMascaramento } from "./schema";

export const mascararTexto = (
  contexto: ContextoAutenticado,
  entrada: MascararTextoEntrada,
) =>
  Effect.gen(function* () {
    const { saida, contagens } = aplicarMascaramento(entrada.texto);
    if (contagens.size === 0) return saida;

    const banco = yield* ServicoBanco;
    yield* banco.executar(contexto, (transacao) =>
      transacao.consultas
        .insert(contagensMascaramento)
        .values(
          Array.from(contagens, ([categoria, quantidade]) => ({
            empresaId: contexto.empresaId,
            categoria,
            quantidade,
          })),
        )
        .onConflictDoUpdate({
          target: [
            contagensMascaramento.empresaId,
            contagensMascaramento.categoria,
          ],
          set: {
            quantidade: sql`${contagensMascaramento.quantidade} + excluded.quantidade`,
          },
        }),
    );
    return saida;
  });

/**
 * As contagens de mascaramento de uma empresa, para a equipe da plataforma.
 * Só números por categoria: o dado original nunca é guardado. Uma categoria
 * sem linha nunca foi mascarada nessa empresa, e vem com zero.
 */
export const lerContagensMascaramento = (
  contexto: ContextoAutenticado,
  empresaId: EmpresaId,
  empresaExiste: ConsultarEmpresaParaAuditoria,
) =>
  Effect.gen(function* () {
    const recurso = "privacidade.contagensMascaramento";
    yield* exigirPlataforma(contexto, recurso);
    const existe = yield* empresaExiste(empresaId).pipe(
      Effect.timeout("10 seconds"),
    );
    const banco = yield* ServicoBanco;
    if (!existe) {
      const negacao = new EscopoAuditoriaNaoEncontrado();
      yield* banco
        .executar(contexto, (tx) =>
          gravarAuditoria(
            tx,
            contexto,
            { acao: "acesso_negado", recurso },
            new Date(),
            "rota_privacidade",
          ),
        )
        .pipe(
          Effect.mapError(
            (erro) =>
              new AggregateError(
                [negacao, erro],
                "Falha ao auditar acesso negado",
              ),
          ),
        );
      return yield* negacao;
    }
    const escopo = { empresaId, usuarioId: contexto.usuarioId };
    yield* banco.executar(escopo, (tx) =>
      gravarAuditoria(
        tx,
        escopo,
        { acao: "leitura_sensivel", recurso },
        new Date(),
        "rota_privacidade",
      ),
    );
    const linhas = yield* banco.executar(escopo, (transacao) =>
      transacao.consultas
        .select({
          categoria: contagensMascaramento.categoria,
          quantidade: contagensMascaramento.quantidade,
        })
        .from(contagensMascaramento),
    );
    const contagens: ContagensMascaramentoSaida["contagens"] =
      categoriaDadoPessoalSchema.options.map((categoria) => ({
        categoria,
        quantidade: linhas
          .filter((linha) => linha.categoria === categoria)
          .reduce((soma, linha) => soma + linha.quantidade, 0),
      }));
    return { contagens } satisfies ContagensMascaramentoSaida;
  });
