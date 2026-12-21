import { carregarCatalogo } from "../../mind-cms/packages/mock/src/dados/catalogo";
import { empresasIniciais } from "../../mind-cms/packages/mock/src/empresas";
import { EstadoProgresso } from "../../mind-cms/packages/mock/src/estado";
import { SaidaEventos } from "../../mind-cms/packages/mock/src/saida";
import {
  empresaIdSchema,
  usuarioIdSchema,
} from "../../mind-cms/packages/contrato/src/ids";

const pasta = new URL(
  "../../mind-cms/packages/seed/conteudo/",
  import.meta.url,
);
const arquivos = new Map<string, string>();
for await (const caminho of new Bun.Glob("**/*.md").scan({
  cwd: pasta.pathname.slice(1),
  onlyFiles: true,
})) {
  arquivos.set(
    caminho.replaceAll("\\", "/"),
    await Bun.file(new URL(caminho.replaceAll("\\", "/"), pasta)).text(),
  );
}
export const catalogo = carregarCatalogo(arquivos);
export const empresaId = empresaIdSchema.parse("empresa-lumen");
export const usuarioId = usuarioIdSchema.parse("usuario-tear-ficticio");
export const criarEstado = (catalogoUsado = catalogo) => {
  const usuario = {
    id: usuarioId,
    empresaId,
    nome: "Pessoa fictícia",
    email: "teste@example.invalid",
    papeis: ["aluno"],
    vinculosAdicionais: [],
    perfil: null,
    metaSemanal: null,
    matriculas: [],
    atividades: [],
    reflexoes: [],
  };
  const saida = new SaidaEventos(() => {});
  const estado = new EstadoProgresso(
    catalogoUsado,
    new Map(empresasIniciais.map((e) => [e.id, e])),
    [usuario],
    saida,
  );
  return { estado, saida };
};
