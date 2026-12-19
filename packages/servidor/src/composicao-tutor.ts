import type {
  ConfiguracaoEmpresa,
  EventoDominio,
  FonteTutor,
  TextoRico,
} from "@mind/contrato";
import { Effect } from "effect";

import type { WorkerEnv } from "../../../alchemy.run.ts";
import { criarLeitorConteudoPublicado } from "../modulos/conteudo/indice";
import type { ResolverPacoteConteudo } from "../modulos/conteudo/leitura";
import { mascararTexto } from "../modulos/privacidade/mascaramento";
import { FalhaFronteiraTutor } from "../modulos/tutor/fluxo";
import {
  consumirPublicacaoTutor,
  FalhaCargaTutor,
} from "../modulos/tutor/indexador";
import { camadaWorkersAI } from "../modulos/tutor/modelos";
import type { FronteirasPublicasTutor } from "../modulos/tutor/rotas";
import { ServicoBanco, type BancoComContexto } from "./banco/servico";

const textoSimples = (texto: TextoRico) =>
  texto
    .map((no) =>
      (no.tipo === "lista" ? no.itens : [no.trechos])
        .map((linha) => linha.map(({ texto }) => texto).join(""))
        .join("\n"),
    )
    .join("\n");

const cargaFalhou = (causa: unknown) => new FalhaCargaTutor({ causa });

export const criarFronteirasTutor = (
  abrirBanco: Effect.Effect<BancoComContexto>,
  resolverPacote: ResolverPacoteConteudo,
  lerConfiguracaoEmpresa: LerConfiguracaoEmpresa,
): FronteirasPublicasTutor => {
  const leitura = criarLeitorConteudoPublicado(abrirBanco);
  return {
    mascarar: (contexto, texto) =>
      Effect.scoped(
        abrirBanco.pipe(
          Effect.flatMap((banco) =>
            mascararTexto(contexto, { texto }).pipe(
              Effect.provideService(ServicoBanco, banco),
            ),
          ),
          Effect.map((saida) => ({
            texto: saida.texto,
            houveMascara: saida.tiposMascarados.length > 0,
          })),
          Effect.mapError(
            (causa) =>
              new FalhaFronteiraTutor({ fronteira: "privacidade", causa }),
          ),
        ),
      ),
    fontesAutorizadas: (contexto) =>
      leitura.fontesAutorizadas(contexto, resolverPacote).pipe(
        Effect.map(({ aulas, documentos }) => ({
          versoesAulaPorId: Object.fromEntries(
            aulas.map(({ aulaId, versaoId, cursoId }) => [
              aulaId,
              [versaoId, cursoId] satisfies readonly [string, typeof cursoId],
            ]),
          ),
          versoesDocumentoPorId: Object.fromEntries(
            documentos.map(({ documentoId, versaoId }) => [
              documentoId,
              versaoId,
            ]),
          ),
        })),
        Effect.mapError(
          (causa) => new FalhaFronteiraTutor({ fronteira: "pacote", causa }),
        ),
      ),
    retencaoMs: () =>
      lerConfiguracaoEmpresa().pipe(
        Effect.map(({ retencao }) => retencao.conversasTutorDias * 86_400_000),
        Effect.mapError(
          (causa) => new FalhaFronteiraTutor({ fronteira: "retencao", causa }),
        ),
      ),
  };
};

export type LerConfiguracaoEmpresa = () => Effect.Effect<
  ConfiguracaoEmpresa,
  Error
>;

export const criarConsumidorPublicacaoTutor = (
  env: WorkerEnv,
  abrirBanco: Effect.Effect<BancoComContexto>,
) => {
  const leitura = criarLeitorConteudoPublicado(abrirBanco);
  const consumirPublicacao = (
    evento: Extract<
      EventoDominio,
      { tipo: "aula.publicada" | "documento_apoio.publicado" }
    >,
  ) => {
    const { versaoId } = evento.payload;
    return (
      evento.tipo === "aula.publicada"
        ? consumirPublicacaoTutor(
            evento,
            {
              tipo: "aula",
              fonteId: evento.payload.aulaId,
              cursoId: evento.payload.cursoId,
              versaoId,
            },
            leitura.aula(evento.payload).pipe(
              Effect.map(({ aula }) =>
                aula.blocos.flatMap((bloco): FonteTutor[] => {
                  let trecho: string;
                  switch (bloco.tipo) {
                    case "texto":
                    case "aplique":
                      trecho = textoSimples(bloco.conteudo);
                      break;
                    case "citacao":
                      trecho = bloco.texto;
                      break;
                    case "reflita":
                      trecho = bloco.pergunta;
                      break;
                    case "imagem":
                      trecho = bloco.legenda ?? bloco.descricao;
                      break;
                    case "material":
                    case "video":
                      return [];
                  }
                  return [
                    {
                      tipo: "aula",
                      aulaId: aula.id,
                      href: `/aulas/${encodeURIComponent(aula.id)}#${encodeURIComponent(bloco.id)}`,
                      titulo: aula.titulo,
                      trecho,
                    },
                  ];
                }),
              ),
              Effect.mapError(cargaFalhou),
            ),
          )
        : consumirPublicacaoTutor(
            evento,
            {
              tipo: "documento",
              fonteId: evento.payload.documentoId,
              cursoId: null,
              versaoId,
            },
            leitura.documento(evento.payload).pipe(
              Effect.map(({ id, titulo, conteudo }): FonteTutor[] => [
                {
                  tipo: "documento",
                  documentoId: id,
                  titulo,
                  secao: titulo,
                  trecho: textoSimples(conteudo),
                },
              ]),
              Effect.mapError(cargaFalhou),
            ),
          )
    ).pipe(Effect.provide(camadaWorkersAI(env.IA_TUTOR)));
  };

  return consumirPublicacao;
};
