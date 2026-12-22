import type { ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

import {
  contextoAutenticadoSchema,
  contextoChaveApiSchema,
  papelSchema,
  type ContextoAutenticado,
} from "./contexto";
import {
  aulaIdSchema,
  cursoIdSchema,
  empresaIdSchema,
  eventoDominioIdSchema,
  jornadaIdSchema,
  pedidoTitularIdSchema,
  usuarioIdSchema,
} from "./ids";
import { rotaAutenticada, rotaPublica } from "./rota";
import { vinculoPorFatoContrato } from "./vinculo-servico";

export const senhaMinima = 8;
export const senhaMaxima = 128;
export const sessaoAtualSchema = contextoAutenticadoSchema;
export type SessaoAtual = ContextoAutenticado;

/** Contexto interno fornecido pela composição da fila, não credencial HTTP. */
export const contextoServicoCertificadoSchema = z
  .strictObject({
    ator: z
      .strictObject({
        servico: z.literal("eventos-ao-vivo"),
        recebimentoId: eventoDominioIdSchema,
      })
      .readonly(),
    alvo: z
      .strictObject({
        empresaId: empresaIdSchema,
        usuarioId: usuarioIdSchema,
      })
      .readonly(),
  })
  .readonly();
export type ContextoServicoCertificado = z.infer<
  typeof contextoServicoCertificadoSchema
>;

export const nomeCertificadoSchema = z.discriminatedUnion("situacao", [
  z.strictObject({
    situacao: z.literal("confirmado"),
    nome: z.string().trim().min(1),
  }),
  z.strictObject({ situacao: z.literal("sem_vinculo") }),
]);
export type NomeCertificado = z.infer<typeof nomeCertificadoSchema>;

export const credenciaisSchema = z.strictObject({
  email: z.email(),
  senha: z.string().min(1).max(senhaMaxima),
});
export type Credenciais = z.infer<typeof credenciaisSchema>;

export const trocaSenhaSchema = z.strictObject({
  senhaAtual: credenciaisSchema.shape.senha,
  novaSenha: z.string().min(senhaMinima).max(senhaMaxima),
});
export type TrocaSenha = z.infer<typeof trocaSenhaSchema>;

export const cadastroAlunoSchema = credenciaisSchema.extend({
  nome: z.string().min(1),
  senha: trocaSenhaSchema.shape.novaSenha,
});
export type CadastroAluno = z.infer<typeof cadastroAlunoSchema>;

const modoAlunoSchema = z.strictObject({ ativo: z.boolean() });
export const removerTitularContrato = rotaAutenticada(
  {
    recurso: "identidade.removerTitular",
    negativa: "dominio",
    leitura: "nao-sensivel",
  },
  (base) =>
    base
      .input(z.strictObject({ pedidoId: pedidoTitularIdSchema }))
      .output(z.null()),
);

export type RemoverTitularCliente = ContractRouterClient<
  typeof removerTitularContrato
>;

export const alunoPertenceAMinhaEmpresaContrato = rotaAutenticada(
  {
    recurso: "identidade.alunoPertenceAMinhaEmpresa",
    negativa: "dominio",
    leitura: "autorizacao",
  },
  (base) =>
    base
      .input(z.strictObject({ usuarioId: usuarioIdSchema }))
      .output(z.boolean()),
);
export type AlunoPertenceAMinhaEmpresaCliente = ContractRouterClient<
  typeof alunoPertenceAMinhaEmpresaContrato
>;

/** Quem é a pessoa da sessão, como ela aparece para si mesma. */
export const perfilSchema = z.strictObject({
  nome: z.string().min(1),
  email: z.email(),
});
export type Perfil = z.infer<typeof perfilSchema>;

export const papelMembroEmpresaSchema = papelSchema.exclude(["plataforma"]);
export const membroDaEmpresaSchema = perfilSchema.extend({
  usuarioId: usuarioIdSchema,
  papeis: z.array(papelMembroEmpresaSchema).min(1).readonly(),
  cargo: z.string().min(1).nullable(),
});
export type MembroDaEmpresa = z.infer<typeof membroDaEmpresaSchema>;
export const participantesDemonstracaoSchema = z
  .array(
    z.strictObject({
      empresaId: empresaIdSchema,
      membro: membroDaEmpresaSchema,
    }),
  )
  .readonly();
export type ParticipantesDemonstracao = z.infer<
  typeof participantesDemonstracaoSchema
>;

export const fatosProgressoDemonstracaoSchema = z.array(
  z.strictObject({
    empresaId: empresaIdSchema,
    alunoId: usuarioIdSchema,
    cursoId: cursoIdSchema,
    jornadaId: jornadaIdSchema,
    matriculadoEm: z.iso.datetime(),
    concluidaEm: z.iso.datetime().nullable(),
    aulas: z.array(
      z.strictObject({
        aulaId: aulaIdSchema,
        ordemAula: z.number(),
        iniciadaEm: z.iso.datetime().nullable(),
        concluidaEm: z.iso.datetime().nullable(),
      }),
    ),
  }),
);
export type FatosProgressoDemonstracao = z.infer<
  typeof fatosProgressoDemonstracaoSchema
>;

export const nomeChaveApiMaximo = 100;
export const chaveApiIdSchema = z.string().min(1).brand<"ChaveApiId">();
export type ChaveApiId = z.infer<typeof chaveApiIdSchema>;
export const escoposChaveSchema = contextoChaveApiSchema.shape.escopos;

export const entradaChaveApiSchema = z.strictObject({
  nome: z.string().min(1).max(nomeChaveApiMaximo),
  escopos: escoposChaveSchema.unwrap().min(1).readonly(),
});
export type EntradaChaveApi = z.infer<typeof entradaChaveApiSchema>;

export const chaveApiSchema = entradaChaveApiSchema.extend({
  id: chaveApiIdSchema,
  prefixo: z.string().min(1),
  criadaEm: z.iso.datetime(),
  ultimoUsoEm: z.iso.datetime().nullable(),
});
export type ChaveApi = z.infer<typeof chaveApiSchema>;

export const chaveApiCriadaSchema = chaveApiSchema.extend({
  chave: z.string().min(1),
});
export type ChaveApiCriada = z.infer<typeof chaveApiCriadaSchema>;

export const identidadeContrato = {
  vinculoPorFato: vinculoPorFatoContrato,
  alunoPertenceAMinhaEmpresa: alunoPertenceAMinhaEmpresaContrato,
  nomeParaSelo: rotaAutenticada(
    {
      recurso: "identidade.nomeParaSelo",
      negativa: "dominio",
      leitura: "autorizacao",
    },
    (base) => base.output(z.string().min(1)),
  ),
  cadastrarAluno: rotaAutenticada(
    {
      recurso: "identidade.cadastrarAluno",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) =>
      base
        .input(cadastroAlunoSchema)
        .output(z.strictObject({ usuarioId: usuarioIdSchema })),
  ),
  removerTitular: removerTitularContrato,
  membrosDaEmpresa: rotaAutenticada(
    {
      recurso: "identidade.membrosDaEmpresa",
      negativa: "dominio",
      leitura: "dominio",
    },
    (base) => base.output(z.array(membroDaEmpresaSchema).readonly()),
  ),
  chavesApi: {
    listar: rotaAutenticada(
      {
        recurso: "identidade.chavesApi.listar",
        negativa: "dominio",
        leitura: "autorizacao",
      },
      (base) => base.output(z.array(chaveApiSchema).readonly()),
    ),
    criar: rotaAutenticada(
      {
        recurso: "identidade.chavesApi.criar",
        negativa: "dominio",
        leitura: "nao-sensivel",
      },
      (base) => base.input(entradaChaveApiSchema).output(chaveApiCriadaSchema),
    ),
    revogar: rotaAutenticada(
      {
        recurso: "identidade.chavesApi.revogar",
        negativa: "dominio",
        leitura: "nao-sensivel",
      },
      (base) =>
        base.input(z.strictObject({ id: chaveApiIdSchema })).output(z.null()),
    ),
  },
  entrar: rotaPublica(
    {
      recurso: "identidade.entrar",
      negativa: "sem-credencial",
      leitura: "publica",
    },
    (base) => base.input(credenciaisSchema).output(sessaoAtualSchema),
  ),
  sair: rotaAutenticada(
    { recurso: "identidade.sair", negativa: "borda", leitura: "nao-sensivel" },
    (base) => base.output(z.null()),
  ),
  sessaoAtual: rotaAutenticada(
    {
      recurso: "identidade.sessaoAtual",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) => base.output(sessaoAtualSchema),
  ),
  trocarSenha: rotaAutenticada(
    {
      recurso: "identidade.trocarSenha",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) => base.input(trocaSenhaSchema).output(z.null()),
  ),
  modoAlunoAtual: rotaAutenticada(
    {
      recurso: "identidade.modoAlunoAtual",
      negativa: "borda",
      leitura: "nao-sensivel",
    },
    (base) => base.output(modoAlunoSchema),
  ),
  verComoAluno: rotaAutenticada(
    {
      recurso: "identidade.verComoAluno",
      negativa: "dominio",
      leitura: "nao-sensivel",
    },
    (base) => base.input(modoAlunoSchema).output(modoAlunoSchema),
  ),
  perfil: rotaAutenticada(
    { recurso: "identidade.perfil", negativa: "borda", leitura: "borda" },
    (base) => base.output(perfilSchema),
  ),
  /** A resposta não revela se a conta existe. */
  pedirRedefinicaoSenha: rotaPublica(
    {
      recurso: "identidade.pedirRedefinicaoSenha",
      negativa: "sem-credencial",
      leitura: "publica",
    },
    (base) =>
      base
        .errors({
          ENTREGA_INDISPONIVEL: {
            status: 503,
            message: "A entrega de links de redefinição está indisponível",
          },
        })
        .input(z.strictObject({ email: z.email() }))
        .output(z.null()),
  ),
  redefinirSenha: rotaPublica(
    {
      recurso: "identidade.redefinirSenha",
      negativa: "sem-credencial",
      leitura: "publica",
    },
    (base) =>
      base
        .errors({
          ENTREGA_INDISPONIVEL: {
            status: 503,
            message: "A entrega de links de redefinição está indisponível",
          },
        })
        .input(
          z.strictObject({
            token: z.string().min(1),
            novaSenha: trocaSenhaSchema.shape.novaSenha,
          }),
        )
        .output(z.null()),
  ),
};
