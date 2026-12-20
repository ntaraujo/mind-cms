import { useId, useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, LoaderCircle, MailCheck } from "lucide-react";

import { PaginaAvulsa } from "@/componentes/pagina-avulsa";
import { Button } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Input } from "@/componentes/ui/input";
import { Label } from "@/componentes/ui/label";
import { chamar } from "@/contrato/erros";

export const Route = createFileRoute("/esqueci-a-senha")({
  head: () => ({ meta: [{ title: "Redefinir a senha · Trilhas" }] }),
  component: TelaEsqueciSenha,
});

function TelaEsqueciSenha() {
  const { cliente } = Route.useRouteContext();
  const idErro = useId();
  const [enviando, setEnviando] = useState(false);
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const pedir = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const email = String(
      new FormData(evento.currentTarget).get("email"),
    ).trim();
    if (email.length === 0) {
      setErro("Escreva o e-mail da sua conta.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const resultado = await chamar(
      cliente.identidade.pedirRedefinicaoSenha({ email }),
    );
    setEnviando(false);
    if (!resultado.ok) {
      setErro(
        resultado.codigo === "ENTRADA_INVALIDA"
          ? "Confira o e-mail: ele parece incompleto."
          : resultado.mensagem,
      );
      return;
    }
    setEnviadoPara(email);
  };

  return (
    <PaginaAvulsa>
      <div className="flex flex-col gap-2">
        <p className="rotulo">Senha</p>
        <h1 className="text-titulo-2">Redefinir a senha</h1>
      </div>
      {enviadoPara === null ? (
        <form onSubmit={pedir} noValidate className="flex flex-col gap-5">
          <p className="text-muted-foreground">
            Mandamos um link para criar uma senha nova no e-mail da sua conta.
          </p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              aria-invalid={erro !== null}
              aria-describedby={erro === null ? undefined : idErro}
            />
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
            Enviar o link
          </Button>
        </form>
      ) : (
        <Card role="status" className="flex-row items-start gap-4">
          <MailCheck aria-hidden className="mt-0.5 size-6 shrink-0" />
          <p>
            Se houver uma conta com <strong>{enviadoPara}</strong>, o link chega
            nos próximos minutos. Confira também a caixa de spam.
          </p>
        </Card>
      )}
      <Link
        to="/entrar"
        className="inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-4"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Voltar para entrar
      </Link>
    </PaginaAvulsa>
  );
}
