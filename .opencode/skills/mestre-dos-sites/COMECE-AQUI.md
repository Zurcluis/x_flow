# Mestre dos Sites · comece aqui

Esta skill faz o Claude pegar o site de qualquer negócio pelo link e devolver um site novo, de nível profissional, em poucos minutos: abertura com a foto da pessoa ocupando a tela, letra elegante, peças que explicam o serviço em movimento (a jornada que fica fixa na rolagem, o mosaico de serviços com foto) e uma página de antes e depois pronta para mostrar ao cliente.

Veja um exemplo pronto, com uma profissional fictícia: https://fisio-livia-andrade-novo.vercel.app/antes-e-depois.html

Serve para fazer proposta de site para clientes (dentista, nutricionista, fisioterapeuta, advogado, restaurante, loja) e para refazer o seu próprio.

## O que você precisa

- O **Claude Code** no seu computador (no app do Claude, aba Code, ou no terminal). No chat comum do navegador ela não roda, porque precisa abrir o site e baixar as fotos.
- **Google Chrome** instalado (a skill usa o Chrome escondido para ler o site e tirar as fotos do antes e depois).
- **Node.js** 18 ou mais novo. Se não tiver, peça ao próprio Claude: "instala o Node para mim" (ou baixe em nodejs.org).
- **Mac:** o recorte da pessoa (tirar o fundo da foto) usa um recurso do próprio macOS e funciona sozinho. **Windows:** a skill funciona inteira, só sem o recorte; a abertura sai com a foto em moldura.
- Custo: nenhum além do seu plano do Claude. A skill não usa crédito de serviço nenhum e não precisa de chave.

## Instalar (uma vez)

**Opção 1, mais fácil:** abra o Claude Code numa pasta sua de trabalho, arraste o arquivo `mestre-dos-sites.zip` para o chat e escreva:

```
Instale esta skill para mim em ~/.claude/skills (para valer em todos os projetos) e confirme quando estiver pronta.
```

**Opção 2, à mão:** descompacte o zip e coloque a pasta `mestre-dos-sites` dentro de:
- Mac: `~/.claude/skills/` (a pasta `.claude` fica na sua pasta de usuário; no Finder, aperte Cmd + Shift + . para ver pastas ocultas)
- Windows: `C:\Users\<seu usuário>\.claude\skills\`

Feche e abra o Claude Code. Pronto.

**Sem instalar:** arraste o zip para a conversa junto com o pedido. O Claude descompacta e usa na hora.

## Primeiro pedido (copie e cole, trocando o link)

```
/mestre-dos-sites https://site-do-negocio.com.br
```

Ou em texto comum: "Melhora esse site: https://site-do-negocio.com.br".

## O que vai acontecer

1. **Captura (10 a 25 segundos):** o Claude lê o site inteiro e as páginas de dentro (sobre, serviços, contato), baixa as fotos e o logo, recorta a pessoa das fotos e abre no navegador o raio-x do site atual: os problemas, as cores, as fotos.
2. **Folha:** ele olha todas as fotos de uma vez e escolhe a melhor para abrir o site.
3. **Conteúdo:** ele escreve os textos do site novo usando só o que o site atual diz. Nada inventado: nem serviço, nem preço, nem depoimento.
4. **Finalizar (5 segundos):** o programa monta a página, confere tudo (fotos, links, celular, contatos) e abre o site novo e o antes e depois.

Tudo junto leva de 3 a 6 minutos. No teste, do link ao site pronto: 160 segundos.

## O que você recebe

Na pasta `sites-melhorados/<nome-do-site>/`:

- `index.html`: o site novo. Abra no navegador e role a página para ver o movimento.
- `antes-e-depois.html`: a página para mostrar ao cliente, com a barra que você arrasta entre o antes e o depois, os problemas do site atual e a versão do celular.
- `site-novo.zip`: o site inteiro num arquivo, para enviar ou publicar.
- `captura/`: as fotos do antes e do depois (bom para post e para proposta).

## Dica de ouro: as fotos fazem o site

O site novo usa as fotos que o site atual tem. Com foto profissional da pessoa no consultório ou no espaço, o resultado fica de agência. Com selfie ou foto de banco de imagem, fica bom, mas não chega lá.

Tem fotos melhores do cliente? Coloque na pasta `sites-melhorados/<nome-do-site>/img/` e peça: "use a foto nova-abertura.jpg na abertura e a nova-sobre.jpg no sobre". O Claude troca e monta de novo.

## Ajustes

Peça em linguagem comum, uma coisa de cada vez:

- "Troca a foto da abertura pela foto 04."
- "Muda a cor principal para verde-escuro."
- "Tira a seção de imprensa."
- "Troca a letra por uma mais forte."
- "Coloca o mapa do segundo endereço."

O Claude muda só aquilo e monta de novo em segundos.

## Antes de mostrar ou publicar

- O site novo sai com a faixa "Prévia de proposta" no topo. Ela some quando o site é seu ou quando o cliente aprovou: peça "tira a faixa de prévia, o site é meu".
- Confira os contatos (WhatsApp, telefone, endereço) antes de enviar ao cliente.
- Não publique o site de outra pessoa sem a autorização dela. Proposta é para mostrar, não para colocar no ar.
- Para publicar (com autorização), peça ao Claude: "publica esse site na Vercel" ou "me ajuda a subir na minha hospedagem".
