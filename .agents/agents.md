# X-Flow Agent Instructions

Antes de código novo ou de uma funcionalidade, faz o briefing rápido de skills e agentes definido no `AGENTS.md` da raiz.

Read `X-FLOW_MASTER_BLUEPRINT.md` completely before work.
Build one approved phase at a time.
UI copy is pt-PT; code and database identifiers are English.
Vehicle is the domain center.
Use the thin canonical X-FLOW by X-Motion logo.
All images added to the public website (`site/public/images/`) must be clean, without any logo watermark overlay.
All images added to the public website (`site/public/images/`) or CMS with visible vehicle license plates MUST have real license plates covered/replaced with the X-Motion plate (`X xx xmotion`), never showing real customer plates.
Roof photo is mandatory in check-in.
Time Book keeps actual panel/stage times separate from estimates and shows sample count/confidence.
Use deterministic code for finance, stock and conflicts.
AI recommends; important actions require authenticated confirmation.
Use organization_id + RLS from the first migration.
Never use real customer data or expose secrets.
Run lint, typecheck, tests, build and browser validation before handoff.

## Regras de Orçamentos (X-Motion)
- **Sinal de adjudicação (20%):** só pode ser incluído em **trabalhos grandes** (como **PPF** ou **Car Wrap / Color PPF**). Em trabalhos menores/parciais (ex.: Chrome Delete isolado, óticas, pequenos detalhes), **não** colocar a cláusula dos 20%.
- **Justificação obrigatória dos 20%:** indicar sempre que o sinal de 20% na adjudicação se destina à **reserva de material e agendamento** (com os restantes 80% pagos aquando da entrega).
- **Nomes de ficheiros:** nunca incluir o preço no nome do ficheiro do orçamento (ex.: usar `orcamento_cliente_viatura_essencial.pdf`, nunca `..._2000.pdf`).
- **Cores claras, vermelho e amarelo (mudança de cor):** sempre que a cor original for clara (branco, prata, cinza claro, bege, champagne, etc.) ou viva/contrastante (vermelho, amarelo, laranja), indicar explicitamente a cor original no orçamento e incluir uma nota leve a explicar que, por essa cor de origem, o trabalho exige cuidado adicional e maior desmontagem de peças para garantir cobertura total sem expor a pintura original (sem referir diretamente cobrança extra).
