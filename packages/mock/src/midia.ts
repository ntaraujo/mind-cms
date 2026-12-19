import {
  arquivoMidiaIdSchema,
  contrato,
  type ArquivoMidiaId,
  type EmpresaId,
  type RegistroArquivoMidia,
} from "@mind/contrato";

import type { Definidores } from "./contexto";

interface UploadPendente {
  readonly arquivoId: ArquivoMidiaId;
  readonly nomeArquivo: string;
  readonly chaveR2: string;
}

const catalogosFicticios: ReadonlyArray<{
  readonly sufixo: string;
  readonly registro: Omit<
    RegistroArquivoMidia,
    "id" | "empresaId" | "criadoEm"
  >;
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

export const criarMidiaMock = ({ autenticada }: Definidores) => {
  const registros = new Map<string, RegistroArquivoMidia>();
  const uploadsPendentes = new Map<string, UploadPendente>();

  const garantirRegistrosFicticios = (empresaId: EmpresaId) => {
    for (const item of catalogosFicticios) {
      const id = arquivoMidiaIdSchema.parse(item.sufixo);
      if (!registros.has(id)) {
        registros.set(id, {
          ...item.registro,
          id,
          empresaId,
          criadoEm: "2026-12-19T12:00:00.000Z",
        });
      }
    }
  };

  return {
    pedirUrlUpload: autenticada(contrato.midia.pedirUrlUpload).handler(
      ({ context, input }) => {
        const arquivoId = arquivoMidiaIdSchema.parse(crypto.randomUUID());
        const chaveR2 = `midia/${context.empresaId}/${arquivoId}/${input.nomeArquivo}`;
        const validadeSegundos = 900;
        const expiraEm = new Date(
          Date.now() + validadeSegundos * 1000,
        ).toISOString();
        uploadsPendentes.set(arquivoId, {
          arquivoId,
          nomeArquivo: input.nomeArquivo,
          chaveR2,
        });
        return {
          arquivoId,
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
        if (registros.has(input.arquivoId)) {
          throw errors.CONFLITO();
        }
        const pendente = uploadsPendentes.get(input.arquivoId);
        if (
          pendente === undefined ||
          pendente.nomeArquivo !== input.nomeArquivo
        ) {
          throw errors.NAO_ENCONTRADO();
        }
        const registro: RegistroArquivoMidia = {
          id: input.arquivoId,
          chaveR2: pendente.chaveR2,
          tipo: input.tipo,
          tamanhoBytes: input.tamanhoBytes,
          duracaoSegundos: input.duracaoSegundos,
          empresaId: context.empresaId,
          criadoEm: new Date().toISOString(),
        };
        registros.set(registro.id, registro);
        uploadsPendentes.delete(input.arquivoId);
        return registro;
      },
    ),

    pedirUrlLeitura: autenticada(contrato.midia.pedirUrlLeitura).handler(
      ({ context, input, errors }) => {
        garantirRegistrosFicticios(context.empresaId);
        const registro = registros.get(input.arquivoId);
        if (
          registro === undefined ||
          registro.empresaId !== context.empresaId
        ) {
          throw errors.NAO_ENCONTRADO();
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
