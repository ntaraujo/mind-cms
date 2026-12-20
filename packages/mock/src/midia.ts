import {
  arquivoMidiaIdSchema,
  contrato,
  errosLeituraMidia,
  type ArquivoMidiaId,
  type EmpresaId,
  type ContextoAutenticado,
  type DecisaoCatalogoMidia,
  type RegistroArquivoMidia,
} from "@mind/contrato";

import { ORPCError } from "@orpc/server";

import type { Definidores, ResolvedorContextos } from "./contexto";
import type { SaidaEventos } from "./saida";
import {
  lerCorpoUpload,
  pertenceAoUploadMock,
  responderFalhaLeitura,
  urlUploadMock,
} from "./midia-upload";

type EstadoUpload =
  | { tipo: "reservado" }
  | { tipo: "recebendo" }
  | { tipo: "recebido"; bytes: Blob };

interface UploadPendente {
  readonly nomeArquivo: string;
  readonly contentType: string;
  readonly empresaId: EmpresaId | null;
  readonly chaveR2: string;
  readonly sessao: string;
  readonly expiraEmMs: number;
  readonly temporizador: ReturnType<typeof setTimeout>;
  estado: EstadoUpload;
}

const catalogosFicticios: ReadonlyArray<{
  readonly sufixo: string;
  readonly registro: Omit<
    RegistroArquivoMidia,
    "id" | "empresaId" | "criadoEm" | "escopo"
  > & { readonly chaveR2: string };
}> = [
  {
    sufixo: "video-decisao-sob-pressao",
    registro: {
      chaveR2: "cursos/decisao-sob-pressao/video.mp4",
      tipo: "video",
      tamanhoBytes: 24_000_000,
      duracaoSegundos: 240,
    },
  },
  {
    sufixo: "video-foco-e-atencao-trabalho-hibrido",
    registro: {
      chaveR2: "cursos/foco-e-atencao-trabalho-hibrido/video.mp4",
      tipo: "video",
      tamanhoBytes: 25_500_000,
      duracaoSegundos: 255,
    },
  },
  {
    sufixo: "video-conversas-dificeis",
    registro: {
      chaveR2: "cursos/conversas-dificeis/video.mp4",
      tipo: "video",
      tamanhoBytes: 21_000_000,
      duracaoSegundos: 210,
    },
  },
  {
    sufixo: "imagem-seguranca-psicologica",
    registro: {
      chaveR2: "cursos/seguranca-psicologica/aula-1.png",
      tipo: "imagem",
      tamanhoBytes: 180_000,
      duracaoSegundos: null,
    },
  },
  {
    sufixo: "anexo-guia-feedback",
    registro: {
      chaveR2: "cursos/feedback-erro-aprendizagem/guia.pdf",
      tipo: "anexo",
      tamanhoBytes: 850_000,
      duracaoSegundos: null,
    },
  },
  {
    sufixo: "transcricao-decisao-sob-pressao",
    registro: {
      chaveR2: "cursos/decisao-sob-pressao/transcricao.txt",
      tipo: "transcricao",
      tamanhoBytes: 18_000,
      duracaoSegundos: null,
    },
  },
];

const montarUrlAssinada = (
  chaveR2: string,
  validadeSegundos: number,
  expiraEm: string,
) => {
  const url = new URL(`https://midia.mock.mind.local/${chaveR2}`);
  url.searchParams.set("X-Amz-Method", "GET");
  url.searchParams.set("X-Amz-Expires", String(validadeSegundos));
  url.searchParams.set("X-Amz-Date", expiraEm);
  url.searchParams.set("X-Amz-Signature", "assinatura-ficticia-mock");
  return url.toString();
};

export type AutorizarCatalogoMock = (
  contexto: ContextoAutenticado,
  arquivoId: ArquivoMidiaId,
) => DecisaoCatalogoMidia | Promise<DecisaoCatalogoMidia>;

export const criarMidiaMock = (
  { autenticada }: Definidores,
  autorizarCatalogo: AutorizarCatalogoMock,
  autenticar: ResolvedorContextos["autenticado"],
  lerSessao: () => string | null,
  saida: Pick<SaidaEventos, "registrar">,
  empresaExiste: (empresaId: EmpresaId) => Promise<boolean>,
) => {
  const registros = new Map<
    string,
    RegistroArquivoMidia & { chaveR2: string; conteudo: Blob }
  >();
  const uploadsPendentes = new Map<string, UploadPendente>();

  const registroFicticio = (id: ArquivoMidiaId) => {
    const item = catalogosFicticios.find(({ sufixo }) => sufixo === id);
    if (item === undefined) {
      return undefined;
    }
    return {
      ...item.registro,
      id,
      escopo: "catalogo",
      empresaId: null,
      criadoEm: "2026-12-19T12:00:00.000Z",
    } satisfies RegistroArquivoMidia & { chaveR2: string };
  };

  const buscarRegistro = (id: ArquivoMidiaId) => {
    const confirmado = registros.get(id);
    return confirmado === undefined ? registroFicticio(id) : confirmado;
  };

  const receberUpload = async (pedido: Request): Promise<Response> => {
    if (!pertenceAoUploadMock(pedido))
      return new Response(null, { status: 404 });
    if (pedido.method !== "PUT")
      return new Response(null, { status: 405, headers: { allow: "PUT" } });
    const contexto = autenticar();
    const sessao = lerSessao();
    if (contexto === null || sessao === null)
      return new Response(null, { status: 401 });
    if (!contexto.papeis.includes("plataforma"))
      return new Response(null, { status: 403 });
    const pendente = uploadsPendentes.get(pedido.url);
    if (
      pendente === undefined ||
      pendente.sessao !== sessao ||
      (pendente.empresaId !== null && pendente.empresaId !== contexto.empresaId)
    )
      return new Response(null, { status: 404 });
    const restanteMs = pendente.expiraEmMs - Date.now();
    if (restanteMs <= 0) return new Response(null, { status: 410 });
    if (
      pedido.headers.get("if-none-match") !== "*" ||
      pendente.estado.tipo !== "reservado"
    ) {
      return new Response(null, { status: 412 });
    }
    if (pedido.headers.get("content-type") !== pendente.contentType)
      return new Response(null, { status: 415 });
    pendente.estado = { tipo: "recebendo" };
    const corpo = await lerCorpoUpload(pedido, restanteMs);
    if (
      corpo.tipo !== "recebido" ||
      Date.now() >= pendente.expiraEmMs ||
      lerSessao() !== sessao
    ) {
      pendente.estado = { tipo: "reservado" };
      const status =
        corpo.tipo === "vencido" || Date.now() >= pendente.expiraEmMs
          ? 408
          : lerSessao() !== sessao
            ? 401
            : 400;
      return corpo.tipo === "falhou"
        ? responderFalhaLeitura(corpo, status)
        : new Response(null, { status });
    }
    const autorizado = autenticar();
    if (autorizado === null || !autorizado.papeis.includes("plataforma")) {
      pendente.estado = { tipo: "reservado" };
      return new Response(null, { status: 403 });
    }
    pendente.estado = { tipo: "recebido", bytes: corpo.bytes };
    return new Response(null, { status: 201 });
  };

  const rotas = {
    verificarGravacao: autenticada(contrato.midia.verificarGravacao).handler(
      async ({ context, input, errors }) => {
        if (!context.papeis.includes("plataforma"))
          throw errors.SEM_PERMISSAO();
        if (!(await empresaExiste(input.empresaId)))
          throw errors.NAO_ENCONTRADO();
        const registro = buscarRegistro(input.arquivoId);
        if (
          registro === undefined ||
          registro.tipo !== "video" ||
          (registro.escopo === "privada" &&
            registro.empresaId !== input.empresaId)
        )
          throw errors.NAO_ENCONTRADO();
        return null;
      },
    ),
    pedirUrlUpload: autenticada(contrato.midia.pedirUrlUpload).handler(
      ({ context, input, errors }) => {
        if (!context.papeis.includes("plataforma")) {
          throw errors.SEM_PERMISSAO();
        }
        const arquivoId = arquivoMidiaIdSchema.parse(crypto.randomUUID());
        const empresaId =
          input.escopo === "catalogo" ? null : context.empresaId;
        const pasta = empresaId === null ? "catalogo" : empresaId;
        const chaveR2 = `midia/${pasta}/${arquivoId}/${input.nomeArquivo}`;
        const sessao = lerSessao();
        if (sessao === null) throw errors.NAO_AUTENTICADO();
        const validadeMs = 900_000;
        const expiraEmMs = Date.now() + validadeMs;
        const expiraEm = new Date(expiraEmMs).toISOString();
        const urlUpload = urlUploadMock(arquivoId);
        // A remoção única no vencimento libera a reserva e os bytes órfãos.
        const temporizador = setTimeout(
          () => uploadsPendentes.delete(urlUpload),
          validadeMs,
        );
        uploadsPendentes.set(urlUpload, {
          nomeArquivo: input.nomeArquivo,
          contentType: input.contentType,
          empresaId,
          chaveR2,
          sessao,
          expiraEmMs,
          temporizador,
          estado: { tipo: "reservado" },
        });
        return {
          arquivoId,
          cabecalhosUpload: {
            "content-type": input.contentType,
            "if-none-match": "*",
          },
          urlUpload,
          expiraEm,
        };
      },
    ),

    confirmarUpload: autenticada(contrato.midia.confirmarUpload).handler(
      ({ context, input, errors }) => {
        if (!context.papeis.includes("plataforma")) {
          throw errors.SEM_PERMISSAO();
        }
        const confirmado = registros.get(input.arquivoId);
        const empresaId =
          input.escopo === "catalogo" ? null : context.empresaId;
        if (confirmado?.empresaId === empresaId) {
          throw errors.CONFLITO();
        }
        const urlUpload = urlUploadMock(input.arquivoId);
        const pendente = uploadsPendentes.get(urlUpload);
        if (
          pendente === undefined ||
          pendente.empresaId !== empresaId ||
          pendente.nomeArquivo !== input.nomeArquivo ||
          pendente.sessao !== lerSessao() ||
          pendente.expiraEmMs <= Date.now()
        ) {
          throw errors.NAO_ENCONTRADO();
        }
        if (pendente.estado.tipo !== "recebido") throw errors.CONFLITO();
        if (pendente.estado.bytes.size !== input.tamanhoBytes)
          throw errors.ENTRADA_INVALIDA();
        if (
          input.tipo === "video" &&
          pendente.contentType.split(";")[0]?.trim().toLowerCase() !==
            "video/mp4"
        ) {
          throw errors.ENTRADA_INVALIDA();
        }
        const registro: RegistroArquivoMidia = {
          id: input.arquivoId,
          ...(input.escopo === "catalogo"
            ? { escopo: "catalogo", empresaId: null }
            : { escopo: "privada", empresaId: context.empresaId }),
          tipo: input.tipo,
          tamanhoBytes: input.tamanhoBytes,
          duracaoSegundos: input.duracaoSegundos,
          criadoEm: new Date().toISOString(),
        };
        registros.set(registro.id, {
          ...registro,
          chaveR2: pendente.chaveR2,
          conteudo: pendente.estado.bytes,
        });
        clearTimeout(pendente.temporizador);
        uploadsPendentes.delete(urlUpload);
        saida.registrar(context.empresaId, new Date(registro.criadoEm), {
          tipo: "midia.enviada",
          payload: {
            arquivoId: registro.id,
            tipo: registro.tipo,
            tamanhoBytes: registro.tamanhoBytes,
            duracaoSegundos: registro.duracaoSegundos,
          },
        });
        return registro;
      },
    ),

    pedirUrlLeitura: autenticada(contrato.midia.pedirUrlLeitura).handler(
      async ({ context, input, errors }) => {
        if (context.papeis.length === 0) {
          throw errors.SEM_PERMISSAO();
        }
        const registro = buscarRegistro(input.arquivoId);
        if (
          registro === undefined ||
          (registro.escopo === "privada" &&
            registro.empresaId !== context.empresaId)
        ) {
          throw errors.NAO_ENCONTRADO();
        }
        if (
          registro.escopo === "catalogo" &&
          !context.papeis.includes("plataforma")
        ) {
          const decisao = await autorizarCatalogo(context, input.arquivoId);
          if (decisao === "indisponivel") {
            throw new ORPCError("AUTORIZACAO_CATALOGO_INDISPONIVEL", {
              ...errosLeituraMidia.AUTORIZACAO_CATALOGO_INDISPONIVEL,
              defined: true,
            });
          }
          if (decisao === "negada") {
            throw errors.NAO_ENCONTRADO();
          }
        }
        const expiraEm = new Date(
          Date.now() + input.validadeSegundos * 1000,
        ).toISOString();
        return {
          urlLeitura: montarUrlAssinada(
            registro.chaveR2,
            input.validadeSegundos,
            expiraEm,
          ),
          expiraEm,
        };
      },
    ),
  };
  return { rotas, receberUpload };
};
