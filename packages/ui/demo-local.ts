import { senhaMaxima, senhaMinima, trocaSenhaSchema } from "@mind/contrato";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { createServer, normalizePath } from "vite";

const lerHashes = async () => {
  const terminal = createInterface({
    input: process.stdin,
    terminal: Boolean(process.stdin.isTTY),
    output: new Writable({
      write(_chunk, _encoding, concluir) {
        concluir();
      },
    }),
  });
  terminal.on("SIGINT", () => process.exit(130));
  try {
    process.stdout.write(
      `Escolha uma senha fictícia exclusiva para esta demo (${senhaMinima}–${senhaMaxima} caracteres, entrada oculta): `,
    );
    const linha = await terminal[Symbol.asyncIterator]().next();
    if (linha.done) return { erro: "Entrada encerrada antes da senha." };
    const senha = trocaSenhaSchema.shape.novaSenha.safeParse(linha.value);
    if (!senha.success || senha.data.trim().length === 0)
      return { erro: "Senha fictícia inválida. Reinicie a demo." };
    const emails = [
      "marina.duarte@lumen.example",
      "renata.azevedo@lumen.example",
      "laura.nascimento@mind.example",
    ];
    return emails.map(
      (email) =>
        [
          email,
          createHash("sha256").update(`${email}:${senha.data}`).digest("hex"),
        ] as const,
    );
  } finally {
    terminal.close();
    process.stdout.write("\n");
  }
};

const hashes = await lerHashes();
if ("erro" in hashes) {
  console.error(hashes.erro);
  process.exit(1);
}
const servidor = await createServer({
  envDir: false,
  optimizeDeps: { include: ["@huggingface/transformers"] },
  server: { host: "127.0.0.1", cors: false },
  resolve: {
    alias: [
      {
        find: /^\.\/dados\/contas$/,
        replacement: normalizePath(
          fileURLToPath(
            new URL("../mock/src/dados/contas-locais.ts", import.meta.url),
          ),
        ),
      },
    ],
  },
  define: {
    "import.meta.env.VITE_CONTRATO": JSON.stringify("mock"),
    __HASHES_DEMO_LOCAL__: JSON.stringify(hashes),
  },
});
await servidor.listen();
servidor.printUrls();
for (const [email] of hashes) console.log(email);
