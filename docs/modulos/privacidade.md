# Privacidade

## Responsabilidade
Garantir a LGPD no produto: mascarar dado pessoal antes de qualquer envio a provedor de IA, atender direitos do titular, aplicar retenção e manter auditoria.

## Não faz
Não decide conteúdo de resposta do tutor; entrega texto já mascarado para quem pedir.

## Dados que é dono
Consentimentos, pedidos de titular e seus prazos, registro de auditoria, contagens de mascaramento por tipo (nunca o dado original).

## Publica / consome
Publica `titular.pedido_criado`, `titular.pedido_atendido`. Consome `usuario.removido` (aplica exclusão em cascata pelos módulos por evento próprio de exclusão).

## Contrato
Mascarar texto (servidor), registrar consentimento, criar e atender pedido de titular, ler auditoria (plataforma), explicar por que o aluno vê um item.

## Telas
Perfil e privacidade (aluno); Segurança e LGPD (plataforma).

## Filtro de dados pessoais em duas camadas
1. **No navegador**, antes de enviar: modelo pequeno de detecção de dados pessoais rodando com transformers.js (candidato principal: o Privacy Filter aberto da OpenAI; alternativa: modelo multilíngue em ONNX). O aluno vê a parte sensível virar tarja animada no próprio texto.
2. **No servidor**, sempre: regras fixas para CPF e CNPJ com dígito verificador, e-mail, telefone e padrões de chave e token. O servidor nunca confia no navegador: quem chamar a API direto também passa pelo filtro.

Categorias: nome, CPF, CNPJ, e-mail, telefone, endereço, chaves e segredos, relato de saúde que identifique alguém.

## Regras
- Texto cru de aluno (tutor, reflexão) nunca é visível para a empresa. Agregados só com 5 ou mais pessoas.
- Conversas do tutor têm retenção configurável por empresa e podem ser apagadas pelo aluno.
- Toda leitura sensível e todo acesso negado vai para auditoria.
- Validar na primeira issue o tamanho do modelo no navegador e o comportamento no celular.
