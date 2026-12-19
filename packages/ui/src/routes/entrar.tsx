import { useId, useState, type FormEvent } from "react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";

import { Button } from "@/componentes/ui/button";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { implementacao } from "../contrato/cliente";
import { chamar } from "../contrato/erros";
import { cn } from "@/lib/utils";
import { Card } from "@/componentes/ui/card";

/** Só caminhos internos: nada de redirecionar para outro site. */
const caminhoInterno = (valor: unknown): string | null =>
  typeof valor === "string" && valor.startsWith("/") && !valor.startsWith("//")
    ? valor
    : null;

export const Route = createFileRoute("/entrar")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { voltarPara?: string } => {
    const voltarPara = caminhoInterno(search["voltarPara"]);
    return voltarPara === null ? {} : { voltarPara };
  },
  beforeLoad: async ({ context }) => {
    const resultado = await chamar(context.cliente.identidade.sessaoAtual());
    if (resultado.ok) throw redirect({ to: "/inicio" });
  },
  loader: async () => {
    if (implementacao !== "mock") return { contasDemo: [] };
    const { usuariosDemo } = await import("@mind/mock");
    return {
      contasDemo: usuariosDemo.map((usuario) => ({
        nome: usuario.nome,
        cargo: usuario.cargo,
        email: usuario.email,
        senha: usuario.senha,
      })),
    };
  },
  head: () => ({ meta: [{ title: "Entrar · Trilhas" }] }),
  component: TelaEntrar,
});

const jornadas = [
  {
    nome: "Flow",
    tema: "Você",
    frase: "Liderar a si sob pressão",
    cor: "bg-coral",
  },
  {
    nome: "Focus",
    tema: "Trabalho",
    frase: "Dar sentido ao trabalho",
    cor: "bg-roxo",
  },
  {
    nome: "Mastery",
    tema: "Time",
    frase: "Times que falam cedo",
    cor: "bg-verde",
  },
] as const;

function TelaEntrar() {
  const { contasDemo } = Route.useLoaderData();
  const { voltarPara } = Route.useSearch();
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const idErro = useId();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const entrar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    // Lê o formulário, não só o estado: o preenchimento automático do navegador
    // pode não disparar onChange antes do primeiro toque.
    const dados = new FormData(evento.currentTarget);
    const emailDigitado = String(dados.get("email")).trim();
    const senhaDigitada = String(dados.get("senha"));
    if (emailDigitado.length === 0 || senhaDigitada.length === 0) {
      setErro("Preencha o e-mail e a senha para entrar.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await chamar(
      cliente.identidade.entrar({ email: emailDigitado, senha: senhaDigitada }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(
        resultado.codigo === "NAO_AUTENTICADO" ||
          resultado.codigo === "ENTRADA_INVALIDA"
          ? "E-mail ou senha incorretos. Confira e tente de novo."
          : resultado.mensagem,
      );
      return;
    }
    if (voltarPara === undefined) {
      await router.navigate({ to: "/inicio" });
    } else {
      router.history.push(voltarPara);
    }
  };

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <section className="superficie-escura flex flex-col justify-between gap-10 bg-dark px-6 py-8 text-light md:px-12 md:py-12 lg:min-h-dvh">
        <div className="flex items-center gap-3 text-lg font-black tracking-[-0.03em]">
          <span
            aria-hidden
            className="grid size-9 place-items-center rounded-quadro bg-card"
          >
            <span className="size-3 rounded-redondo bg-coral" />
          </span>
          Trilhas
        </div>
        <div className="flex flex-col gap-8">
          <h1 className="max-w-lg text-titulo-2 md:text-titulo-1">
            Aprender, aplicar, refletir<span className="text-coral">.</span>
          </h1>
          <ul className="hidden max-w-md flex-col gap-3 sm:flex">
            {jornadas.map((jornada) => (
              <li
                key={jornada.nome}
                className="flex items-center gap-4 rounded-quadro bg-cinza-300 p-4"
              >
                <span
                  aria-hidden
                  className={cn("h-10 w-1.5 rounded-pilula", jornada.cor)}
                />
                <span>
                  <span className="block font-bold">
                    {jornada.nome} · {jornada.tema}
                  </span>
                  <span className="block text-sm text-cinza-100">
                    {jornada.frase}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="hidden text-sm text-cinza-100 lg:block">
          Trilhas de liderança e bem-estar para a sua empresa.
        </p>
      </section>

      <section className="flex items-center justify-center px-5 py-10 md:px-12">
        <div className="flex w-full max-w-md flex-col gap-8">
          <div className="flex flex-col gap-2">
            <p className="rotulo">Entrar</p>
            <h2 className="text-titulo-2">Bom ter você aqui</h2>
            <p className="text-muted-foreground">
              Use o e-mail e a senha que a sua empresa cadastrou.
            </p>
          </div>

          <form onSubmit={entrar} className="flex flex-col gap-5" noValidate>
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                value={email}
                onChange={(evento) => setEmail(evento.target.value)}
                aria-invalid={erro !== null}
                aria-describedby={erro === null ? undefined : idErro}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="senha">Senha</Label>
              <div className="relative">
                <Input
                  id="senha"
                  name="senha"
                  type={mostrarSenha ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={senha}
                  onChange={(evento) => setSenha(evento.target.value)}
                  aria-invalid={erro !== null}
                  aria-describedby={erro === null ? undefined : idErro}
                  className="pr-14"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute top-0.5 right-0.5"
                  aria-label={
                    mostrarSenha ? "Esconder a senha" : "Mostrar a senha"
                  }
                  aria-pressed={mostrarSenha}
                  onClick={() => setMostrarSenha((atual) => !atual)}
                >
                  {mostrarSenha ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </Button>
              </div>
            </div>
            <p
              id={idErro}
              role="alert"
              className="min-h-6 text-sm font-bold text-coral-escuro"
            >
              {erro}
            </p>
            <Button type="submit" disabled={enviando}>
              {enviando ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : null}
              {enviando ? "Entrando" : "Entrar"}
            </Button>
          </form>

          {contasDemo.length > 0 ? (
            <Card asChild className="gap-3 p-5">
              <div>
                <div>
                  <p className="text-sm font-bold">Contas de demonstração</p>
                  <p className="text-sm text-muted-foreground">
                    Dados fictícios. Toque para preencher o formulário.
                  </p>
                </div>
                <ul className="flex flex-col gap-2">
                  {contasDemo.map((conta) => (
                    <li key={conta.email}>
                      <button
                        type="button"
                        onClick={() => {
                          setEmail(conta.email);
                          setSenha(conta.senha);
                          setErro(null);
                        }}
                        className="flex min-h-14 w-full cursor-pointer flex-col items-start justify-center rounded-quadro bg-cinza-50 px-4 py-2 text-left transition-colors hover:bg-cinza-100"
                      >
                        <span className="text-sm font-bold">
                          {conta.nome} · {conta.cargo}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {conta.email}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          ) : null}
        </div>
      </section>
    </main>
  );
}
