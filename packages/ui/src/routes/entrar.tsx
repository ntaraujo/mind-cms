import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  Link,
  createFileRoute,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import { Download, Eye, EyeOff, LoaderCircle, Share } from "lucide-react";

import { TelaErro } from "@/componentes/estados";
import { Button } from "@/componentes/ui/button";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { PercursoEntrada } from "@/componentes/percurso-entrada";
import { chamar } from "../contrato/erros";
import { useInstalacao } from "@/lib/instalacao";
import { destinoDaConta } from "@/lib/papeis";
import { comPrazo } from "@/lib/prazo";

/** Só caminhos internos: nada de redirecionar para outro site. */
const caminhoInterno = (valor: unknown): string | null =>
  typeof valor === "string" && valor.startsWith("/") && !valor.startsWith("//")
    ? valor
    : null;

export const Route = createFileRoute("/entrar")({
  validateSearch: (search: Record<string, unknown>) => {
    const voltarPara = caminhoInterno(search["voltarPara"]);
    return {
      ...(voltarPara === null ? {} : { voltarPara }),
      ...(search["redefinir"] === "sim" ? { redefinir: true } : {}),
    };
  },
  beforeLoad: async ({ context, search }) => {
    if (search.redefinir) return { falhaSessao: null } as const;
    const resultado = await chamar(context.cliente.identidade.sessaoAtual());
    if (resultado.ok) {
      throw redirect({ to: destinoDaConta(resultado.valor.papeis) });
    }
    // Sem sessão, a tela de entrada aparece; qualquer outra falha é erro,
    // mostrado no lugar dela.
    if (resultado.codigo !== "NAO_AUTENTICADO") {
      return { falhaSessao: resultado.erro } as const;
    }
    return { falhaSessao: null } as const;
  },
  head: ({ match }) => ({
    meta: [
      {
        title: match.search.redefinir
          ? "Redefinir senha · Trilhas"
          : "Entrar · Trilhas",
      },
    ],
  }),
  component: TelaEntrar,
});

function TelaEntrar() {
  const { falhaSessao } = Route.useRouteContext();
  if (falhaSessao !== null) return <TelaErro error={falhaSessao} />;
  return <FormularioEntrar />;
}

function FormularioEntrar() {
  const { voltarPara } = Route.useSearch();
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const idErro = useId();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [tokenRedefinicao, setTokenRedefinicao] = useState<string | null>(null);
  const [senhaRedefinida, setSenhaRedefinida] = useState(false);
  const envio = useRef<AbortController | null>(null);

  useEffect(() => () => envio.current?.abort(), []);

  const iniciarEnvio = () => {
    envio.current?.abort();
    envio.current = new AbortController();
    setEnviando(true);
    setErro(null);
    return envio.current.signal;
  };

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get(
      "token",
    );
    if (token === null) return;
    setTokenRedefinicao(token);
    document.title = "Redefinir senha · Trilhas";
  }, []);

  const redefinir = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (tokenRedefinicao === null) return;
    const novaSenha = String(
      new FormData(evento.currentTarget).get("novaSenha"),
    );
    const cancelamento = iniciarEnvio();
    const resultado = await chamar(
      comPrazo(40_000, "Prazo excedido ao redefinir a senha.", (prazo) =>
        cliente.identidade.redefinirSenha(
          { token: tokenRedefinicao, novaSenha },
          { signal: AbortSignal.any([prazo, cancelamento]) },
        ),
      ),
    );
    if (cancelamento.aborted) return;
    envio.current = null;
    setEnviando(false);
    if (!resultado.ok) {
      setErro(resultado.mensagem);
      return;
    }
    setTokenRedefinicao(null);
    setSenhaRedefinida(true);
    await router.navigate({
      to: "/entrar",
      search: voltarPara === undefined ? {} : { voltarPara },
      hash: "",
      replace: true,
    });
  };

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
    const cancelamento = iniciarEnvio();
    const resultado = await chamar(
      comPrazo(40_000, "Prazo excedido ao entrar.", (prazo) =>
        cliente.identidade.entrar(
          { email: emailDigitado, senha: senhaDigitada },
          { signal: AbortSignal.any([prazo, cancelamento]) },
        ),
      ),
    );
    if (cancelamento.aborted) return;
    envio.current = null;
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
      await router.navigate({ to: destinoDaConta(resultado.valor.papeis) });
    } else {
      router.history.push(voltarPara);
    }
  };

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <section className="superficie-escura hidden flex-col gap-10 bg-dark px-12 py-12 text-light lg:flex lg:min-h-dvh baixa:gap-6 baixa:py-8">
        <div className="flex flex-1 items-center justify-center">
          <PercursoEntrada />
        </div>
        <p className="hidden text-center text-sm text-cinza-100 lg:block">
          Trilhas de liderança e bem-estar para a sua empresa.
        </p>
      </section>

      <section className="flex items-start justify-center px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-12 md:px-12 md:pt-16 lg:items-center lg:py-10 baixa:py-8">
        <div className="flex w-full max-w-md flex-col gap-8 baixa:gap-6">
          <div className="flex items-center gap-3 text-lg font-black tracking-[-0.03em]">
            <span
              aria-hidden
              className="grid size-9 place-items-center rounded-quadro bg-primary"
            >
              <span className="size-3 rounded-redondo bg-coral" />
            </span>
            Trilhas
          </div>
          <div className="flex flex-col gap-2">
            <p className="rotulo">
              {tokenRedefinicao === null ? "Entrar" : "Redefinir senha"}
            </p>
            <h1 className="text-titulo-2">
              {tokenRedefinicao === null
                ? "Bom ter você aqui"
                : "Crie uma nova senha"}
            </h1>
            <p className="text-muted-foreground">
              {tokenRedefinicao === null
                ? "Use o e-mail e a senha que a sua empresa cadastrou."
                : "Escolha uma nova senha para acessar sua conta."}
            </p>
          </div>

          {tokenRedefinicao === null ? (
            <form onSubmit={entrar} className="flex flex-col gap-5" noValidate>
              {senhaRedefinida ? (
                <p role="status">Senha redefinida. Entre com a nova senha.</p>
              ) : null}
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
                <div className="flex items-center justify-between gap-4">
                  <Label htmlFor="senha">Senha</Label>
                  <Link
                    to="/esqueci-a-senha"
                    className="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4"
                  >
                    Esqueci a senha
                  </Link>
                </div>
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
                    {mostrarSenha ? (
                      <EyeOff aria-hidden />
                    ) : (
                      <Eye aria-hidden />
                    )}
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
          ) : (
            <form onSubmit={redefinir} className="flex flex-col gap-5">
              <Label htmlFor="novaSenha">Nova senha</Label>
              <Input
                id="novaSenha"
                name="novaSenha"
                type="password"
                autoComplete="new-password"
                required
              />
              <p role="alert" className="text-sm font-bold text-coral-escuro">
                {erro}
              </p>
              <Button type="submit" disabled={enviando}>
                {enviando ? "Salvando" : "Redefinir senha"}
              </Button>
            </form>
          )}
          <InstalarApp />
        </div>
      </section>
    </main>
  );
}

/** Instalar o app no celular, como pede a tela de login. */
function InstalarApp() {
  const instalacao = useInstalacao();
  switch (instalacao.forma) {
    case "indisponivel":
    case "instalado":
      return null;
    case "botao":
      return (
        <div className="flex flex-col gap-2 rounded-quadro bg-card p-4">
          <p className="text-sm">
            Instale o app para abrir as trilhas direto da tela inicial.
          </p>
          <Button
            variant="outline"
            className="w-fit"
            onClick={() => void instalacao.instalar()}
          >
            <Download aria-hidden />
            Instalar o app
          </Button>
        </div>
      );
    case "falhou":
      return (
        <p role="status" className="rounded-quadro bg-amarelo p-4 text-sm">
          <strong>O app não pode ser instalado agora.</strong>{" "}
          {instalacao.etapa === "registro"
            ? "O navegador não registrou o serviço de instalação"
            : "O navegador recusou o pedido de instalação"}
          : {instalacao.motivo}. Você pode usar as trilhas por aqui normalmente.
        </p>
      );
    case "ios":
      return (
        <p className="flex items-start gap-3 rounded-quadro bg-card p-4 text-sm">
          <Share aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>
            Para instalar no iPhone, toque em <strong>Compartilhar</strong> e
            depois em <strong>Adicionar à Tela de Início</strong>.
          </span>
        </p>
      );
  }
}
