import {
  empresaIdSchema,
  usuarioIdSchema,
  type EmpresaId,
  type Papel,
  type PerfilAluno,
  type UsuarioId,
} from "@mind/contrato";

import type { criarGruposMembrosDashboard } from "./membros-dashboard";
import { perfilMarina } from "./perfis-iniciais-demonstracao";

/**
 * Empresas, pessoas e o histórico com que o mock sobe. As datas são relativas
 * ao momento em que ele sobe, para o Início e a meta semanal mostrarem a
 * semana corrente.
 */

/** Um vínculo da pessoa com uma empresa, com os papéis desse vínculo. */
export interface VinculoMock {
  readonly empresaId: EmpresaId;
  readonly papeis: readonly Papel[];
}

export interface UsuarioMock {
  readonly id: UsuarioId;
  /** Empresa do vínculo da sessão: o contexto que o login desta conta abre. */
  readonly empresaId: EmpresaId;
  readonly nome: string;
  readonly email: string;
  /** Hash do login de demonstração, ou `null` para membros sem login. */
  readonly senhaHash: string | null;
  /** Papéis do vínculo da sessão. */
  readonly papeis: readonly Papel[];
  /**
   * Demais vínculos da mesma pessoa. O conjunto de vínculos do titular é o
   * vínculo da sessão mais estes, como as linhas de membro do servidor: a
   * remoção global publica um fato por empresa desse conjunto.
   */
  readonly vinculosAdicionais: readonly VinculoMock[];
  /** O perfil inicial, ou `null` se a pessoa ainda não respondeu. */
  readonly perfil: PerfilAluno | null;
  readonly metaSemanal: number | null;
  /** Cursos em que a pessoa se matriculou por conta própria. */
}

const lumen = empresaIdSchema.parse("empresa-lumen");
const ponte = empresaIdSchema.parse("empresa-ponte");

const criarUsuariosDashboardMock = (
  gruposMembrosDashboard: ReturnType<typeof criarGruposMembrosDashboard>,
): readonly UsuarioMock[] =>
  gruposMembrosDashboard.flatMap(({ id: empresaId, membros }) =>
    membros.map(({ id, nome, email }): UsuarioMock => ({
      id,
      empresaId,
      nome,
      email,
      senhaHash: null,
      papeis: ["aluno"],
      vinculosAdicionais: [],
      perfil: null,
      metaSemanal: null,
      // O histórico deste grupo é lido diretamente de membros-dashboard.
    })),
  );

export const criarUsuariosMock = (
  gruposMembrosDashboard: ReturnType<typeof criarGruposMembrosDashboard>,
): readonly UsuarioMock[] => [
  {
    id: usuarioIdSchema.parse("usuario-marina"),
    empresaId: lumen,
    nome: "Marina Duarte",
    email: "marina.duarte@lumen.example",
    senhaHash:
      "fd319e1557e0175643509bfbe174863563115778f26687f4d2c81a685fe3378c",
    papeis: ["aluno"],
    // A mesma titular em duas empresas, como o seed do servidor: a remoção
    // global precisa publicar um fato para a Lumen e outro para a Ponte.
    vinculosAdicionais: [{ empresaId: ponte, papeis: ["aluno"] }],
    perfil: perfilMarina,
    metaSemanal: 3,
  },
  {
    id: usuarioIdSchema.parse("usuario-rafael"),
    empresaId: ponte,
    nome: "Rafael Lima",
    email: "rafael.lima@ponteseguros.com.br",
    senhaHash:
      "9c48bc1428b657043d12738bfa7a9dd02bfe8a90c6d395165c8b25eb1286651b",
    papeis: ["aluno"],
    vinculosAdicionais: [],
    perfil: null,
    metaSemanal: null,
  },
  {
    id: usuarioIdSchema.parse("usuario-admin-lumen"),
    empresaId: lumen,
    nome: "Renata Azevedo",
    email: "renata.azevedo@lumen.example",
    senhaHash:
      "d2760741d22cbfd5c1203f1b3a7ff669c89a8b89a839d15808a5a5c950e7f2fd",
    papeis: ["admin"],
    vinculosAdicionais: [],
    perfil: null,
    metaSemanal: null,
  },
  {
    id: usuarioIdSchema.parse("usuario-admin-ponte"),
    empresaId: ponte,
    nome: "Admin Ponte",
    email: "admin@ponte.example",
    senhaHash:
      "4b6ac41b172ad172e18d183dea8375ecbad491a7675072dddcf87f081bfe7ce9",
    papeis: ["admin"],
    vinculosAdicionais: [],
    perfil: null,
    metaSemanal: null,
  },
  {
    // Equipe da plataforma, atuando na Lumen: mostra o QR da sala e
    // credencia ingressos. Não é aluno, então não tem perfil nem histórico.
    id: usuarioIdSchema.parse("usuario-equipe-plataforma"),
    empresaId: lumen,
    nome: "Laura Nascimento",
    email: "laura.nascimento@mind.example",
    senhaHash:
      "674be003ae183b3dfdbc5be3ed437a9e5d00e73e7e4cdb04fd12315d2482df0a",
    papeis: ["plataforma", "aluno"],
    vinculosAdicionais: [],
    perfil: null,
    metaSemanal: null,
  },
  ...criarUsuariosDashboardMock(gruposMembrosDashboard),
];

/** Meta semanal quando o aluno ainda não escolheu (camada padrão). */
export const META_SEMANAL_PADRAO = 2;

/** Fração do vídeo que precisa ser assistida para a aula contar (padrão). */
export const FRACAO_VIDEO_PARA_CONCLUIR = 0.8;
