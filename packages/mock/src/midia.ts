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

import type { Definidores } from "./contexto";

interface UploadPendente {
  readonly arquivoId: ArquivoMidiaId;
  readonly nomeArquivo: string;
  readonly contentType: string;
  readonly empresaId: EmpresaId | null;
  readonly chaveR2: string;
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
  metodo: "GET" | "PUT",
  chaveR2: string,
  validadeSegundos: number,
  expiraEm: string,
) => {
  const url = new URL(`https://midia.mock.mind.local/${chaveR2}`);
  url.searchParams.set("X-Amz-Method", metodo);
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
  empresaExiste: (empresaId: EmpresaId) => Promise<boolean>,
) => {
  const registros = new Map<
    string,
    RegistroArquivoMidia & { chaveR2: string }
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

  return {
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
        const chaveR2 = `midia/${empresaId ?? "catalogo"}/${arquivoId}/${input.nomeArquivo}`;
        const validadeSegundos = 900;
        const expiraEm = new Date(
          Date.now() + validadeSegundos * 1000,
        ).toISOString();
        uploadsPendentes.set(arquivoId, {
          arquivoId,
          nomeArquivo: input.nomeArquivo,
          contentType: input.contentType,
          empresaId,
          chaveR2,
        });
        return {
          arquivoId,
          cabecalhosUpload: {
            "content-type": input.contentType,
            "if-none-match": "*",
          },
          urlUpload: montarUrlAssinada(
            "PUT",
            chaveR2,
            validadeSegundos,
            expiraEm,
          ),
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
        const pendente = uploadsPendentes.get(input.arquivoId);
        if (
          pendente === undefined ||
          pendente.empresaId !== empresaId ||
          pendente.nomeArquivo !== input.nomeArquivo
        ) {
          throw errors.NAO_ENCONTRADO();
        }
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
        registros.set(registro.id, { ...registro, chaveR2: pendente.chaveR2 });
        uploadsPendentes.delete(input.arquivoId);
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
            "GET",
            registro.chaveR2,
            input.validadeSegundos,
            expiraEm,
          ),
          expiraEm,
        };
      },
    ),
  };
};
