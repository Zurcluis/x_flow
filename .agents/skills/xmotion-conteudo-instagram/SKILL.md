---
name: xmotion-conteudo-instagram
description: Padrao editorial, visual e tecnico da X-Motion (Barcelos) para criar e adaptar Posts 4:5, Carrosseis e Stories 9:16 do Instagram com duas alternativas visuais (Opcao A Escura / Opcao B Clara), zonas seguras e sem repetir carros no mesmo mes.
---

# X-Motion Conteudo Instagram (`@x_motion.wrap`)

Guia operacional inicializado no projeto para produzir conteudo visual e editorial pronto a publicar em `public/conteudos/` e ligado ao modulo `/marketing`.

## Regras inegociaveis da marca
1. **Lingua e tom:** portugues europeu (`pt-PT`), tratamento direto por **"tu"** (nunca *"gostaria"*, *"o seu carro"*, *"partilhe"*, *"envie-nos"*).
2. **Proibicoes absolutas:** zero emojis (`\p{Extended_Pictographic}`); nunca escrever *"atelier"* ou *"ateliê"* (usar sempre *"o nosso espaço"* ou *"em Barcelos"*).
3. **Sem repeticao no mesmo mes:** nenhum carro aparece isolado em mais do que uma publicacao principal/Story do mesmo mes (cada Story usa um veiculo ou detalhe exclusivo, exceto na montagem de fecho de ano).
4. **Identidade visual X-Motion:**
   - **Opcao A (Estudio Escuro):** fundo `#0d0f0e`, texto `#f2f1ec`, destaque dourado `#c5aa79`.
   - **Opcao B (Editorial Claro):** fundo marfim `#f2f1ec`, tinta `#111311`, acento bronze `#8d7448`.
   - Tipografia `Plus Jakarta Sans`, cantos vivos (`border-radius: 0`), logo `xmotion` em topo esquerdo.
5. **Seguranca de fotografias:** ocultar ou cortar marcas d'agua `xmotion` antigas de rodape antes de exportar; confirmar visualmente o PNG final antes de ligar a `src/domains/marketing/december-seed.ts`.

## Formatos e zonas seguras
- **Feed / Carrossel (`4:5`):** `1080×1350`px (`public/conteudos/carrossel-.../` ou `post-.../`).
- **Stories (`9:16`):** `1080×1920`px (`public/conteudos/stories-dezembro/`).
  - Respeitar **210px** livres no topo (avatar + barras de progresso do Instagram) e **200px** livres na base (barra *"Enviar mensagem"*).
  - Nos Stories com sticker nativo (*Sondagem*, *Caixa de Perguntas* ou *Link*), reservar ~280–320px livres no terço inferior para colocar o sticker sem tapar fotografias nem texto.

## Fluxo minimo ao criar novos conteudos
1. Confirmar em `src/domains/marketing/december-seed.ts` que o veiculo ainda nao esta usado no mesmo mes.
2. Produzir sempre **pelo menos 2 opcoes visuais** (ex.: **Opcao A Escura** + **Opcao B Clara / angulo alternativo**) com `1080×1920` (Story) ou `1080×1350` (Post).
3. Inspecionar os PNGs gerados visualmente e atualizar `december-seed.ts` + tabela `social_posts` em Postgres.
4. Correr `npx vitest run tests/unit/marketing-rules.test.ts tests/unit/marketing-rbac.test.tsx`, `npm run typecheck` e validar no leitor `/marketing` → `Stories`.
