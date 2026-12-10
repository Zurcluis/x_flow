import type { SocialMediaItem, SocialPostRecord } from "./types";
import {
  STUDIO_CANVAS_PRESETS,
  createLogoLayer,
  createPhotoLayer,
  createTextLayer,
  defaultStudioBackground,
  uidStudio,
  type StudioDocument,
  type StudioLayer,
} from "./studio";

export interface StudioBasePhotoAsset {
  id: string;
  label: string;
  src: string;
}

export const STUDIO_BASE_PHOTOS: StudioBasePhotoAsset[] = [
  { id: "base-mosaico", label: "Mosaico X (99 trabalhos)", src: "/conteudos/_base/mosaico-x-5anos.webp" },
  { id: "base-mosaico-feed", label: "Mosaico X (Publicação 4:5)", src: "/conteudos/_base/mosaico-x-5anos-feed.png" },
  { id: "base-espatula", label: "Espátula no capô", src: "/conteudos/_base/espatula-capo.webp" },
  { id: "base-gt3-frente", label: "Porsche 911 GT3 (Frente)", src: "/conteudos/_base/gt3-frente.webp" },
  { id: "base-gt3-traseira", label: "Porsche 911 GT3 (Traseira)", src: "/conteudos/_base/gt3-traseira.webp" },
  { id: "base-w140", label: "Mercedes W140 600 SEL", src: "/conteudos/_base/w140-black.webp" },
  { id: "base-ferrari", label: "Ferrari 458 Speciale", src: "/conteudos/_base/ferrari-458.webp" },
  { id: "base-lambo", label: "Lamborghini Huracán", src: "/conteudos/_base/lambo-huracan.webp" },
  { id: "base-m4-areia", label: "BMW M4 Areia Clara", src: "/conteudos/_base/m4-areia.webp" },
  { id: "base-m4-traseira", label: "BMW M4 Traseira", src: "/conteudos/_base/m4-traseira.webp" },
  { id: "base-m3-sol", label: "BMW M3 Pôr do Sol", src: "/conteudos/_base/m3-por-sol.webp" },
  { id: "base-corvette", label: "Chevrolet Corvette Z06", src: "/conteudos/_base/corvette-z06.webp" },
  { id: "base-amg-gt63", label: "Mercedes-AMG GT 63", src: "/conteudos/_base/amg-gt63.webp" },
  { id: "base-maybach", label: "Mercedes-Maybach", src: "/conteudos/_base/maybach.webp" },
  { id: "base-rsq8", label: "Audi RS Q8 Preto Mate", src: "/conteudos/_base/audi-rs-q8.webp" },
  { id: "base-macan", label: "Porsche Macan Turbo", src: "/conteudos/_base/porsche-macan.webp" },
  { id: "base-i8", label: "BMW i8 PPF", src: "/conteudos/_base/bmw-i8.webp" },
  { id: "base-panamera-gold", label: "Porsche Panamera Gold", src: "/conteudos/_base/panamera-gold.webp" },
  { id: "base-cupra", label: "Seat Leon Cupra Amarelo", src: "/conteudos/_base/cupra-amarelo.webp" },
  { id: "base-mt10", label: "Yamaha MT-10 Macro", src: "/conteudos/_base/mt10-macro.webp" },
  { id: "base-tracer", label: "Yamaha Tracer 900 GT", src: "/conteudos/_base/tracer-900.webp" },
  { id: "base-shadow", label: "Honda Shadow", src: "/conteudos/_base/honda-shadow.webp" },
  { id: "base-barco-lado", label: "Barco PPF Lateral", src: "/conteudos/_base/barco-lado.webp" },
  { id: "base-barco-proa", label: "Barco PPF Proa", src: "/conteudos/_base/barco-proa.webp" },
  { id: "base-ami", label: "Citroën Ami", src: "/conteudos/_base/citroen-ami.webp" },
  { id: "base-triciclo", label: "Triciclo Custom", src: "/conteudos/_base/triciclo-custom.webp" },
  { id: "base-chrome", label: "Macro Chrome Delete", src: "/conteudos/_base/chrome-delete-macro.webp" },
  { id: "base-optica", label: "PPF Óticas Mercedes", src: "/conteudos/_base/optica-mercedes.webp" },
  { id: "base-m2-carbono", label: "BMW M2 PPF Carbono", src: "/conteudos/_base/m2-carbono.webp" },
];

export interface ExistingContentRecipeMeta {
  id: string;
  matchUrl: string;
  group: "Transição" | "Carrossel 01" | "Carrossel 02" | "Carrossel 03" | "Posts" | "Stories Escuros" | "Stories Claros";
  label: string;
  build: () => StudioDocument;
}

interface FeedRecipeSpec {
  id: string;
  matchUrl: string;
  group: ExistingContentRecipeMeta["group"];
  label: string;
  imageSrc: string;
  eyebrow: string;
  title: string;
  body: string;
  footer?: string;
  slideTag?: string;
}

interface StoryRecipeSpec {
  id: string;
  matchUrl: string;
  group: "Stories Escuros" | "Stories Claros";
  label: string;
  theme: "dark" | "light";
  imageSrc: string;
  eyebrow: string;
  title: string;
  body: string;
  footer?: string;
}

function makeFeedDoc(spec: FeedRecipeSpec): StudioDocument {
  const dims = STUDIO_CANVAS_PRESETS.feed;
  const layers: StudioLayer[] = [
    createPhotoLayer(spec.imageSrc, dims.width, dims.height, "Fotografia principal"),
    createLogoLayer("v2", { x: 60, y: 48, width: 215, height: 112 }),
    ...(spec.slideTag
      ? [
          createTextLayer(spec.slideTag, {
            name: "Número do slide",
            x: 820,
            y: 78,
            width: 200,
            height: 34,
            fontSize: 22,
            fontWeight: 600,
            color: "#c5aa79",
            align: "right",
            letterSpacing: 2.5,
            shadow: true,
          }),
        ]
      : []),
    createTextLayer(spec.eyebrow, {
      name: "Etiqueta",
      x: 60,
      y: 845,
      width: 780,
      height: 36,
      fontSize: 20,
      fontWeight: 600,
      color: "#c5aa79",
      letterSpacing: 3.5,
      uppercase: true,
      shadow: false,
    }),
    createTextLayer(spec.title, {
      name: "Título",
      x: 60,
      y: 896,
      width: 960,
      height: 210,
      fontSize: spec.title.length > 32 ? 66 : 78,
      fontWeight: 700,
      color: "#f2f1ec",
      letterSpacing: -2.2,
      lineHeight: 1.02,
    }),
    ...(spec.body
      ? [
          createTextLayer(spec.body, {
            name: "Descrição",
            x: 60,
            y: 1110,
            width: 940,
            height: 110,
            fontSize: 27,
            fontWeight: 400,
            color: "#d4d0c5",
            letterSpacing: -0.2,
            lineHeight: 1.32,
            shadow: false,
          }),
        ]
      : []),
    ...(spec.footer
      ? [
          createTextLayer(spec.footer, {
            name: "Rodapé",
            x: 60,
            y: 1245,
            width: 960,
            height: 32,
            fontSize: 17,
            fontWeight: 600,
            color: "#c5aa79",
            letterSpacing: 2.2,
            uppercase: true,
            shadow: false,
          }),
        ]
      : []),
  ];

  return {
    id: uidStudio("doc"),
    name: spec.label,
    preset: "feed",
    width: dims.width,
    height: dims.height,
    sourceRecipeId: spec.id,
    background: {
      color: "#0d0f0e",
      topGradient: { enabled: true, color: "#0d0f0e", opacity: 0.85, coverage: 0.28 },
      bottomGradient: { enabled: true, color: "#0d0f0e", opacity: 0.96, coverage: 0.52 },
    },
    layers,
  };
}

function makeStoryDoc(spec: StoryRecipeSpec): StudioDocument {
  const dims = STUDIO_CANVAS_PRESETS.story;
  const isLight = spec.theme === "light";
  const accent = isLight ? "#8d7448" : "#c5aa79";
  const ink = isLight ? "#111311" : "#f2f1ec";
  const muted = isLight ? "#4d4b44" : "#d4d0c5";

  const layers: StudioLayer[] = isLight
    ? [
        createLogoLayer("horizontal", { x: 64, y: 210, width: 245, height: 76 }),
        createTextLayer(spec.eyebrow, {
          name: "Etiqueta",
          x: 64,
          y: 315,
          width: 780,
          height: 34,
          fontSize: 18,
          fontWeight: 600,
          color: accent,
          letterSpacing: 3.4,
          uppercase: true,
          shadow: false,
        }),
        createTextLayer(spec.title, {
          name: "Título",
          x: 64,
          y: 365,
          width: 952,
          height: 220,
          fontSize: 64,
          fontWeight: 700,
          color: ink,
          letterSpacing: -1.8,
          lineHeight: 1.06,
          shadow: false,
        }),
        {
          ...createPhotoLayer(spec.imageSrc, 952, 760, "Fotografia destaque"),
          x: 64,
          y: 620,
        },
        ...(spec.body
          ? [
              createTextLayer(spec.body, {
                name: "Descrição",
                x: 64,
                y: 1418,
                width: 952,
                height: 150,
                fontSize: 28,
                fontWeight: 400,
                color: muted,
                letterSpacing: -0.2,
                lineHeight: 1.35,
                shadow: false,
              }),
            ]
          : []),
        ...(spec.footer
          ? [
              createTextLayer(spec.footer, {
                name: "Chamada / Rodapé",
                x: 64,
                y: 1620,
                width: 952,
                height: 36,
                fontSize: 18,
                fontWeight: 600,
                color: accent,
                letterSpacing: 2,
                uppercase: true,
                shadow: false,
              }),
            ]
          : []),
      ]
    : [
        createPhotoLayer(spec.imageSrc, dims.width, dims.height, "Fotografia de fundo"),
        createLogoLayer("v2", { x: 64, y: 205, width: 240, height: 124 }),
        createTextLayer(spec.eyebrow, {
          name: "Etiqueta",
          x: 64,
          y: 1185,
          width: 820,
          height: 34,
          fontSize: 19,
          fontWeight: 600,
          color: accent,
          letterSpacing: 3.6,
          uppercase: true,
          shadow: false,
        }),
        createTextLayer(spec.title, {
          name: "Título",
          x: 64,
          y: 1235,
          width: 952,
          height: 230,
          fontSize: 66,
          fontWeight: 700,
          color: ink,
          letterSpacing: -2,
          lineHeight: 1.04,
        }),
        ...(spec.body
          ? [
              createTextLayer(spec.body, {
                name: "Descrição",
                x: 64,
                y: 1475,
                width: 940,
                height: 140,
                fontSize: 28,
                fontWeight: 400,
                color: muted,
                letterSpacing: -0.2,
                lineHeight: 1.35,
                shadow: false,
              }),
            ]
          : []),
        ...(spec.footer
          ? [
              createTextLayer(spec.footer, {
                name: "Chamada / Rodapé",
                x: 64,
                y: 1645,
                width: 952,
                height: 34,
                fontSize: 18,
                fontWeight: 600,
                color: accent,
                letterSpacing: 2.2,
                uppercase: true,
                shadow: false,
              }),
            ]
          : []),
      ];

  return {
    id: uidStudio("doc"),
    name: spec.label,
    preset: "story",
    width: dims.width,
    height: dims.height,
    sourceRecipeId: spec.id,
    background: defaultStudioBackground(spec.theme),
    layers,
  };
}

const FEED_RECIPES: FeedRecipeSpec[] = [
  // Carrossel 01 — Car Wrap
  {
    id: "c1-01",
    matchUrl: "/conteudos/carrossel-01-car-wrap/01-mudar-de-cor.png",
    group: "Carrossel 01",
    label: "C1 · 01 Muda a cor",
    imageSrc: "/conteudos/_base/m4-areia.webp",
    eyebrow: "Car Wrap & Color PPF",
    title: "Muda a cor.\nPreserva a origem.",
    body: "Transforma o teu carro sem pintar por cima da tinta de fábrica.",
    footer: "BMW M4 · AREIA CLARA",
    slideTag: "01 / 05",
  },
  {
    id: "c1-02",
    matchUrl: "/conteudos/carrossel-01-car-wrap/02-acabamento-reversivel.png",
    group: "Carrossel 01",
    label: "C1 · 02 Reversível",
    imageSrc: "/conteudos/_base/mt10-macro.webp",
    eyebrow: "Reversível e à medida",
    title: "Acabamento reversível.",
    body: "O Car Wrap e o Color PPF mudam o visual sem alterar o verniz original.",
    footer: "ACABAMENTO ACETINADO · BARCELOS",
    slideTag: "02 / 05",
  },
  {
    id: "c1-03",
    matchUrl: "/conteudos/carrossel-01-car-wrap/03-vinil-ou-color-ppf.png",
    group: "Carrossel 01",
    label: "C1 · 03 Vinil ou Color PPF",
    imageSrc: "/conteudos/_base/lambo-huracan.webp",
    eyebrow: "Qual escolher?",
    title: "Vinil ou Color PPF.",
    body: "O Car Wrap em vinil abre centenas de cores, acetinados e efeitos.",
    footer: "LAMBORGHINI HURACÁN · CORVETTE Z06",
    slideTag: "03 / 05",
  },
  {
    id: "c1-04",
    matchUrl: "/conteudos/carrossel-01-car-wrap/04-integral-ou-detalhes.png",
    group: "Carrossel 01",
    label: "C1 · 04 Integral ou detalhes",
    imageSrc: "/conteudos/_base/amg-gt63.webp",
    eyebrow: "Cobertura à tua medida",
    title: "Integral ou detalhes?",
    body: "Integral: mudança completa de cor com desmontagem cuidada e cortes limpos.",
    footer: "MERCEDES-AMG GT 63 · CAR WRAP",
    slideTag: "04 / 05",
  },
  {
    id: "c1-05",
    matchUrl: "/conteudos/carrossel-01-car-wrap/05-pedir-proposta.png",
    group: "Carrossel 01",
    label: "C1 · 05 Pedir proposta",
    imageSrc: "/conteudos/_base/m4-traseira.webp",
    eyebrow: "A tua proposta",
    title: "Nova cor para o teu carro.",
    body: "Diz-nos o modelo e o ano. Ajudamos-te a escolher o acabamento certo.",
    footer: "ENVIA «COR» POR DM · @X_MOTION.WRAP",
    slideTag: "05 / 05",
  },

  // Carrossel 02 — Zonas PPF
  {
    id: "c2-01",
    matchUrl: "/conteudos/carrossel-02-zonas-ppf/01-4-zonas-estrada.png",
    group: "Carrossel 02",
    label: "C2 · 01 4 zonas estrada",
    imageSrc: "/conteudos/_base/gt3-frente.webp",
    eyebrow: "Proteção PPF",
    title: "4 zonas que sofrem mais na estrada.",
    body: "Descobre onde a gravilha e os riscos batem primeiro no teu carro.",
    footer: "PORSCHE 911 GT3 · PPF",
    slideTag: "01 / 05",
  },
  {
    id: "c2-02",
    matchUrl: "/conteudos/carrossel-02-zonas-ppf/02-frente-e-capo.png",
    group: "Carrossel 02",
    label: "C2 · 02 Frente e capô",
    imageSrc: "/conteudos/_base/gt3-frente.webp",
    eyebrow: "Zona 01 e 02",
    title: "Para-choques e capô.",
    body: "São os painéis que recebem o impacto direto das pedras e insetos em autoestrada.",
    footer: "PORSCHE 911 GT3 · BARCELOS",
    slideTag: "02 / 05",
  },
  {
    id: "c2-03",
    matchUrl: "/conteudos/carrossel-02-zonas-ppf/03-oticas-e-embaladeiras.png",
    group: "Carrossel 02",
    label: "C2 · 03 Óticas e zonas baixas",
    imageSrc: "/conteudos/_base/optica-mercedes.webp",
    eyebrow: "Zona 03 e 04",
    title: "Óticas, espelhos e zonas baixas.",
    body: "Os espelhos e as óticas apanham projeções constantes mesmo a baixa velocidade.",
    footer: "ÓTICA · PARA-CHOQUES · EMBALADEIRAS",
    slideTag: "03 / 05",
  },
  {
    id: "c2-04",
    matchUrl: "/conteudos/carrossel-02-zonas-ppf/04-frontal-ou-integral.png",
    group: "Carrossel 02",
    label: "C2 · 04 Frontal ou integral",
    imageSrc: "/conteudos/_base/gt3-traseira.webp",
    eyebrow: "Escolha de cobertura",
    title: "Frontal ou integral?",
    body: "Frontal foca as 4 zonas dianteiras mais expostas; integral cobre toda a pintura.",
    footer: "PORSCHE 911 GT3 · COBERTURA PPF",
    slideTag: "04 / 05",
  },
  {
    id: "c2-05",
    matchUrl: "/conteudos/carrossel-02-zonas-ppf/05-pedir-proposta-ppf.png",
    group: "Carrossel 02",
    label: "C2 · 05 Pedir proposta PPF",
    imageSrc: "/conteudos/_base/gt3-traseira.webp",
    eyebrow: "A tua proposta",
    title: "Protege o teu carro a tempo.",
    body: "Diz-nos o modelo, o ano e os quilómetros que fazes para definirmos a cobertura certa.",
    footer: "AVALIAÇÃO EM BARCELOS · @X_MOTION.WRAP",
    slideTag: "05 / 05",
  },

  // Carrossel 03 — Projetos especiais
  {
    id: "c3-01",
    matchUrl: "/conteudos/carrossel-03-projetos-especiais/01-muito-alem-de-carros.png",
    group: "Carrossel 03",
    label: "C3 · 01 Muito além de carros",
    imageSrc: "/conteudos/_base/tracer-900.webp",
    eyebrow: "Projetos especiais",
    title: "Muito além de carros.",
    body: "Motas, embarcações e projetos especiais com o mesmo rigor nos contornos.",
    footer: "YAMAHA TRACER 900 GT · WRAP",
    slideTag: "01 / 05",
  },
  {
    id: "c3-02",
    matchUrl: "/conteudos/carrossel-03-projetos-especiais/02-ppf-no-mar.png",
    group: "Carrossel 03",
    label: "C3 · 02 PPF no mar",
    imageSrc: "/conteudos/_base/barco-lado.webp",
    eyebrow: "PPF náutico",
    title: "Proteção no mar.",
    body: "Também aplicamos PPF transparente em cascos de embarcações para proteger o brilho original.",
    footer: "EMBARCAÇÃO PPF · BARCELOS",
    slideTag: "02 / 05",
  },
  {
    id: "c3-03",
    matchUrl: "/conteudos/carrossel-03-projetos-especiais/03-duas-rodas-e-urbanos.png",
    group: "Carrossel 03",
    label: "C3 · 03 Duas rodas e urbanos",
    imageSrc: "/conteudos/_base/honda-shadow.webp",
    eyebrow: "Mudança de cor",
    title: "Duas rodas e urbanos.",
    body: "Das motas clássicas aos quadriciclos elétricos de cidade, cada superfície pede preparação própria.",
    footer: "HONDA SHADOW · CITROËN AMI",
    slideTag: "03 / 05",
  },
  {
    id: "c3-04",
    matchUrl: "/conteudos/carrossel-03-projetos-especiais/04-geometrias-exigentes.png",
    group: "Carrossel 03",
    label: "C3 · 04 Geometrias exigentes",
    imageSrc: "/conteudos/_base/triciclo-custom.webp",
    eyebrow: "Geometrias exigentes",
    title: "Curvas que pedem rigor.",
    body: "Carroçarias abertas, depósitos de mota e triciclos nunca seguem um molde simples.",
    footer: "TRICICLO CUSTOM · PERSONALIZAÇÃO",
    slideTag: "04 / 05",
  },
  {
    id: "c3-05",
    matchUrl: "/conteudos/carrossel-03-projetos-especiais/05-qual-e-o-teu-projeto.png",
    group: "Carrossel 03",
    label: "C3 · 05 Qual é o teu projeto",
    imageSrc: "/conteudos/_base/barco-proa.webp",
    eyebrow: "A tua proposta",
    title: "Qual é o teu projeto?",
    body: "Carro, mota, embarcação ou projeto fora do comum — diz-nos o que queres proteger.",
    footer: "BARCELOS · @X_MOTION.WRAP",
    slideTag: "05 / 05",
  },

  // Posts Estáticos
  {
    id: "p4",
    matchUrl: "/conteudos/post-04-detalhes/01-detalhes-sem-mudar-cor.png",
    group: "Posts",
    label: "Post 04 · Detalhes sem mudar cor",
    imageSrc: "/conteudos/_base/audi-rs-q8.webp",
    eyebrow: "Detalhes à medida",
    title: "Pequenos detalhes.\nOutra presença.",
    body: "Chrome Delete em frisos e grelhas, escurecimento de óticas, tejadilho e espelhos.",
    footer: "AUDI RS Q8 · ENVIA «DETALHES»",
  },
  {
    id: "p5",
    matchUrl: "/conteudos/post-05-avaliacao/01-avaliacao-sem-surpresas.png",
    group: "Posts",
    label: "Post 05 · Avaliação sem surpresas",
    imageSrc: "/conteudos/_base/ferrari-458.webp",
    eyebrow: "Sem palpites à sorte",
    title: "Da tua ideia à proposta certa.",
    body: "Avaliamos pintura, geometria e amostra física no nosso espaço antes de fechar valor.",
    footer: "BARCELOS · @X_MOTION.WRAP",
  },
  {
    id: "p6",
    matchUrl: "/conteudos/post-06-natal/01-boas-festas.png",
    group: "Posts",
    label: "Post 06 · Boas festas",
    imageSrc: "/conteudos/_base/maybach.webp",
    eyebrow: "Boas festas",
    title: "Bom Natal.\nPara ti e para os teus.",
    body: "Obrigado pela confiança ao longo de mais um ano no nosso espaço em Barcelos.",
    footer: "MERCEDES-MAYBACH · BARCELOS",
  },
  {
    id: "p7",
    matchUrl: "/conteudos/post-07-ano-novo/01-passagem-de-ano.png",
    group: "Posts",
    label: "Post 07 · Passagem de ano",
    imageSrc: "/conteudos/_base/w140-black.webp",
    eyebrow: "Retrospetiva 2026",
    title: "Um ano de projetos.\nArrancamos em 2027.",
    body: "Obrigado por confiares o teu carro ao nosso espaço em Barcelos. Voltamos em janeiro.",
    footer: "FEITO EM BARCELOS · @X_MOTION.WRAP",
  },
];

const STORY_RECIPES: StoryRecipeSpec[] = [
  // Stories Dezembro (Opção A Escuro)
  {
    id: "s01-dark",
    matchUrl: "/conteudos/stories-dezembro/01-ppf-vs-wrap.png",
    group: "Stories Escuros",
    label: "Story 01 · PPF vs Wrap (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/amg-gt63.webp",
    eyebrow: "PPF ou Car Wrap",
    title: "Proteger a pintura ou mudar a cor?",
    body: "PPF preserva a base sem risco de gravilha. O Car Wrap renova a cor com acabamento reversível.",
    footer: "AMG GT 63 S · BMW M3 · SONDAGEM",
  },
  {
    id: "s02-dark",
    matchUrl: "/conteudos/stories-dezembro/02-rebordos-parachoques.png",
    group: "Stories Escuros",
    label: "Story 02 · Rebordos (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/chrome-delete-macro.webp",
    eyebrow: "A regra dos 3 centímetros",
    title: "É de perto que se vê se foi fechado sem pressas.",
    body: "Fita de proteção antes de qualquer recorte e dobras internas fechadas para dentro da peça.",
    footer: "ACABAMENTO AO DETALHE · LINK NA BIO",
  },
  {
    id: "s03a-dark",
    matchUrl: "/conteudos/stories-dezembro/03a-ppf-frontal.png",
    group: "Stories Escuros",
    label: "Story 03A · PPF Frontal (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/bmw-i8.webp",
    eyebrow: "PPF Frontal",
    title: "Quando compensa proteger só a frente?",
    body: "Para quem faz muita autoestrada: para-choques, capô, óticas e espelhos absorvem quase toda a gravilha.",
    footer: "BMW I8 · COBERTURA FRONTAL",
  },
  {
    id: "s03b-dark",
    matchUrl: "/conteudos/stories-dezembro/03b-ppf-integral.png",
    group: "Stories Escuros",
    label: "Story 03B · PPF Integral (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/bmw-i8.webp",
    eyebrow: "PPF Integral",
    title: "Ou cobertura completa painel a painel.",
    body: "Portas, ilhargas e tejadilho ficam também protegidos contra toques de estacionamento e lavagens.",
    footer: "BMW I8 · BARCELOS",
  },
  {
    id: "s04-dark",
    matchUrl: "/conteudos/stories-dezembro/04-chrome-delete.png",
    group: "Stories Escuros",
    label: "Story 04 · Chrome Delete (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/chrome-delete-macro.webp",
    eyebrow: "Detalhes exteriores",
    title: "Mudar frisos e grelha muda a frente toda.",
    body: "Preto brilho ou acetinado — sem pintar cromados de fábrica.",
    footer: "CHROME DELETE · VOTA NA SONDAGEM",
  },
  {
    id: "s05-dark",
    matchUrl: "/conteudos/stories-dezembro/05-recorte-oticas.png",
    group: "Stories Escuros",
    label: "Story 05 · Óticas PPF (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/optica-mercedes.webp",
    eyebrow: "Óticas & recorte",
    title: "Onde ninguém olha é onde passamos mais tempo.",
    body: "Película alinhada junto à ótica e dobra interna do guarda-lamas sem marcas nem tensão.",
    footer: "PROTEÇÃO DE ÓTICAS EM PPF",
  },
  {
    id: "s06-dark",
    matchUrl: "/conteudos/stories-dezembro/06-wrap-vs-color-ppf.png",
    group: "Stories Escuros",
    label: "Story 06 · Wrap vs Color PPF (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/gt3-frente.webp",
    eyebrow: "Cor & proteção",
    title: "Car Wrap ou Color PPF na escolha do acabamento?",
    body: "Deixa a tua dúvida na caixa de perguntas — respondemos com exemplos reais.",
    footer: "PORSCHE · VINIL OU COLOR PPF",
  },
  {
    id: "s07-dark",
    matchUrl: "/conteudos/stories-dezembro/07-equipa-antes-natal.png",
    group: "Stories Escuros",
    label: "Story 07 · Bastidores Natal (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/ferrari-458.webp",
    eyebrow: "Bastidores · Barcelos",
    title: "Últimos acertos antes da pausa de Natal.",
    body: "Entregas fechadas antes do fim de semana. Agenda de janeiro aberta por mensagem.",
    footer: "EQUIPA X-MOTION · BARCELOS",
  },
  {
    id: "s08-dark",
    matchUrl: "/conteudos/stories-dezembro/08-cantos-capo.png",
    group: "Stories Escuros",
    label: "Story 08 · Cantos Carbono (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/m2-carbono.webp",
    eyebrow: "Remate & junções",
    title: "Sem bolhas, sem tensão e pontas bem fechadas.",
    body: "Alinhamento da fibra, recorte limpo junto às calhas e acabamento contínuo sem emendas.",
    footer: "BMW M2 · PPF CARBONO",
  },
  {
    id: "s09-dark",
    matchUrl: "/conteudos/stories-dezembro/09-agenda-janeiro.png",
    group: "Stories Escuros",
    label: "Story 09 · Agenda Janeiro (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/porsche-macan.webp",
    eyebrow: "Agenda 2027",
    title: "Agenda de janeiro aberta. Qual é o teu projeto?",
    body: "Avaliação presencial no nosso espaço em Barcelos com amostras físicas à luz real.",
    footer: "PORSCHE MACAN TURBO · BARCELOS",
  },
  {
    id: "s10-dark",
    matchUrl: "/conteudos/stories-dezembro/10-ultimos-momentos-2026.png",
    group: "Stories Escuros",
    label: "Story 10 · Fecho 2026 (Escuro)",
    theme: "dark",
    imageSrc: "/conteudos/_base/w140-black.webp",
    eyebrow: "Fecho de 2026",
    title: "Obrigado pela confiança este ano.",
    body: "Abre o link abaixo para pedires avaliação para o arranque de janeiro.",
    footer: "MERCEDES 600 SEL · VEMO-NOS EM JANEIRO",
  },

  // Stories Dezembro (Opção B Clara)
  {
    id: "s01-light",
    matchUrl: "/conteudos/stories-dezembro/01-ppf-vs-wrap-alt.png",
    group: "Stories Claros",
    label: "Story 01 · PPF vs Wrap (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/m3-por-sol.webp",
    eyebrow: "PPF ou Car Wrap",
    title: "Proteger a origem ou estrear nova cor?",
    body: "Dois projetos reais feitos no nosso espaço em Barcelos. Qual escolhias para o teu carro?",
    footer: "AMG GT 63 S · BMW M3",
  },
  {
    id: "s02-light",
    matchUrl: "/conteudos/stories-dezembro/02-rebordos-parachoques-alt.png",
    group: "Stories Claros",
    label: "Story 02 · Pormenor Real (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/chrome-delete-macro.webp",
    eyebrow: "Pormenor real",
    title: "A qualidade vê-se nos cantos fechados.",
    body: "Assentamento manual em dobras de porta e juntas antes de entregar o carro.",
    footer: "ACABAMENTO AO DETALHE · LINK NA BIO",
  },
  {
    id: "s03a-light",
    matchUrl: "/conteudos/stories-dezembro/03a-ppf-frontal-alt.png",
    group: "Stories Claros",
    label: "Story 03A · PPF Frontal (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/bmw-i8.webp",
    eyebrow: "PPF Frontal",
    title: "Proteção invisível onde a gravilha bate.",
    body: "Frente completa protegida contra insetos e pedras de autoestrada sem alterar o brilho.",
    footer: "BMW I8 · COBERTURA FRONTAL",
  },
  {
    id: "s03b-light",
    matchUrl: "/conteudos/stories-dezembro/03b-ppf-integral-alt.png",
    group: "Stories Claros",
    label: "Story 03B · PPF Integral (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/bmw-i8.webp",
    eyebrow: "PPF Integral",
    title: "Carroçaria inteira protegida sem cortes à vista.",
    body: "Todos os painéis cobertos contra riscos leves, lavagens e toques do dia a dia.",
    footer: "BMW I8 · BARCELOS",
  },
  {
    id: "s04-light",
    matchUrl: "/conteudos/stories-dezembro/04-chrome-delete-alt.png",
    group: "Stories Claros",
    label: "Story 04 · Chrome Delete (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/audi-rs-q8.webp",
    eyebrow: "Chrome Delete",
    title: "Frisos escuros. Linhas muito mais limpas.",
    body: "Acabamento acetinado nos frisos das janelas com contornos sem folgas.",
    footer: "CHROME DELETE · VOTA NA SONDAGEM",
  },
  {
    id: "s05-light",
    matchUrl: "/conteudos/stories-dezembro/05-recorte-oticas-alt.png",
    group: "Stories Claros",
    label: "Story 05 · Óticas (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/optica-mercedes.webp",
    eyebrow: "Óticas & contornos",
    title: "Transparência total. Recorte quase invisível.",
    body: "Ótica dianteira protegida com PPF para evitar marcas de gravilha e amarelecimento.",
    footer: "PROTEÇÃO DE ÓTICAS EM PPF",
  },
  {
    id: "s06-light",
    matchUrl: "/conteudos/stories-dezembro/06-wrap-vs-color-ppf-alt.png",
    group: "Stories Claros",
    label: "Story 06 · Acabamento (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/corvette-z06.webp",
    eyebrow: "Car Wrap vs. Color PPF",
    title: "Que acabamento combina mais com o teu carro?",
    body: "Envia o modelo por mensagem ou responde na caixa de perguntas.",
    footer: "VINIL OU COLOR PPF",
  },
  {
    id: "s07-light",
    matchUrl: "/conteudos/stories-dezembro/07-equipa-antes-natal-alt.png",
    group: "Stories Claros",
    label: "Story 07 · Bastidores (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/ferrari-458.webp",
    eyebrow: "Bastidores · Barcelos",
    title: "Ritmo certo até fechar as entregas de dezembro.",
    body: "Se queres garantir lugar em janeiro no nosso espaço, deixa-nos mensagem.",
    footer: "AGENDA JANEIRO ABERTA",
  },
  {
    id: "s08-light",
    matchUrl: "/conteudos/stories-dezembro/08-cantos-capo-alt.png",
    group: "Stories Claros",
    label: "Story 08 · Pormenor Carbono (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/m2-carbono.webp",
    eyebrow: "Pormenor · Carbono",
    title: "Contornos limpos mesmo ao pé da antena.",
    body: "Película em padrão carbono assentada sem rugas e recortada à medida da peça.",
    footer: "BMW M2 · PPF CARBONO",
  },
  {
    id: "s09-light",
    matchUrl: "/conteudos/stories-dezembro/09-agenda-janeiro-alt.png",
    group: "Stories Claros",
    label: "Story 09 · Agenda Janeiro (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/porsche-macan.webp",
    eyebrow: "Agenda de janeiro",
    title: "Qual é o primeiro carro que trazes em 2027?",
    body: "Marca avaliação no link da bio ou por mensagem privada.",
    footer: "PORSCHE MACAN TURBO · BARCELOS",
  },
  {
    id: "s10-light",
    matchUrl: "/conteudos/stories-dezembro/10-ultimos-momentos-2026-alt.png",
    group: "Stories Claros",
    label: "Story 10 · Fecho 2026 (Claro)",
    theme: "light",
    imageSrc: "/conteudos/_base/w140-black.webp",
    eyebrow: "Fecho de 2026",
    title: "Obrigado pela confiança em Barcelos este ano.",
    body: "Abre o link abaixo para pedires avaliação para o arranque de janeiro.",
    footer: "MERCEDES 600 SEL · VEMO-NOS EM JANEIRO",
  },
];

// Two newly created transition Stories (editable layer by layer)
const TRANSITION_RECIPES: ExistingContentRecipeMeta[] = [
  {
    id: "transicao-01-mosaico",
    matchUrl: "/conteudos/stories-dezembro/transicao-01-x-mosaico.png",
    group: "Transição",
    label: "Transição · Slide 1 (Mosaico X 5 anos)",
    build: () => {
      const dims = STUDIO_CANVAS_PRESETS.story;
      return {
        id: uidStudio("doc"),
        name: "Transição 01 · Mosaico 5 Anos",
        preset: "story",
        width: dims.width,
        height: dims.height,
        sourceRecipeId: "transicao-01-mosaico",
        background: {
          color: "#0d0f0e",
          topGradient: { enabled: true, color: "#0d0f0e", opacity: 0.94, coverage: 0.24 },
          bottomGradient: { enabled: false, color: "#0d0f0e", opacity: 0.85, coverage: 0.18 },
        },
        layers: [
          createPhotoLayer("/conteudos/_base/mosaico-x-5anos.webp", dims.width, dims.height, "Mosaico X 99 trabalhos"),
          createLogoLayer("v2", { x: 48, y: 184, width: 235, height: 121 }),
          createTextLayer("2021 — 2026 · BARCELOS", {
            name: "Anos e cidade",
            x: 680,
            y: 234,
            width: 352,
            height: 28,
            fontSize: 15,
            fontWeight: 600,
            color: "#c5aa79",
            align: "right",
            letterSpacing: 3,
            uppercase: true,
            shadow: false,
          }),
          createTextLayer("Algo está a mudar na X-Motion em Barcelos.", {
            name: "Título principal",
            x: 48,
            y: 325,
            width: 984,
            height: 92,
            fontSize: 38,
            fontWeight: 700,
            color: "#f2f1ec",
            letterSpacing: -1,
            lineHeight: 1.15,
            shadow: false,
          }),
          createTextLayer("Quase 5 anos depois, há um novo capítulo prestes a começar.", {
            name: "Subtítulo",
            x: 48,
            y: 414,
            width: 984,
            height: 44,
            fontSize: 23,
            fontWeight: 400,
            color: "#c5aa79",
            letterSpacing: -0.2,
            lineHeight: 1.3,
            shadow: false,
          }),
        ],
      };
    },
  },
  {
    id: "transicao-02-espatula",
    matchUrl: "/conteudos/stories-dezembro/transicao-02-espatula.png",
    group: "Transição",
    label: "Transição · Slide 2 (Espátula Segunda 19h)",
    build: () => {
      const dims = STUDIO_CANVAS_PRESETS.story;
      return {
        id: uidStudio("doc"),
        name: "Transição 02 · Segunda às 19h",
        preset: "story",
        width: dims.width,
        height: dims.height,
        sourceRecipeId: "transicao-02-espatula",
        background: {
          color: "#0d0f0e",
          topGradient: { enabled: true, color: "#0d0f0e", opacity: 0.98, coverage: 0.36 },
          bottomGradient: { enabled: true, color: "#0d0f0e", opacity: 0.99, coverage: 0.44 },
        },
        layers: [
          createPhotoLayer("/conteudos/_base/espatula-capo.webp", dims.width, dims.height, "Espátula no capô (6s)"),
          createLogoLayer("v2", { x: 60, y: 195, width: 260, height: 134 }),
          createTextLayer("NOVO CAPÍTULO", {
            name: "Etiqueta",
            x: 64,
            y: 1410,
            width: 600,
            height: 30,
            fontSize: 18,
            fontWeight: 600,
            color: "#c5aa79",
            letterSpacing: 4,
            uppercase: true,
            shadow: false,
          }),
          createTextLayer("Segunda, às 19h.", {
            name: "Hora de estreia",
            x: 64,
            y: 1456,
            width: 952,
            height: 112,
            fontSize: 92,
            fontWeight: 800,
            color: "#f2f1ec",
            letterSpacing: -3.2,
            lineHeight: 0.98,
          }),
          createTextLayer("Fica atento.", {
            name: "Subtexto",
            x: 64,
            y: 1580,
            width: 520,
            height: 46,
            fontSize: 32,
            fontWeight: 400,
            color: "#d4d0c5",
            letterSpacing: -0.2,
            shadow: false,
          }),
          {
            id: uidStudio("rule"),
            type: "shape",
            shapeKind: "line",
            name: "Filete dourado",
            x: 64,
            y: 1644,
            width: 48,
            height: 2,
            rotation: 0,
            opacity: 0.5,
            visible: true,
            locked: false,
            fill: "#c5aa79",
            stroke: "",
            strokeWidth: 0,
            borderRadius: 0,
          },
        ],
      };
    },
  },
  {
    id: "transicao-post-01-mosaico",
    matchUrl: "/conteudos/post-08-novo-capitulo/01-algo-esta-a-mudar.png",
    group: "Transição",
    label: "Publicação 4:5 · Slide 1 (Mosaico X 5 anos)",
    build: () => {
      const dims = STUDIO_CANVAS_PRESETS.feed;
      return {
        id: uidStudio("doc"),
        name: "Publicação 01 · Mosaico 5 Anos",
        preset: "feed",
        width: dims.width,
        height: dims.height,
        sourceRecipeId: "transicao-post-01-mosaico",
        background: {
          color: "#0d0f0e",
          topGradient: { enabled: true, color: "#0d0f0e", opacity: 0.94, coverage: 0.24 },
          bottomGradient: { enabled: false, color: "#0d0f0e", opacity: 0.85, coverage: 0.18 },
        },
        layers: [
          createPhotoLayer("/conteudos/_base/mosaico-x-5anos-feed.png", dims.width, dims.height, "Mosaico X 4:5 (81 trabalhos)"),
          createLogoLayer("v2", { x: 48, y: 46, width: 215, height: 111 }),
          createTextLayer("2021 — 2026 · BARCELOS", {
            name: "Anos e cidade",
            x: 680,
            y: 92,
            width: 352,
            height: 28,
            fontSize: 15,
            fontWeight: 600,
            color: "#c5aa79",
            align: "right",
            letterSpacing: 3,
            uppercase: true,
            shadow: false,
          }),
          createTextLayer("Algo está a mudar na X-Motion em Barcelos.", {
            name: "Título principal",
            x: 48,
            y: 175,
            width: 984,
            height: 52,
            fontSize: 37,
            fontWeight: 700,
            color: "#f2f1ec",
            letterSpacing: -0.9,
            lineHeight: 1.15,
            shadow: false,
          }),
          createTextLayer("Quase 5 anos depois, há um novo capítulo prestes a começar.", {
            name: "Subtítulo",
            x: 48,
            y: 230,
            width: 984,
            height: 36,
            fontSize: 22,
            fontWeight: 400,
            color: "#c5aa79",
            letterSpacing: -0.2,
            lineHeight: 1.3,
            shadow: false,
          }),
        ],
      };
    },
  },
  {
    id: "transicao-post-02-espatula",
    matchUrl: "/conteudos/post-08-novo-capitulo/02-quarta-19h.png",
    group: "Transição",
    label: "Publicação 4:5 · Slide 2 (Segunda 19h)",
    build: () => {
      const dims = STUDIO_CANVAS_PRESETS.feed;
      return {
        id: uidStudio("doc"),
        name: "Publicação 02 · Segunda às 19h",
        preset: "feed",
        width: dims.width,
        height: dims.height,
        sourceRecipeId: "transicao-post-02-espatula",
        background: {
          color: "#0d0f0e",
          topGradient: { enabled: true, color: "#0d0f0e", opacity: 0.94, coverage: 0.34 },
          bottomGradient: { enabled: true, color: "#0d0f0e", opacity: 0.99, coverage: 0.48 },
        },
        layers: [
          createPhotoLayer("/conteudos/_base/espatula-capo.webp", dims.width, dims.height, "Espátula no capô"),
          createLogoLayer("v2", { x: 60, y: 54, width: 230, height: 119 }),
          createTextLayer("NOVO CAPÍTULO", {
            name: "Etiqueta",
            x: 60,
            y: 1030,
            width: 600,
            height: 28,
            fontSize: 18,
            fontWeight: 600,
            color: "#c5aa79",
            letterSpacing: 4,
            uppercase: true,
            shadow: false,
          }),
          createTextLayer("Segunda, às 19h.", {
            name: "Hora de estreia",
            x: 60,
            y: 1068,
            width: 960,
            height: 104,
            fontSize: 86,
            fontWeight: 800,
            color: "#f2f1ec",
            letterSpacing: -3,
            lineHeight: 0.98,
          }),
          createTextLayer("Fica atento.", {
            name: "Subtexto",
            x: 60,
            y: 1180,
            width: 520,
            height: 44,
            fontSize: 31,
            fontWeight: 400,
            color: "#d4d0c5",
            letterSpacing: -0.2,
            shadow: false,
          }),
          {
            id: uidStudio("rule"),
            type: "shape",
            shapeKind: "line",
            name: "Filete dourado",
            x: 60,
            y: 1240,
            width: 48,
            height: 2,
            rotation: 0,
            opacity: 0.5,
            visible: true,
            locked: false,
            fill: "#c5aa79",
            stroke: "",
            strokeWidth: 0,
            borderRadius: 0,
          },
        ],
      };
    },
  },
];

export const ALL_EXISTING_CONTENT_RECIPES: ExistingContentRecipeMeta[] = [
  ...TRANSITION_RECIPES,
  ...FEED_RECIPES.map((spec) => ({
    id: spec.id,
    matchUrl: spec.matchUrl,
    group: spec.group,
    label: spec.label,
    build: () => makeFeedDoc(spec),
  })),
  ...STORY_RECIPES.map((spec) => ({
    id: spec.id,
    matchUrl: spec.matchUrl,
    group: spec.group,
    label: spec.label,
    build: () => makeStoryDoc(spec),
  })),
];

export function resolveExistingContentStudioDoc(mediaUrl: string): StudioDocument | null {
  const cleanUrl = mediaUrl.split("?")[0].trim();
  const match = ALL_EXISTING_CONTENT_RECIPES.find((r) => r.matchUrl === cleanUrl);
  return match ? match.build() : null;
}

export interface MatchedRecipeSlide {
  post: SocialPostRecord;
  slideIndex: number;
  mediaItem: SocialMediaItem;
}

export function findSavedSlideForRecipe(
  posts: SocialPostRecord[],
  recipe: Pick<ExistingContentRecipeMeta, "id" | "matchUrl">
): MatchedRecipeSlide | null {
  for (const post of posts) {
    const idx = post.mediaItems.findIndex(
      (m) => m.studioDoc?.sourceRecipeId === recipe.id
    );
    if (idx >= 0) {
      return { post, slideIndex: idx, mediaItem: post.mediaItems[idx] };
    }
  }
  const cleanMatchUrl = recipe.matchUrl.split("?")[0].trim();
  for (const post of posts) {
    const idx = post.mediaItems.findIndex(
      (m) => m.dataUrl.split("?")[0].trim() === cleanMatchUrl
    );
    if (idx >= 0) {
      return { post, slideIndex: idx, mediaItem: post.mediaItems[idx] };
    }
  }
  return null;
}
