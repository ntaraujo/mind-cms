import {
  membroDaEmpresaSchema,
  type EmpresaId,
  type MembroDaEmpresa,
} from "@mind/contrato";
import rotulos from "../conteudo/demonstracao/rotulos-alunos.json";

export type ArquivosDemonstracao = ReadonlyMap<string, string>;

export const carregarArquivosDemonstracao = async () => {
  const raiz = new URL("../conteudo/", import.meta.url);
  const caminhos = [
    ...new Bun.Glob("**/*.md").scanSync(Bun.fileURLToPath(raiz)),
    "bem-estar/questionario.json",
  ]
    .map((caminho) => caminho.replaceAll("\\", "/"))
    .sort();

  return new Map(
    await Promise.all(
      caminhos.map(async (caminho): Promise<[string, string]> => [
        caminho,
        await Bun.file(new URL(caminho, raiz)).text(),
      ]),
    ),
  );
};

type ArquivoAutorado = { readonly caminho: string; readonly texto: string };

type MembroComEmpresa = {
  readonly empresaId: EmpresaId;
  readonly membro: MembroDaEmpresa;
};

const rotuloAlunoSchema = membroDaEmpresaSchema.pick({
  nome: true,
  cargo: true,
});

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

export const montarManifestoConteudoDemonstracao = (
  arquivos: ArquivosDemonstracao,
) => ({
  jornadas: ler(arquivos, "jornadas.md"),
  cursos: listar(arquivos, "cursos", 9),
  aulas: listar(arquivos, "aulas", 72),
  documentos: listar(arquivos, "documentos", 4),
});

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
      empresaId,
      membro: { ...membro, ...rotuloAlunoSchema.parse(rotulo) },
    };
  });
};
