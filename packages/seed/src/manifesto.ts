import {
  empresaIdSchema,
  membroDaEmpresaSchema,
  type EmpresaId,
  type MembroDaEmpresa,
} from "@mind/contrato";
import rotulos from "../conteudo/demonstracao/rotulos-alunos.json";

export type ArquivosDemonstracao = ReadonlyMap<string, string>;

type ArquivoAutorado = { readonly caminho: string; readonly texto: string };

type MembroComEmpresa = {
  readonly empresaId: EmpresaId;
  readonly membro: MembroDaEmpresa;
};

const ler = (
  arquivos: ArquivosDemonstracao,
  caminho: string,
): ArquivoAutorado => {
  const texto = arquivos.get(caminho);
  if (texto === undefined || texto.trim().length === 0) {
    throw new Error(`Arquivo autorado ausente ou vazio: ${caminho}`);
  }
  return { caminho, texto };
};

const listar = (
  arquivos: ArquivosDemonstracao,
  pasta: "cursos" | "aulas" | "documentos",
  quantidade: number,
): readonly ArquivoAutorado[] => {
  const caminhos = [...arquivos.keys()]
    .filter(
      (caminho) => caminho.startsWith(`${pasta}/`) && caminho.endsWith(".md"),
    )
    .sort();
  if (caminhos.length !== quantidade) {
    throw new Error(
      `Corpus de demonstração: esperados ${quantidade} arquivos em ${pasta}, recebidos ${caminhos.length}`,
    );
  }
  return caminhos.map((caminho) => ler(arquivos, caminho));
};

/** Referencia o corpus autoral existente, sem copiar nem reinterpretar Markdown. */
export const montarManifestoConteudoDemonstracao = (
  arquivos: ArquivosDemonstracao,
) => ({
  jornadas: ler(arquivos, "jornadas.md"),
  cursos: listar(arquivos, "cursos", 9),
  aulas: listar(arquivos, "aulas", 72),
  documentos: listar(arquivos, "documentos", 4),
});

/**
 * Só rótulos de apresentação. IDs, e-mails, papéis e tenant vêm da
 * fonte de alunos da demonstração, não deste arquivo.
 */
export const rotularAlunosDemonstracao = (
  membros: readonly MembroComEmpresa[],
): readonly MembroComEmpresa[] => {
  const indice = new Map(Object.entries(rotulos));
  if (membros.length !== indice.size) {
    throw new Error(
      `Esperados ${indice.size} alunos fictícios para a demonstração`,
    );
  }
  const usados = new Set<string>();
  return membros.map(({ empresaId, membro }) => {
    const rotulo = indice.get(membro.usuarioId);
    if (
      rotulo === undefined ||
      usados.has(membro.usuarioId) ||
      !membro.usuarioId.startsWith(`${empresaId}-aluno-`) ||
      !membro.email.endsWith(".example") ||
      !membro.papeis.includes("aluno")
    ) {
      throw new Error(
        `Membro incompatível com a história fictícia: ${membro.usuarioId}`,
      );
    }
    usados.add(membro.usuarioId);
    return {
      empresaId: empresaIdSchema.parse(empresaId),
      membro: membroDaEmpresaSchema.parse({ ...membro, ...rotulo }),
    };
  });
};
