export const projectFilters = [
  "Todos",
  "PPF",
  "Color PPF",
  "Car Wrap",
  "Personalização",
  "Mota",
  "Especiais",
] as const;

export type ProjectFilter = (typeof projectFilters)[number];
export type ProjectCategory = Exclude<ProjectFilter, "Todos">;

export type ProjectImage = {
  src: string;
  width: number;
  height: number;
  alt: string;
};

export type Project = {
  slug: string;
  title: string;
  subtitle: string;
  tag: string;
  image: string;
  width: number;
  height: number;
  alt: string;
  categories: ProjectCategory[];
  description: string;
  gallery: ProjectImage[];
  wide?: boolean;
};

export const projects: Project[] = [
  {
    slug: "bmw-m3",
    title: "BMW M3",
    subtitle: "Azul-violeta",
    tag: "CAR WRAP",
    image: "/images/projects/bmw-m3/cover.webp",
    width: 1600,
    height: 1680,
    alt: "BMW M3 em tom azul-violeta, trabalho X-Motion",
    categories: ["Car Wrap"],
    description:
      "Uma mudança de cor profunda, com brilho e reflexos que valorizam as linhas do M3. O resultado foi pensado para o carro e para o uso real.",
    gallery: [
      {
        src: "/images/projects/bmw-m3/02.webp",
        width: 1600,
        height: 1680,
        alt: "Frente do BMW M3 em tom azul-violeta",
      },
      {
        src: "/images/projects/bmw-m3/03.webp",
        width: 1600,
        height: 1680,
        alt: "Vista traseira do BMW M3 ao pôr do sol",
      },
      {
        src: "/images/projects/bmw-m3/04.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe da carroçaria do BMW M3",
      },
    ],
  },
  {
    slug: "ferrari-458-speciale",
    title: "Ferrari 458 Speciale",
    subtitle: "Proteção PPF",
    tag: "PPF",
    image: "/images/projects/ferrari-458-speciale/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Ferrari 458 Speciale com proteção PPF, no espaço X-Motion",
    categories: ["PPF"],
    description:
      "Proteção PPF aplicada com atenção às zonas expostas e aos contornos da carroçaria. O brilho original mantém-se, com uma camada de cuidado adicional.",
    gallery: [
      {
        src: "/images/projects/ferrari-458-speciale/02.webp",
        width: 1600,
        height: 1680,
        alt: "Jante forjada e escudo Scuderia da Ferrari 458 Speciale no espaço X-Motion",
      },
      {
        src: "/images/projects/ferrari-458-speciale/03.webp",
        width: 1600,
        height: 1680,
        alt: "Frente da Ferrari 458 Speciale em preparação PPF no espaço X-Motion",
      },
      {
        src: "/images/projects/ferrari-458-speciale/04-process.webp",
        width: 1600,
        height: 1680,
        alt: "Aplicação de película PPF na ótica e entrada de ar da Ferrari 458 Speciale",
      },
      {
        src: "/images/projects/ferrari-458-speciale/05-finish.webp",
        width: 1600,
        height: 1680,
        alt: "Acabamento de película PPF à mão na Ferrari 458 Speciale",
      },
    ],
  },
  {
    slug: "bmw-m4",
    title: "BMW M4",
    subtitle: "Areia clara",
    tag: "CAR WRAP",
    image: "/images/projects/bmw-m4/cover.webp",
    width: 1600,
    height: 1680,
    alt: "BMW M4 em tom areia clara, trabalho X-Motion",
    categories: ["Car Wrap"],
    description:
      "Um tom quente e um acabamento uniforme, com atenção aos contornos, às grelhas e aos detalhes da carroçaria.",
    gallery: [
      {
        src: "/images/projects/bmw-m4/02.webp",
        width: 1600,
        height: 1680,
        alt: "Vista traseira do BMW M4 em tom areia clara",
      },
      {
        src: "/images/projects/bmw-m4/03.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe da jante e da lateral do BMW M4",
      },
      {
        src: "/images/projects/bmw-m4/04.webp",
        width: 1600,
        height: 1680,
        alt: "Traseira do BMW M4 no espaço X-Motion",
      },
    ],
  },
  {
    slug: "mercedes-maybach",
    title: "Mercedes-Maybach",
    subtitle: "Dois tons",
    tag: "CAR WRAP",
    image: "/images/projects/mercedes-maybach/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Mercedes-Maybach de dois tons, trabalho X-Motion",
    categories: ["Car Wrap"],
    description:
      "Dois tons, uma leitura de contraste. O projeto foi executado com atenção às linhas, às molduras e aos acabamentos.",
    gallery: [
      {
        src: "/images/projects/mercedes-maybach/02.webp",
        width: 1600,
        height: 1680,
        alt: "Vista lateral da Mercedes-Maybach de dois tons",
      },
      {
        src: "/images/projects/mercedes-maybach/03.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe da grelha frontal da Mercedes-Maybach",
      },
      {
        src: "/images/projects/mercedes-maybach/04.webp",
        width: 1600,
        height: 1680,
        alt: "Mercedes-Maybach no espaço X-Motion",
      },
    ],
  },
  {
    slug: "bmw-s1000rr",
    title: "BMW M 1000 RR",
    subtitle: "Carbono · Proteção PPF",
    tag: "PPF · MOTA",
    image: "/images/projects/bmw-s1000rr/cover.webp",
    width: 1600,
    height: 1680,
    alt: "BMW M 1000 RR em carbono com proteção PPF, trabalho X-Motion",
    categories: ["PPF", "Mota"],
    description:
      "Aplicação de película de proteção de pintura (PPF) transparente sobre carenagens em carbono, preservando o brilho original e protegendo contra gravilha e desgaste.",
    gallery: [
      {
        src: "/images/projects/bmw-s1000rr/02.webp",
        width: 1600,
        height: 1680,
        alt: "Vista lateral da BMW M 1000 RR",
      },
      {
        src: "/images/projects/bmw-s1000rr/03.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe da frente e carenagem em carbono da BMW M 1000 RR",
      },
      {
        src: "/images/projects/bmw-s1000rr/04.webp",
        width: 1600,
        height: 1680,
        alt: "Vista traseira da BMW M 1000 RR no espaço X-Motion",
      },
    ],
  },
  {
    slug: "corvette-z06",
    title: "Chevrolet Corvette Z06",
    subtitle: "Azul vibrante · Color PPF",
    tag: "COLOR PPF",
    image: "/images/projects/corvette-z06/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Chevrolet Corvette Z06 em Color PPF azul vibrante no espaço X-Motion",
    categories: ["Color PPF"],
    description:
      "Mudança do vermelho original para um azul vibrante em Color PPF no nosso espaço, combinando presença estética e proteção física da pintura em cada entrada de ar e vinco aerodinâmico do Corvette Z06.",
    gallery: [
      {
        src: "/images/projects/corvette-z06/02.webp",
        width: 1600,
        height: 1680,
        alt: "Vista traseira 3/4 do Chevrolet Corvette Z06 no espaço X-Motion",
      },
      {
        src: "/images/projects/corvette-z06/03.webp",
        width: 1600,
        height: 1680,
        alt: "Motor V8 do Chevrolet Corvette Z06 sob reflexo X-Motion",
      },
      {
        src: "/images/projects/corvette-z06/04.webp",
        width: 1600,
        height: 1680,
        alt: "Frente simétrica do Chevrolet Corvette Z06 no espaço X-Motion",
      },
      {
        src: "/images/projects/corvette-z06/05.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe da entrada de ar lateral do Chevrolet Corvette Z06",
      },
    ],
  },
  {
    slug: "porsche-911-gt3",
    title: "Porsche 911 GT3",
    subtitle: "Midnight Navy Blue · Color PPF",
    tag: "COLOR PPF",
    image: "/images/projects/porsche-911-gt3/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Porsche 911 GT3 em Midnight Navy Blue Color PPF no espaço X-Motion",
    categories: ["Color PPF"],
    description:
      "Mudança do branco original para Midnight Navy Blue com Color PPF, juntando presença estética e proteção da pintura original numa só aplicação.",
    gallery: [
      {
        src: "/images/projects/porsche-911-gt3/02.webp",
        width: 1600,
        height: 1680,
        alt: "Traseira do Porsche 911 GT3 no espaço X-Motion",
      },
      {
        src: "/images/projects/porsche-911-gt3/03.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe da jante e pinça amarela do Porsche 911 GT3",
      },
      {
        src: "/images/projects/porsche-911-gt3/04.webp",
        width: 1600,
        height: 1680,
        alt: "Soleira em carbono e acabamento interior do Porsche 911 GT3",
      },
      {
        src: "/images/projects/porsche-911-gt3/05.webp",
        width: 1600,
        height: 1680,
        alt: "Asa traseira e ótica do Porsche 911 GT3 no espaço X-Motion",
      },
    ],
  },
  {
    slug: "bmw-m3-nardo-grey-ppf",
    title: "BMW M3 E92",
    subtitle: "Nardo Grey · Color PPF",
    tag: "COLOR PPF",
    image: "/images/projects/bmw-m3-nardo-grey-ppf/cover.webp",
    width: 1600,
    height: 1680,
    alt: "BMW M3 E92 em Color PPF Nardo Grey pela X-Motion",
    categories: ["Color PPF"],
    description:
      "Transformação completa de um BMW M3 E92 para Nardo Grey em Color PPF, juntando a profundidade de acabamento sólido de alta definição com proteção física da pintura e contrastes em preto brilhante e pinças amarelas.",
    gallery: [
      {
        src: "/images/projects/bmw-m3-nardo-grey-ppf/cover.webp",
        width: 1600,
        height: 1680,
        alt: "Vista três quartos dianteira do BMW M3 E92 em Color PPF Nardo Grey",
      },
      {
        src: "/images/projects/bmw-m3-nardo-grey-ppf/02.webp",
        width: 1600,
        height: 1680,
        alt: "Vista traseira três quartos do BMW M3 E92 em Nardo Grey com spoiler em carbono",
      },
      {
        src: "/images/projects/bmw-m3-nardo-grey-ppf/03.webp",
        width: 1600,
        height: 1680,
        alt: "Frente completa do BMW M3 E92 em Color PPF Nardo Grey",
      },
      {
        src: "/images/projects/bmw-m3-nardo-grey-ppf/04.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe da jante preta, pinça amarela e guelra M3 sobre Nardo Grey",
      },
      {
        src: "/images/projects/bmw-m3-nardo-grey-ppf/05.webp",
        width: 1600,
        height: 1680,
        alt: "BMW M3 E92 Nardo Grey ao entardecer com brilho uniforme na carroçaria",
      },
    ],
  },
  {
    slug: "mercedes-amg-gts",
    title: "Mercedes-AMG GT S",
    subtitle: "Azul metálico",
    tag: "CAR WRAP",
    image: "/images/projects/mercedes-amg-gts/cover.webp",
    width: 1600,
    height: 1312,
    alt: "Mercedes-AMG GT S em azul metálico no espaço X-Motion",
    categories: ["Car Wrap"],
    description:
      "Recebido em branco e entregue no nosso espaço em azul metálico profundo, com atenção contínua às grelhas, entradas de ar e contornos da carroçaria.",
    gallery: [
      {
        src: "/images/projects/mercedes-amg-gts/02.webp",
        width: 1600,
        height: 1680,
        alt: "Traseira do Mercedes-AMG GT S com asa fixa no espaço X-Motion",
      },
      {
        src: "/images/projects/mercedes-amg-gts/03.webp",
        width: 1600,
        height: 1680,
        alt: "Interior da porta e habitáculo do Mercedes-AMG GT S em estúdio",
      },
      {
        src: "/images/projects/mercedes-amg-gts/04.webp",
        width: 1600,
        height: 1680,
        alt: "Perfil lateral completo do Mercedes-AMG GT S no espaço X-Motion",
      },
      {
        src: "/images/projects/mercedes-amg-gts/05.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe da entrada lateral V8 Biturbo do Mercedes-AMG GT S",
      },
    ],
  },
  {
    slug: "audi-rs-q8",
    title: "Audi RS Q8",
    subtitle: "Preto mate · Full PPF e interior",
    tag: "FULL PPF",
    image: "/images/projects/audi-rs-q8/cover.webp",
    width: 1600,
    height: 1792,
    alt: "Audi RS Q8 com Full PPF preto mate no espaço X-Motion",
    categories: ["PPF"],
    description:
      "Proteção integral em PPF preto mate no exterior e aplicação dedicada nas superfícies sensíveis do habitáculo, preservando cada painel e consola.",
    gallery: [
      {
        src: "/images/projects/audi-rs-q8/02.webp",
        width: 1600,
        height: 1792,
        alt: "Frente 3/4 do Audi RS Q8 com acabamento mate no espaço X-Motion",
      },
      {
        src: "/images/projects/audi-rs-q8/03.webp",
        width: 1600,
        height: 1792,
        alt: "Traseira do Audi RS Q8 no espaço X-Motion",
      },
      {
        src: "/images/projects/audi-rs-q8/04.webp",
        width: 1600,
        height: 1792,
        alt: "Consola interior do Audi RS Q8 protegida com PPF",
      },
      {
        src: "/images/projects/audi-rs-q8/05.webp",
        width: 1600,
        height: 1792,
        alt: "Detalhe do quarto traseiro mate do Audi RS Q8",
      },
    ],
  },
  {
    slug: "chrome-delete-preto-mate",
    title: "Chrome Delete Preto Mate",
    subtitle: "Frisos e contornos · BMW",
    tag: "CHROME DELETE",
    image: "/images/projects/chrome-delete-preto-mate/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Chrome Delete em preto mate nos frisos de porta na X-Motion",
    categories: ["Personalização"],
    description:
      "Eliminação integral de cromados nos frisos e molduras das janelas em vinil preto mate, com recorte limpo junto às borrachas e acabamento uniforme de origem.",
    gallery: [
      {
        src: "/images/projects/chrome-delete-preto-mate/cover.webp",
        width: 1600,
        height: 1680,
        alt: "Acabamento final do Chrome Delete preto mate nos frisos das portas",
      },
      {
        src: "/images/projects/chrome-delete-preto-mate/02.webp",
        width: 1600,
        height: 1680,
        alt: "Aplicação de vinil preto mate com espátula técnica no friso da porta",
      },
      {
        src: "/images/projects/chrome-delete-preto-mate/03.webp",
        width: 1600,
        height: 1680,
        alt: "Recorte de precisão nos contornos durante o Chrome Delete",
      },
      {
        src: "/images/projects/chrome-delete-preto-mate/04.webp",
        width: 1600,
        height: 1680,
        alt: "Moldagem da curva traseira do friso em preto mate com fita de proteção",
      },
      {
        src: "/images/projects/chrome-delete-preto-mate/05.webp",
        width: 1600,
        height: 1680,
        alt: "Vista de detalhe do vidro lateral traseiro com Chrome Delete concluído",
      },
    ],
  },
  {
    slug: "ppf-opticas-mercedes",
    title: "Proteção PPF em Óticas",
    subtitle: "Óticas dianteiras · Mercedes-AMG",
    tag: "PPF ÓTICAS",
    image: "/images/projects/ppf-opticas-mercedes/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Aplicação de película PPF em óticas dianteiras de Mercedes-AMG na X-Motion",
    categories: ["Personalização", "PPF"],
    description:
      "Proteção dedicada de óticas dianteiras em película PPF transparente de alta clareza ótica, prevenindo picadas de gravilha, amarelecimento UV e micro-riscos.",
    gallery: [
      {
        src: "/images/projects/ppf-opticas-mercedes/cover.webp",
        width: 1600,
        height: 1680,
        alt: "Técnico da X-Motion a aplicar película PPF na ótica dianteira",
      },
      {
        src: "/images/projects/ppf-opticas-mercedes/02.webp",
        width: 1600,
        height: 1680,
        alt: "Posicionamento húmido da película PPF sobre a ótica",
      },
      {
        src: "/images/projects/ppf-opticas-mercedes/03.webp",
        width: 1600,
        height: 1680,
        alt: "Moldagem e ajuste dos contornos da ótica em PPF",
      },
      {
        src: "/images/projects/ppf-opticas-mercedes/04.webp",
        width: 1600,
        height: 1680,
        alt: "Ótica dianteira protegida com película PPF transparente e brilho de fábrica",
      },
    ],
  },
  {
    slug: "bancos-carbono-m4",
    title: "Bancos BMW M4 · Carbono",
    subtitle: "Interior e costas de bancos",
    tag: "INTERIOR · DETALHES",
    image: "/images/projects/bancos-carbono-m4/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Costas dos bancos do BMW M4 personalizadas em carbono brilhante na X-Motion",
    categories: ["Personalização"],
    description:
      "Transformação das costas dos bancos do BMW M4 do plástico mate original para acabamento em carbono brilhante, com remate limpo junto às molduras e proteção de detalhe no habitáculo.",
    gallery: [
      {
        src: "/images/projects/bancos-carbono-m4/cover.webp",
        width: 1600,
        height: 1680,
        alt: "Banco do BMW M4 concluído com costas em carbono brilhante",
      },
      {
        src: "/images/projects/bancos-carbono-m4/02.webp",
        width: 1600,
        height: 1680,
        alt: "Estado original das costas do banco em plástico mate antes da aplicação",
      },
      {
        src: "/images/projects/bancos-carbono-m4/03.webp",
        width: 1600,
        height: 1680,
        alt: "Vista central da textura de carbono brilhante nas costas do banco",
      },
      {
        src: "/images/projects/bancos-carbono-m4/04.webp",
        width: 1600,
        height: 1680,
        alt: "Pormenor de contorno e brilho do carbono junto à pele do banco",
      },
      {
        src: "/images/projects/bancos-carbono-m4/05.webp",
        width: 1600,
        height: 1680,
        alt: "Ângulo lateral superior do banco BMW M4 finalizado no espaço X-Motion",
      },
    ],
  },
  {
    slug: "bmw-m2-ppf-carbon",
    title: "BMW M2",
    subtitle: "Teto em PPF Carbon",
    tag: "PPF CARBON",
    image: "/images/projects/bmw-m2-ppf-carbon/cover.webp",
    width: 1600,
    height: 1792,
    alt: "BMW M2 azul com teto em PPF Carbon concluído no espaço X-Motion",
    categories: ["PPF", "Personalização"],
    description:
      "Aplicação de PPF Carbon no tejadilho do BMW M2, combinando textura de fibra de carbono com película de proteção de pintura, remate preciso nas calhas e contorno perfeito junto à antena.",
    gallery: [
      {
        src: "/images/projects/bmw-m2-ppf-carbon/cover.webp",
        width: 1600,
        height: 1792,
        alt: "Vista geral do BMW M2 azul com teto em PPF Carbon no espaço X-Motion",
      },
      {
        src: "/images/projects/bmw-m2-ppf-carbon/02.webp",
        width: 1600,
        height: 1792,
        alt: "Vista superior do tejadilho em PPF Carbon e antena no exterior",
      },
      {
        src: "/images/projects/bmw-m2-ppf-carbon/03.webp",
        width: 1600,
        height: 1792,
        alt: "Pormenor lateral da trama de PPF Carbon junto à calha do teto",
      },
      {
        src: "/images/projects/bmw-m2-ppf-carbon/04.webp",
        width: 1600,
        height: 1792,
        alt: "Detalhe ao ar livre da antena e acabamento em PPF Carbon no BMW M2",
      },
      {
        src: "/images/projects/bmw-m2-ppf-carbon/05.webp",
        width: 1600,
        height: 1792,
        alt: "Macro em estúdio do remate do PPF Carbon na base da antena do BMW M2",
      },
    ],
  },
  {
    slug: "mercedes-amg-gt63",
    title: "Mercedes-AMG GT 63 S Coupé",
    subtitle: "Azul ciano · Full PPF",
    tag: "PPF",
    image: "/images/projects/mercedes-amg-gt63/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Mercedes-AMG GT 63 S Coupé azul ciano com Full PPF",
    categories: ["PPF"],
    description:
      "Proteção integral em PPF transparente para preservar o azul metálico original e a profundidade do brilho sem alterar o visual de fábrica.",
    gallery: [
      {
        src: "/images/projects/mercedes-amg-gt63/02.webp",
        width: 1600,
        height: 1680,
        alt: "Vista traseira 3/4 do Mercedes-AMG GT 63 S Coupé",
      },
      {
        src: "/images/projects/mercedes-amg-gt63/03.webp",
        width: 1600,
        height: 1680,
        alt: "Vista aérea de drone do Mercedes-AMG GT 63 S Coupé",
      },
      {
        src: "/images/projects/mercedes-amg-gt63/04.webp",
        width: 1600,
        height: 1680,
        alt: "Interior e volante AMG do Mercedes-AMG GT 63 S Coupé",
      },
      {
        src: "/images/projects/mercedes-amg-gt63/05.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe da asa em carbono e emblema AMG no Mercedes-AMG GT 63 S Coupé",
      },
    ],
  },
  {
    slug: "seat-leon-cupra-ppf",
    title: "SEAT Leon Cupra",
    subtitle: "Amarelo · Full PPF",
    tag: "PPF",
    image: "/images/projects/seat-leon-cupra-ppf/cover.webp",
    width: 1600,
    height: 1792,
    alt: "SEAT Leon Cupra amarelo com proteção PPF concluída no espaço X-Motion",
    categories: ["PPF"],
    description:
      "Proteção em película PPF transparente num SEAT Leon Cupra amarelo, preservando o brilho intenso da pintura e protegendo para-choques, capô, laterais e arcos contra gravilha e micro-riscos no uso diário.",
    gallery: [
      {
        src: "/images/projects/seat-leon-cupra-ppf/cover.webp",
        width: 1600,
        height: 1792,
        alt: "SEAT Leon Cupra amarelo protegido com PPF no espaço X-Motion",
      },
      {
        src: "/images/projects/seat-leon-cupra-ppf/02.webp",
        width: 1600,
        height: 1792,
        alt: "Frente simétrica do SEAT Leon Cupra amarelo em estúdio",
      },
      {
        src: "/images/projects/seat-leon-cupra-ppf/03.webp",
        width: 1600,
        height: 1792,
        alt: "Vista lateral dianteira do SEAT Leon Cupra com reflexo de estúdio e travagem Brembo",
      },
      {
        src: "/images/projects/seat-leon-cupra-ppf/04.webp",
        width: 1600,
        height: 1792,
        alt: "Vista traseira três quartos do SEAT Leon Cupra amarelo após aplicação de PPF",
      },
      {
        src: "/images/projects/seat-leon-cupra-ppf/05.webp",
        width: 1600,
        height: 1792,
        alt: "Detalhe do perfil lateral e jante traseira do SEAT Leon Cupra no espaço X-Motion",
      },
    ],
  },
  {
    slug: "mercedes-600-sel-w140",
    title: "Mercedes 600 SEL W140 V12",
    subtitle: "Clássico 1992 · Color PPF Preto Brilhante",
    tag: "COLOR PPF",
    image: "/images/projects/mercedes-600-sel-w140/cover.webp",
    width: 1000,
    height: 1055,
    alt: "Mercedes 600 SEL W140 V12 de 1992 em Color PPF preto brilhante no espaço X-Motion",
    categories: ["Color PPF"],
    description:
      "Transformação do azul escuro original para preto brilhante em Color PPF num exemplar icónico de 1992, combinando proteção da pintura e acabamento em estúdio preservando as jantes Monoblock.",
    gallery: [
      {
        src: "/images/projects/mercedes-600-sel-w140/02.webp",
        width: 1000,
        height: 1055,
        alt: "Estrela frontal do Mercedes 600 SEL W140 no espaço X-Motion",
      },
      {
        src: "/images/projects/mercedes-600-sel-w140/03.webp",
        width: 1000,
        height: 1055,
        alt: "Perfil lateral do Mercedes 600 SEL W140 no espaço X-Motion",
      },
      {
        src: "/images/projects/mercedes-600-sel-w140/04.webp",
        width: 1000,
        height: 1055,
        alt: "Detalhe da jante Monoblock cromada do Mercedes 600 SEL W140",
      },
      {
        src: "/images/projects/mercedes-600-sel-w140/05.webp",
        width: 1000,
        height: 1055,
        alt: "Acabamento de detalhe em estúdio no Mercedes 600 SEL W140",
      },
    ],
  },
  {
    slug: "barco-ppf",
    title: "Embarcação PPF",
    subtitle: "Proteção de casco em PPF",
    tag: "PPF Náutico",
    image: "/images/projects/barco-ppf/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Casco de embarcação preto protegido com película PPF transparente pela X-Motion",
    categories: ["PPF", "Especiais"],
    description:
      "Aplicação de película de proteção de pintura (PPF) ao casco de uma embarcação de recreio preta, protegendo o acabamento contra abrasão, salinidade, UV e riscos de atracagem sem alterar o brilho original.",
    gallery: [
      {
        src: "/images/projects/barco-ppf/cover.webp",
        width: 1600,
        height: 1680,
        alt: "Vista lateral do casco preto da embarcação após aplicação de PPF",
      },
      {
        src: "/images/projects/barco-ppf/02.webp",
        width: 1600,
        height: 1680,
        alt: "Posicionamento da película PPF transparente sobre o casco",
      },
      {
        src: "/images/projects/barco-ppf/03.webp",
        width: 1600,
        height: 1680,
        alt: "Moldagem de PPF na proa da embarcação com espátula técnica",
      },
      {
        src: "/images/projects/barco-ppf/04.webp",
        width: 1600,
        height: 1680,
        alt: "Acabamento contínuo da película protetora ao longo do casco",
      },
    ],
  },
  {
    slug: "honda-shadow",
    title: "Honda Shadow",
    subtitle: "Verde metálico camaleão",
    tag: "Mota Wrap",
    image: "/images/projects/honda-shadow/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Honda Shadow personalizada em vinil verde metálico no espaço X-Motion em Barcelos",
    categories: ["Mota", "Car Wrap"],
    description:
      "Mudança de cor integral numa Honda Shadow com película verde metálica profunda, preservando os cromados originais e a identidade clássica do depósito e guarda-lamas.",
    gallery: [
      {
        src: "/images/projects/honda-shadow/cover.webp",
        width: 1600,
        height: 1680,
        alt: "Honda Shadow em verde metálico no espaço X-Motion",
      },
      {
        src: "/images/projects/honda-shadow/02.webp",
        width: 1600,
        height: 1680,
        alt: "Perfil lateral completo da Honda Shadow com contrastes em cromado",
      },
      {
        src: "/images/projects/honda-shadow/03.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe do depósito da Honda Shadow com reflexo verde profundo",
      },
      {
        src: "/images/projects/honda-shadow/04.webp",
        width: 1600,
        height: 1680,
        alt: "Ângulo superior do depósito e guiador da Honda Shadow",
      },
    ],
  },
  {
    slug: "yamaha-mt10",
    title: "Yamaha MT-10",
    subtitle: "Preto acetinado & camaleão",
    tag: "Mota Wrap",
    image: "/images/projects/yamaha-mt10/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Yamaha MT-10 com wrap preto acetinado e apontamentos camaleão no espaço X-Motion",
    categories: ["Mota", "Car Wrap", "Personalização"],
    description:
      "Personalização completa de uma Yamaha MT-10 combinando base preto acetinado com painéis em vinil camaleão azul-violeta e grafismos discretos nas carenagens e depósito.",
    gallery: [
      {
        src: "/images/projects/yamaha-mt10/cover.webp",
        width: 1600,
        height: 1680,
        alt: "Yamaha MT-10 em vista três quartos no espaço X-Motion",
      },
      {
        src: "/images/projects/yamaha-mt10/02.webp",
        width: 1600,
        height: 1680,
        alt: "Frente agressiva da Yamaha MT-10 com óticas LED e carenagem envolvida",
      },
      {
        src: "/images/projects/yamaha-mt10/03.webp",
        width: 1600,
        height: 1680,
        alt: "Transição de cor camaleão azul-violeta no depósito da MT-10",
      },
      {
        src: "/images/projects/yamaha-mt10/04.webp",
        width: 1600,
        height: 1680,
        alt: "Pormenor da entrada de ar e acabamento na carenagem lateral",
      },
    ],
  },
  {
    slug: "yamaha-tracer-900-gt",
    title: "Yamaha Tracer 900 GT",
    subtitle: "Preto acetinado & carbono forjado",
    tag: "Mota Wrap",
    image: "/images/projects/yamaha-tracer-900-gt/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Yamaha Tracer 900 GT em preto acetinado e carbono forjado no espaço X-Motion",
    categories: ["Mota", "Personalização"],
    description:
      "Transformação visual de uma Yamaha Tracer 900 GT com base em preto acetinado e aplicações em textura de carbono forjado nas carenagens, malas laterais e zonas de maior desgaste.",
    gallery: [
      {
        src: "/images/projects/yamaha-tracer-900-gt/cover.webp",
        width: 1600,
        height: 1680,
        alt: "Yamaha Tracer 900 GT em preto acetinado no espaço X-Motion",
      },
      {
        src: "/images/projects/yamaha-tracer-900-gt/02.webp",
        width: 1600,
        height: 1680,
        alt: "Vista frontal da Yamaha Tracer 900 GT sob iluminação de estúdio",
      },
      {
        src: "/images/projects/yamaha-tracer-900-gt/03.webp",
        width: 1600,
        height: 1680,
        alt: "Aplicação em carbono forjado nas carenagens frontais e laterais",
      },
      {
        src: "/images/projects/yamaha-tracer-900-gt/04.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe macro da textura de carbono forjado e cortes limpos",
      },
    ],
  },
  {
    slug: "triciclo-custom",
    title: "Triciclo Custom",
    subtitle: "Acabamento metalizado & detalhes",
    tag: "Projeto Especial",
    image: "/images/projects/triciclo-custom/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Triciclo motorizado personalizado com acabamento metalizado e detalhes em carbono",
    categories: ["Especiais", "Personalização"],
    description:
      "Trabalho de proteção e personalização em triciclo motorizado de carroçaria aberta, com atenção às curvas pronunciadas dos guarda-lamas traseiros, apontamentos em carbono e superfícies cromadas.",
    gallery: [
      {
        src: "/images/projects/triciclo-custom/cover.webp",
        width: 1600,
        height: 1680,
        alt: "Vista frontal simétrica do triciclo customizado",
      },
      {
        src: "/images/projects/triciclo-custom/02.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe frontal da suspensão, óticas e carroçaria metalizada",
      },
      {
        src: "/images/projects/triciclo-custom/03.webp",
        width: 1600,
        height: 1680,
        alt: "Acabamento lateral junto ao escape e bancos estofados",
      },
      {
        src: "/images/projects/triciclo-custom/04.webp",
        width: 1600,
        height: 1680,
        alt: "Painel de instrumentos cromado e comandos do guiador",
      },
    ],
  },
  {
    slug: "citroen-ami",
    title: "Citroën Ami",
    subtitle: "Cinzento metálico acetinado",
    tag: "Quadriciclo Wrap",
    image: "/images/projects/citroen-ami/cover.webp",
    width: 1600,
    height: 1680,
    alt: "Citroën Ami envolvido em vinil cinzento metálico acetinado pela X-Motion",
    categories: ["Car Wrap", "Especiais"],
    description:
      "Mudança de cor completa num quadriciclo elétrico Citroën Ami para cinzento metálico acetinado, transformando os painéis exteriores originais num acabamento uniforme e resistente ao uso urbano.",
    gallery: [
      {
        src: "/images/projects/citroen-ami/cover.webp",
        width: 1600,
        height: 1680,
        alt: "Vista traseira três quartos do Citroën Ami em cinzento acetinado",
      },
      {
        src: "/images/projects/citroen-ami/02.webp",
        width: 1600,
        height: 1680,
        alt: "Perfil lateral do Citroën Ami com acabamento acetinado uniforme",
      },
      {
        src: "/images/projects/citroen-ami/03.webp",
        width: 1600,
        height: 1680,
        alt: "Recorte junto ao farolim e texturização do painel em vinil acetinado",
      },
      {
        src: "/images/projects/citroen-ami/04.webp",
        width: 1600,
        height: 1680,
        alt: "Detalhe do emblema frontal aplicado sobre o vinil cinzento acetinado",
      },
    ],
  },
];

export function getProject(slug: string) {
  return projects.find((project) => project.slug === slug);
}

export function getNextProject(slug: string) {
  const index = projects.findIndex((project) => project.slug === slug);
  return projects[(index + 1) % projects.length];
}
