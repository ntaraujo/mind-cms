# Nota documental #154 — Kokoro-82M v1.0, pf_dora e publicação

Data: 21/12/2026. Escopo: fontes primárias públicas sobre o modelo, a voz, a ferramenta e os produtos sonoros. Esta nota registra evidências e limites; não constitui parecer jurídico nem autorização operacional para produzir ou publicar.

## Conclusão documental

O autor declara pesos Apache-2.0 e acolhe a implantação do modelo em casos reais e APIs comerciais. A voz `pf_dora` consta no repositório oficial desse modelo e na lista oficial PT-BR. As fontes examinadas não apresentam uma autorização específica para distribuição de WAVs gerados com `pf_dora` ou de vídeos que os incorporem, nem classificam expressamente o WAV sob uma licença de saída. Portanto, a pendência de **confirmação específica para o produto publicado** permanece aberta; a declaração genérica de uso comercial é evidência favorável, com alcance distinto.

## Evidências por objeto

1. **Pesos do modelo.** O [model card do autor](https://huggingface.co/hexgrad/Kokoro-82M) identifica v1.0 e diz “Apache-licensed weights”; também registra “We welcome the deployment of the model in real use cases” e menciona APIs comerciais. O SHA-256 publicado de `kokoro-v1_0.pth` é `496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4`. A decisão informada para #154 é manter pesos fora da distribuição.
2. **Voz.** O [catálogo do autor](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md#brazilian-portuguese) identifica `pf_dora`, PT-BR e prefixo de hash `07e4ff98`. A [página do arquivo](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/voices/pf_dora.pt) o situa no repositório com metadado Apache-2.0 e informa SHA-256 `07e4ff987c5d5a8c3995efd15cc4f0db7c4c15e881b198d8ab7f67ecf51f5eb7`. O catálogo não traz licença individual de saída para a voz nem declaração separada sobre direitos de personalidade. O enquadramento Apache da voz decorre da licença indicada no nível do repositório, sem documento individual adicional identificado.
3. **Ferramenta.** O [repositório oficial da biblioteca Kokoro](https://github.com/hexgrad/kokoro) identifica licença Apache-2.0 e documenta a criação de WAV. A biblioteca e o modelo são objetos de licenciamento distintos do áudio obtido. Na receita PT-BR, [eSpeak NG](https://github.com/espeak-ng/espeak-ng#license-information) é utilizado como ferramenta fonética e seu projeto declara GPL-3.0 ou posterior, com outros componentes e licenças listados. A análise de distribuição de componentes e de suas condições depende do que efetivamente for distribuído; a publicação proposta entrega áudio/vídeo, sem pesos, e esta nota não estabelece que as condições de distribuição das ferramentas se apliquem automaticamente ao WAV.
4. **WAV gerado.** O exemplo do autor mostra a geração e gravação em WAV, enquanto a declaração comercial trata do uso do modelo. Não foi identificada, nas fontes consultadas, cláusula que conceda expressamente direitos de publicação de cada arquivo gerado, escolha a licença desse arquivo ou defina sua titularidade. Também não há base nesta pesquisa para afirmar que o WAV seja necessariamente obra derivada dos pesos ou que esteja automaticamente sob Apache-2.0.
5. **Vídeo publicado.** Incorporar WAV a vídeo acrescenta direitos e condições sobre roteiro, imagens, música, fonte, marcas e plataforma, além de eventuais direitos de terceiros incidentes sobre a voz ou a saída. A liberação da biblioteca ou dos pesos, isoladamente, não certifica todos esses direitos. A identificação de direitos e o uso final de #154 exigem avaliação pelo responsável jurídico/editorial.

## Alcance do texto Apache

A [Apache License 2.0, seções 1, 2 e 4](https://www.apache.org/licenses/LICENSE-2.0), define obra e obras derivadas, concede direitos sobre esses objetos e estabelece condições para sua redistribuição, incluindo cópia da licença e avisos conforme o caso. A seção 7 afasta garantias, inclusive de titularidade e não infração. A licença não contém nesta fonte uma regra específica classificando saídas de inferência de modelos de fala. A aplicabilidade dessas disposições a um WAV ou vídeo concreto exige análise; é incorreto tratar as obrigações da seção 4 como comprovadamente incidentes em todo áudio apenas pelo uso da ferramenta.

## Dados e atribuição

O [model card, “Training Details” e “Creative Commons Attribution”](https://huggingface.co/hexgrad/Kokoro-82M#creative-commons-attribution), declara dados permissivos ou sem copyright e identifica contribuições Koniwa CC BY 3.0 e SIWIS CC BY 4.0 no treinamento de v1.0. O [catálogo de vozes](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) identifica atribuições específicas em outras vozes; para `pf_dora` não informa atribuição individual. As fontes não esclarecem, por si, quais obrigações dessas fontes incidem sobre cada WAV ou vídeo. Preserve os links e a procedência para avaliação, sem afirmar uma obrigação universal de créditos na mídia.

Crédito de proveniência sugerido, sujeito à revisão: “Narração sintetizada com Kokoro-82M v1.0, voz pf_dora, de hexgrad e colaboradores; informações do modelo e dos dados: https://huggingface.co/hexgrad/Kokoro-82M”.

## Pendências e limites da pesquisa

- Confirmar com a área jurídica responsável se a documentação genérica e a licença aplicável satisfazem o padrão de autorização da publicação #154; se o padrão exigir declaração expressa do titular sobre saída ou voz, obter essa declaração por canal autorizado.
- Confirmar direitos dos roteiros, demais materiais do vídeo, voz e regras do destino efetivo, e avaliar as atribuições pertinentes conforme uso e jurisdição.
- A pesquisa consultou documentos e metadados públicos sem acesso autenticado. Não baixou pesos, instalou ferramentas, produziu mídia ou verificou a qualidade de áudio.
- A receita operacional e o mapa de arquivos estão arquivados junto desta nota; ela preserva suas evidências anteriores e explicita a lacuna da licença do produto.
