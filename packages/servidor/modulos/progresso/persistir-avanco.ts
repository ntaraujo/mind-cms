import {
  eventoDominioIdSchema,
  matriculaIdSchema,
  type AulaId,
  type Certificado,
  type CursoPublicadoProgresso,
  type EmpresaId,
  type ProgressoAula,
  type TrechoAssistido,
  type UsuarioId,
} from "@mind/contrato";
import { Effect } from "effect";

import type { ErroBanco, TransacaoComContexto } from "../../src/banco/servico";
import { decidirAvancoVideo, decidirConclusaoAula } from "./avanco";
import { segundosAssistidos } from "./dominio";
import { projetarAula } from "./leitura";
import { transitarMatricula } from "./maquinas";
import { FalhaProgresso } from "./portas";
import { criarRepositorioProgresso } from "./repositorio";

export type AcaoAulaProgresso =
  | { readonly tipo: "ao_vivo" }
  | { readonly tipo: "texto"; readonly limite: number }
  | {
      readonly tipo: "video";
      readonly posicaoSegundos: number;
      readonly trechos: readonly TrechoAssistido[];
      readonly limite: number;
    };

export interface DependenciasConclusaoProgresso {
  readonly concluir: (
    tx: TransacaoComContexto,
    titular: { readonly empresaId: EmpresaId; readonly usuarioId: UsuarioId },
    curso: CursoPublicadoProgresso,
    agora: Date,
  ) => Effect.Effect<readonly Certificado[], FalhaProgresso | ErroBanco>;
}

export const persistirAcaoAula = (
  tx: TransacaoComContexto,
  titular: { readonly empresaId: EmpresaId; readonly usuarioId: UsuarioId },
  curso: CursoPublicadoProgresso,
  aulaId: AulaId,
  acao: AcaoAulaProgresso,
  dependencias: DependenciasConclusaoProgresso,
) =>
  Effect.gen(function* () {
    const indice = curso.aulas.findIndex((aula) => aula.id === aulaId);
    const aula = curso.aulas[indice];
    if (aula === undefined) {
      return yield* new FalhaProgresso({
        tipo: "nao_encontrado",
        causa: new Error("Aula publicada não encontrada"),
      });
    }
    if (aula.tipo !== acao.tipo) {
      return yield* new FalhaProgresso({
        tipo: "conflito",
        causa: new Error("A ação não corresponde ao tipo da aula"),
      });
    }
    const agora = new Date();
    const repo = criarRepositorioProgresso(tx, titular);
    const matriculas = yield* repo.listarMatriculas();
    let matricula = matriculas.find((item) => item.cursoId === curso.id);
    if (matricula === undefined) {
      const situacao = yield* transitarMatricula("nao_matriculada", {
        type: "MATRICULAR",
      });
      if (situacao !== "ativa") {
        return yield* new FalhaProgresso({
          tipo: "interno",
          causa: new Error("Transição de matrícula inválida"),
        });
      }
      matricula = {
        id: matriculaIdSchema.parse(crypto.randomUUID()),
        ...titular,
        cursoId: curso.id,
        jornadaId: curso.jornadaId,
        criadaEm: agora,
        concluidaEm: null,
      };
      yield* repo.inserirMatricula(matricula);
      yield* tx.registrarEvento({
        id: eventoDominioIdSchema.parse(crypto.randomUUID()),
        tipo: "matricula.criada",
        versao: 1,
        empresa: titular.empresaId,
        ocorridoEm: agora.toISOString(),
        payload: {
          matriculaId: matricula.id,
          usuarioId: titular.usuarioId,
          cursoId: curso.id,
          jornadaId: curso.jornadaId,
        },
      });
    }
    const registros = yield* repo.listarAulas();
    const anterior = registros.find((registro) => registro.aulaId === aulaId);
    const situacaoAnterior =
      anterior === undefined ? "nao_iniciada" : anterior.situacao;
    const decisao =
      aula.tipo === "video" && acao.tipo === "video"
        ? yield* decidirAvancoVideo(
            {
              situacao: situacaoAnterior,
              trechos: anterior === undefined ? [] : anterior.trechos,
              posicaoSegundos:
                anterior === undefined ? 0 : anterior.posicaoSegundos,
            },
            {
              trechos: acao.trechos,
              posicaoSegundos: acao.posicaoSegundos,
              duracaoSegundos: aula.duracaoSegundos,
              limite: acao.limite,
            },
          )
        : {
            ...(yield* decidirConclusaoAula(situacaoAnterior)),
            trechos: [],
            posicaoSegundos: 0,
          };
    if (decisao.situacao === "nao_iniciada") {
      return yield* new FalhaProgresso({
        tipo: "interno",
        causa: new Error("Transição de aula não produziu avanço"),
      });
    }
    const registro = {
      ...titular,
      aulaId,
      cursoId: curso.id,
      matriculaId: matricula.id,
      situacao: decisao.situacao,
      posicaoSegundos: decisao.posicaoSegundos,
      trechos: decisao.trechos,
      iniciadaEm: anterior === undefined ? agora : anterior.iniciadaEm,
      atualizadaEm: agora,
      concluidaEm: decisao.concluiu
        ? agora
        : anterior === undefined
          ? null
          : anterior.concluidaEm,
    };
    if (anterior === undefined) {
      yield* repo.inserirAula(registro);
    } else {
      yield* repo.atualizarAula(aulaId, registro);
    }
    const payload = {
      matriculaId: matricula.id,
      usuarioId: titular.usuarioId,
      cursoId: curso.id,
      jornadaId: curso.jornadaId,
      aulaId,
      ordemAula: indice + 1,
    };
    if (decisao.iniciou) {
      yield* tx.registrarEvento({
        id: eventoDominioIdSchema.parse(crypto.randomUUID()),
        tipo: "aula.iniciada",
        versao: 1,
        empresa: titular.empresaId,
        ocorridoEm: agora.toISOString(),
        payload,
      });
    }
    if (decisao.concluiu) {
      const trechosMedidos =
        aula.tipo !== "video"
          ? null
          : acao.tipo === "video"
            ? registro.trechos
            : anterior !== undefined && anterior.trechos.length > 0
              ? anterior.trechos
              : null;
      yield* tx.registrarEvento({
        id: eventoDominioIdSchema.parse(crypto.randomUUID()),
        tipo: "aula.concluida",
        versao: 1,
        empresa: titular.empresaId,
        ocorridoEm: agora.toISOString(),
        payload: {
          ...payload,
          tempoAssistidoSegundos:
            trechosMedidos === null ? null : segundosAssistidos(trechosMedidos),
        },
      });
    }
    const certificadosEmitidos =
      decisao.situacao === "concluida"
        ? yield* dependencias
            .concluir(tx, titular, curso, agora)
            .pipe(Effect.timeout("20 seconds"))
        : [];
    return {
      progresso:
        acao.tipo === "ao_vivo"
          ? ({
              tipo: "ao_vivo",
              aulaId,
              situacao: registro.situacao,
            } satisfies ProgressoAula)
          : projetarAula(aula, registro, acao.limite),
      certificadosEmitidos,
    };
  });
