import { eventoDominioIdSchema } from "@mind/contrato";
import type {
  AulaId,
  Certificado,
  ContextoAutenticado,
  PaginaEntrada,
} from "@mind/contrato";
import { Effect } from "effect";

import { projetarSemana, segundosAssistidos } from "./dominio";
import { projetarCurso, type DependenciasLeituraProgresso } from "./leitura";
import { FalhaProgresso } from "./portas";
import { criarRepositorioProgresso } from "./repositorio";

export interface DependenciasMeuProgresso extends DependenciasLeituraProgresso {
  readonly metaPadrao: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<number, FalhaProgresso>;
}

export const criarLerMeuProgresso =
  ({ abrirBanco, curso, limiteVideo, metaPadrao }: DependenciasMeuProgresso) =>
  (contexto: ContextoAutenticado) =>
    Effect.scoped(
      Effect.gen(function* () {
        if (!contexto.papeis.includes("aluno")) {
          return yield* new FalhaProgresso({
            tipo: "sem_permissao",
            causa: new Error("A leitura pertence ao aluno"),
          });
        }
        const limite = yield* limiteVideo(contexto).pipe(
          Effect.timeout("5 seconds"),
        );
        const padrao = yield* metaPadrao(contexto).pipe(
          Effect.timeout("5 seconds"),
        );
        const banco = yield* abrirBanco.pipe(Effect.timeout("5 seconds"));
        return yield* banco.executar(contexto, (tx) =>
          Effect.gen(function* () {
            const repo = criarRepositorioProgresso(tx, contexto);
            const matriculas = yield* repo.listarMatriculas();
            const aulas = yield* repo.listarAulas();
            const metas = yield* repo.lerMeta();
            const registrosCertificados = yield* repo.listarCertificados();
            const publicados = yield* Effect.forEach(matriculas, (matricula) =>
              curso(contexto, matricula.cursoId).pipe(
                Effect.timeout("5 seconds"),
                Effect.mapError((causa) =>
                  causa instanceof FalhaProgresso
                    ? causa
                    : new FalhaProgresso({ tipo: "interno", causa }),
                ),
              ),
            );
            const cursos = publicados.map((publicado) =>
              projetarCurso(
                publicado,
                matriculas.find((item) => item.cursoId === publicado.id),
                aulas.filter((item) => item.cursoId === publicado.id),
                limite,
              ),
            );
            const segundos = yield* Effect.forEach(aulas, (registro) =>
              Effect.gen(function* () {
                const publicado = publicados.find(
                  (item) => item.id === registro.cursoId,
                );
                const aula = publicado?.aulas.find(
                  (item) => item.id === registro.aulaId,
                );
                if (aula === undefined) {
                  return yield* new FalhaProgresso({
                    tipo: "nao_encontrado",
                    causa: new Error("Aula publicada do progresso ausente"),
                  });
                }
                if (aula.tipo === "video") {
                  return segundosAssistidos(registro.trechos);
                }
                return registro.situacao === "concluida"
                  ? aula.duracaoMinutos * 60
                  : 0;
              }),
            );
            const certificados = yield* Effect.forEach(
              registrosCertificados,
              (registro) =>
                Effect.gen(function* () {
                  const base = {
                    id: registro.id,
                    codigoSelo: registro.codigoSelo,
                    emitidoEm: registro.emitidoEm.toISOString(),
                  };
                  if (registro.tipo === "curso" && registro.cursoId !== null) {
                    return {
                      ...base,
                      tipo: "curso",
                      cursoId: registro.cursoId,
                    } satisfies Certificado;
                  }
                  if (
                    registro.tipo === "jornada" &&
                    registro.jornadaId !== null
                  ) {
                    return {
                      ...base,
                      tipo: "jornada",
                      jornadaId: registro.jornadaId,
                    } satisfies Certificado;
                  }
                  return yield* new FalhaProgresso({
                    tipo: "interno",
                    causa: new Error("Alvo de certificado inconsistente"),
                  });
                }),
            );
            const conclusoes = aulas.flatMap(({ concluidaEm }) =>
              concluidaEm === null ? [] : [concluidaEm],
            );
            const meta = metas[0];
            return {
              totais: {
                aulasConcluidas: conclusoes.length,
                cursosConcluidos: matriculas.filter(
                  (item) => item.concluidaEm !== null,
                ).length,
                minutosEstudados: Math.floor(
                  segundos.reduce((total, valor) => total + valor, 0) / 60,
                ),
              },
              metaSemanal: projetarSemana(
                new Date(),
                meta === undefined
                  ? { aulasPorSemana: padrao, origem: "padrao" }
                  : { aulasPorSemana: meta.aulasPorSemana, origem: "aluno" },
                conclusoes,
              ),
              cursos,
              certificados,
            };
          }),
        );
      }).pipe(
        Effect.mapError((causa) =>
          causa instanceof FalhaProgresso
            ? causa
            : new FalhaProgresso({ tipo: "interno", causa }),
        ),
      ),
    );

/** O diário do próprio aluno, em páginas; com `aulaId`, só o daquela aula. */
export const criarLerMinhasReflexoes =
  ({ abrirBanco }: Pick<DependenciasLeituraProgresso, "abrirBanco">) =>
  (
    contexto: ContextoAutenticado,
    aulaId: AulaId | null,
    pagina: PaginaEntrada,
  ) =>
    Effect.scoped(
      Effect.gen(function* () {
        const permitido = contexto.papeis.includes("aluno");
        const banco = yield* abrirBanco.pipe(Effect.timeout("5 seconds"));
        const linhas = yield* banco.executar(contexto, (tx) =>
          Effect.gen(function* () {
            yield* tx.registrarEvento({
              id: eventoDominioIdSchema.parse(crypto.randomUUID()),
              tipo: "auditoria.registro_solicitado",
              versao: 1,
              empresa: contexto.empresaId,
              ocorridoEm: new Date().toISOString(),
              payload: {
                usuarioId: contexto.usuarioId,
                acao: permitido ? "leitura_sensivel" : "acesso_negado",
                recurso: "progresso.minhasReflexoes",
              },
            });
            if (!permitido) return null;
            return yield* criarRepositorioProgresso(
              tx,
              contexto,
            ).paginarReflexoes(aulaId, pagina);
          }),
        );
        if (linhas === null) {
          return yield* new FalhaProgresso({
            tipo: "sem_permissao",
            causa: new Error("A leitura pertence ao aluno"),
          });
        }
        const itens = linhas.slice(0, pagina.limite);
        const ultima = itens.at(-1);
        return {
          itens: itens.map((item) => ({
            id: item.id,
            aulaId: item.aulaId,
            cursoId: item.cursoId,
            pergunta: item.pergunta,
            texto: item.texto,
            enviadaEm: item.enviadaEm.toISOString(),
          })),
          proximoCursor:
            linhas.length > pagina.limite && ultima !== undefined
              ? { instante: ultima.enviadaEm.toISOString(), id: ultima.id }
              : null,
        };
      }).pipe(
        Effect.mapError((causa) =>
          causa instanceof FalhaProgresso
            ? causa
            : new FalhaProgresso({ tipo: "interno", causa }),
        ),
      ),
    );
