import projectsSeed from "./projects-seed.json";
import type { WebsiteCmsDocument, WebsiteProjectConfig } from "./types";

export const DEFAULT_WEBSITE_CMS_DOCUMENT: WebsiteCmsDocument = {
  general: {
    siteName: "X-Motion",
    seoTitle: "X-Motion | PPF, Car Wrap e Color PPF em Barcelos e Braga",
    seoDescription:
      "Oficina especializada em PPF (película de proteção de pintura), Car Wrap, Color PPF e Chrome Delete em Barcelos, Braga e Norte de Portugal. Peça avaliação para o seu carro.",
  },
  hero: {
    enabled: true,
    eyebrow: "BARCELOS, PORTUGAL · PPF & CAR WRAP",
    headlineLine1: "O seu carro.",
    headlineLine2: "Uma nova",
    headlineEmphasis: "expressão.",
    subtitle:
      "Aplicação especializada de PPF, Car Wrap, Color PPF e Chrome Delete em Barcelos, para clientes de Braga, Porto e todo o Norte.",
    primaryCtaLabel: "Pedir orçamento",
    secondaryCtaLabel: "Explorar trabalhos",
    sideNote: "TRABALHOS REAIS. IDENTIDADE X-MOTION.",
    brandLineText: "PROTEÇÃO DE PINTURA · CAR WRAP · COLOR PPF · DETALHES AUTOMÓVEL",
    brandLineInstagramLabel: "Acompanhe no Instagram @x_motion.wrap",
    slides: [
      {
        id: "hero-lambo",
        src: "/images/hero/lambo.webp",
        width: 2200,
        height: 1467,
        title: "Lamborghini Huracán",
        finish: "Preto profundo",
        alt: "Lamborghini Huracán em preto profundo, no espaço X-Motion",
        position: "50% 50%",
        visible: true,
      },
      {
        id: "hero-ferrari",
        src: "/images/hero/ferrari.webp",
        width: 2200,
        height: 1467,
        title: "Ferrari 458 Speciale",
        finish: "Proteção PPF",
        alt: "Ferrari 458 Speciale com proteção PPF, no espaço X-Motion",
        position: "50% 50%",
        visible: true,
      },
      {
        id: "hero-m3",
        src: "/images/hero/m3.webp",
        width: 2200,
        height: 1467,
        title: "BMW M3",
        finish: "Azul-violeta",
        alt: "BMW M3 em tom azul-violeta, trabalho X-Motion",
        position: "55% 50%",
        visible: true,
      },
      {
        id: "hero-m4",
        src: "/images/hero/m4.webp",
        width: 2200,
        height: 1467,
        title: "BMW M4",
        finish: "Areia clara",
        alt: "BMW M4 em tom areia clara, no espaço X-Motion",
        position: "50% 50%",
        visible: true,
      },
    ],
  },
  services: {
    enabled: true,
    eyebrow: "01 / O QUE PRETENDE FAZER?",
    titleLine1: "Preservar a pintura.",
    titleLine2: "Mudar a presença.",
    descriptionLine1: "Começamos pelo que procura.",
    descriptionLine2: "Encontramos a solução para o seu carro.",
    ctaLabel: "Ver serviço",
    viewAllLabel: "Ver todos os serviços",
    items: [
      {
        id: "ppf",
        number: "01",
        name: "PPF",
        short: "Película de proteção para a pintura.",
        description:
          "Película de proteção transparente e autorreparável (Paint Protection Film) contra gravilha, insetos, pequenos riscos e desgaste diário. Disponível em Pack Frontal ou Cobertura Integral, em acabamento brilho ou mate, após avaliação da viatura.",
        bullets: [
          "Pack frontal (para-choques, capô, guarda-lamas, óticas e espelhos) ou cobertura integral",
          "Acabamento transparente brilho ou mate/acetinado, 100% reversível",
          "Proteção de consolas e superfícies interiores sensíveis",
        ],
        image: {
          src: "/images/services/ppf-process.webp",
          width: 1800,
          height: 1200,
          alt: "Aplicação de película PPF numa Ferrari 458 Speciale no espaço X-Motion em Barcelos",
        },
        proposalService: "PPF",
        relatedCategories: ["PPF"],
        seoDescription:
          "Aplicação de PPF (Paint Protection Film) em Barcelos e Braga: proteção de pintura em Pack Frontal ou Cobertura Integral, brilho ou mate. Peça avaliação na X-Motion.",
        visible: true,
      },
      {
        id: "car-wrap",
        number: "02",
        name: "Car Wrap",
        short: "Mudança de cor em vinil automóvel.",
        description:
          "Mudança integral ou parcial de cor e textura em vinil automóvel — brilho, mate, acetinado ou carbono — com preparação da pintura, desmontagem controlada quando necessário e acabamento limpo nos contornos. Solução reversível para renovar o visual preservando a pintura de origem.",
        bullets: [
          "Mudança integral de cor ou personalização parcial (tejadilho, espelhos, faixas)",
          "Preparação técnica da superfície antes da aplicação",
          "Acabamento de contornos e encaixes com amostra física no nosso espaço",
        ],
        image: {
          src: "/images/hero/lambo.webp",
          width: 2200,
          height: 1467,
          alt: "Lamborghini Huracán LP610 com Car Wrap preto acetinado no espaço X-Motion em Barcelos",
        },
        proposalService: "Car Wrap",
        relatedCategories: ["Car Wrap"],
        seoDescription:
          "Car Wrap em Barcelos e Norte de Portugal: mudança de cor automóvel em vinil brilho, mate ou acetinado, com preparação e acabamento nos contornos. Peça orçamento na X-Motion.",
        visible: true,
      },
      {
        id: "color-ppf",
        number: "03",
        name: "Color PPF",
        short: "Cor e proteção numa só película.",
        description:
          "Película de proteção pigmentada que combina mudança estética de cor com maior resistência mecânica a gravilha e pequenos impactos do que o vinil tradicional. Indicada para quem procura uma presença exclusiva sem separar cor e proteção.",
        bullets: [
          "Cor exclusiva e proteção física na mesma aplicação",
          "Opções de acabamento brilho ou acetinado confirmadas em amostra",
          "Avaliação prévia da viatura e das zonas a cobrir em Barcelos",
        ],
        image: {
          src: "/images/projects/corvette-z06/cover.webp",
          width: 1600,
          height: 1680,
          alt: "Chevrolet Corvette Z06 com Color PPF azul vibrante no espaço X-Motion em Barcelos",
        },
        proposalService: "Color PPF",
        relatedCategories: ["Color PPF"],
        seoDescription:
          "Color PPF em Barcelos e Braga: película pigmentada que junta mudança de cor e proteção de pintura para o seu automóvel. Fale com a X-Motion.",
        visible: true,
      },
      {
        id: "detalhes",
        number: "04",
        name: "Detalhes",
        short: "Chrome Delete, óticas e aplicações.",
        description:
          "Personalização e proteção de pormenor: Chrome Delete (eliminação de cromados em preto brilho ou mate), proteção e escurecimento de óticas, tejadilhos, espelhos, pintura de pinças, interiores e projetos em duas rodas.",
        bullets: [
          "Chrome Delete em frisos, grelhas, barras de tejadilho e emblemas",
          "Proteção e escurecimento de óticas, espelhos e aplicações parciais",
          "Proteção PPF e wrap em motas e acabamentos interiores",
          "Âmbito e orçamento definidos após avaliação da viatura",
        ],
        image: {
          src: "/images/projects/ppf-opticas-mercedes/cover.webp",
          width: 1600,
          height: 1680,
          alt: "Aplicação de película PPF em óticas dianteiras no espaço X-Motion em Barcelos",
        },
        proposalService: "Detalhes e óticas",
        relatedCategories: ["Personalização", "Mota"],
        seoDescription:
          "Chrome Delete, escurecimento de óticas, wrap de motas e detalhes automóveis em Barcelos e Braga. Soluções à medida na X-Motion.",
        visible: true,
      },
    ],
  },
  projectsSection: {
    enabled: true,
    eyebrow: "02 / SELEÇÃO X-MOTION",
    titleLine1: "O trabalho",
    titleEmphasis: "fala por si.",
    descriptionLine1: "Cada projeto tem a sua expressão.",
    descriptionLine2: "Estas são algumas das nossas.",
    viewAllLabel: "Ver todos os projetos",
    portfolioFooterNote: "Fotografias de trabalhos realizados no nosso espaço em Barcelos.",
  },
  projects: projectsSeed as WebsiteProjectConfig[],
  atelier: {
    enabled: true,
    eyebrow: "04 / SOBRE NÓS",
    titleLine1: "A diferença",
    titleLine2: "está no",
    titleEmphasis: "cuidado.",
    paragraph1:
      "Um bom resultado começa antes da aplicação: na escolha do material, na preparação limpa da pintura e na atenção que damos a cada contorno.",
    paragraph2:
      "No nosso espaço em Barcelos, cada projeto começa por avaliar a viatura consigo e definir a cobertura, o acabamento e o prazo adequados ao uso real do carro.",
    ctaLabel: "Sobre nós e o nosso espaço",
    mainImage: {
      src: "/images/space/boxes-instalacao.webp",
      width: 1080,
      height: 1202,
      alt: "Boxes de instalação com elevador e iluminação LED dedicada na X-Motion em Barcelos",
      label: "BOXES DE INSTALAÇÃO · BARCELOS",
    },
    aboutEyebrow: "SOBRE NÓS · BARCELOS",
    aboutDescription:
      "Proteção e personalização automóvel em Barcelos, com espaço dedicado, critério técnico na escolha dos materiais e transparência em cada etapa.",
    spaceEyebrow: "DENTRO DO ESPAÇO",
    spaceHeadingLine1: "Ambiente preparado.",
    spaceHeadingEmphasis: "Para cada detalhe.",
    spaceDescription:
      "Iluminação técnica, zona limpa de preparação e ferramentas próprias para trabalhar pintura, PPF e vinil com precisão.",
    pillarsEyebrow: "COMO TRABALHAMOS",
    pillarsHeadingLine1: "Critério técnico",
    pillarsHeadingEmphasis: "do início à entrega.",
    pillars: [
      {
        index: "01",
        title: "Preparação antes da película",
        description:
          "Lavagem técnica, descontaminação e inspeção cuidada da pintura sob iluminação dedicada antes de aplicar qualquer filme ou vinil.",
      },
      {
        index: "02",
        title: "Contornos e desmontagem controlada",
        description:
          "Quando tecnicamente indicado, desmontamos apenas o necessário para ocultar bordas e preservar borrachas, clips e encaixes de origem.",
      },
      {
        index: "03",
        title: "Recomendação transparente",
        description:
          "Explicamos claramente quando compensa PPF transparente de 200 microns, Color PPF ou Car Wrap em função do uso real e do seu objetivo.",
      },
      {
        index: "04",
        title: "Entrega e manutenção explicada",
        description:
          "Inspeção final em conjunto junto à viatura e orientações práticas de lavagem e cuidados para prolongar o acabamento.",
      },
    ],
    spacePhotos: [
      {
        src: "/images/space/espaco-barcelos.webp",
        width: 1600,
        height: 1680,
        alt: "Lamborghini Huracán no interior do espaço da X-Motion em Barcelos sob o néon da marca",
        label: "ESTÚDIO DE ENTREGA · BARCELOS",
      },
      {
        src: "/images/space/estudio-gts.webp",
        width: 1600,
        height: 1680,
        alt: "Mercedes-AMG GT S nas instalações da X-Motion em Barcelos com iluminação dedicada",
        label: "BOXES DE INSTALAÇÃO · ILUMINAÇÃO DEDICADA",
      },
      {
        src: "/images/space/aplicacao-detalhe.webp",
        width: 1600,
        height: 1680,
        alt: "Equipa da X-Motion na preparação técnica de Porsche 911 GT3 antes da proteção",
        label: "PREPARAÇÃO TÉCNICA · EQUIPA",
      },
    ],
  },
  process: {
    enabled: true,
    eyebrow: "05 / DO PRIMEIRO CONTACTO À ENTREGA",
    titleLine1: "Um projeto.",
    titleEmphasis: "Cada etapa conta.",
    descriptionLine1: "Saiba o que esperar",
    descriptionLine2: "ao entregar-nos o seu carro.",
    steps: [
      {
        index: "01",
        title: "Conversar",
        description:
          "O carro, o uso e a sua ideia. Percebemos o que procura e avaliamos as opções.",
      },
      {
        index: "02",
        title: "Definir",
        description:
          "Material, cobertura, preparação, valor e prazo. Um orçamento com as condições do projeto.",
      },
      {
        index: "03",
        title: "Aplicar",
        description:
          "Preparação e aplicação com atenção aos contornos, às zonas de acabamento e aos detalhes.",
      },
      {
        index: "04",
        title: "Entregar",
        description: "Inspeção final e explicação dos cuidados para manter o resultado.",
      },
    ],
  },
  faq: {
    enabled: true,
    eyebrow: "06 / ANTES DE DECIDIR",
    titleLine1: "Boas perguntas.",
    titleLine2: "Respostas claras.",
    descriptionLine1: "Se ainda tem dúvidas, fale connosco.",
    descriptionLine2: "Ajudamos a escolher com confiança.",
    homeLimit: 4,
    items: [
      {
        id: "faq-1",
        question: "Qual é a diferença entre PPF, Car Wrap e Color PPF?",
        answer:
          "O PPF (Paint Protection Film) é uma película transparente e autorreparável orientada para proteger a pintura original contra gravilha e pequenos riscos. O Car Wrap é uma película em vinil pensada para mudar a cor ou textura do carro. O Color PPF combina mudança estética de cor com proteção física mais espessa numa única aplicação.",
        visible: true,
      },
      {
        id: "faq-2",
        question: "O PPF ou o Car Wrap danificam a pintura original ao remover?",
        answer:
          "Não, desde que a pintura original esteja em bom estado e a remoção seja feita com técnica adequada. Tanto o PPF como o vinil de Car Wrap são soluções reversíveis que ajudam a preservar o verniz de origem durante o uso diário.",
        visible: true,
      },
      {
        id: "faq-3",
        question: "Quanto custa e quanto tempo demora um projeto na X-Motion?",
        answer:
          "O valor e o prazo dependem do modelo da viatura, material, zonas a cobrir (como Pack Frontal vs. Cobertura Integral) e preparação necessária. Trabalhos parciais ou Chrome Delete são concluídos em 1 a 2 dias; aplicações integrais são planeadas em vários dias úteis, com prazo e orçamento fechados antes da marcação.",
        visible: true,
      },
      {
        id: "faq-4",
        question: "Posso aplicar PPF apenas na frente do carro ou em partes interiores?",
        answer:
          "Sim. Pode optar por um Pack Frontal (para-choques, capô, guarda-lamas, espelhos e óticas), Cobertura Integral ou aplicação específica em consolas e molduras interiores sensíveis, além de Chrome Delete e escurecimento de óticas.",
        visible: true,
      },
      {
        id: "faq-5",
        question: "Como lavar e manter um carro com PPF ou Car Wrap?",
        answer:
          "Recomenda-se lavagem manual com champô neutro e panos de microfibra macios, evitando rolos automáticos abrasivos e jatos de alta pressão encostados diretamente às bordas da película. Na entrega explicamos todos os cuidados específicos do material escolhido.",
        visible: true,
      },
      {
        id: "faq-6",
        question: "Onde fica a X-Motion e atendem viaturas fora de Barcelos?",
        answer:
          "O nosso espaço fica em Barcelos (R. Odete Hermenegildo 1286, Pavilhão 4 D, 4750-841). Recebemos regularmente viaturas de Braga, Vila Nova de Famalicão, Guimarães, Viana do Castelo, Porto e de todo o Norte de Portugal mediante marcação.",
        visible: true,
      },
    ],
  },
  contact: {
    enabled: true,
    eyebrow: "O SEU PRÓXIMO PROJETO",
    titleLine1: "Começa",
    titleLine2: "com o",
    titleEmphasis: "seu carro.",
    descriptionLine1: "Diga-nos o que tem em mente.",
    descriptionLine2: "Nós ajudamos a dar-lhe forma.",
    primaryCtaLabel: "Pedir orçamento",
    whatsappCtaLabel: "Falar no WhatsApp",
    phone: "+351 937 360 653",
    email: "xmotionwrap@gmail.com",
    whatsappUrl:
      "https://wa.me/351937360653?text=Ol%C3%A1%20X-Motion%2C%20gostava%20de%20saber%20mais%20sobre%20os%20vossos%20servi%C3%A7os.",
    instagramUrl: "https://www.instagram.com/x_motion.wrap/",
    facebookUrl: "https://www.facebook.com/people/X_Motion/100095184768697/",
    mapsUrl: "https://maps.app.goo.gl/cZEHfTZ9kZrhxm5Q8",
    street: "R. Odete Hermenegildo 1286, Pavilhão 4 D",
    postalCode: "4750-841",
    locality: "Vila Frescainha (São Pedro)",
    city: "Barcelos",
    hours: [
      { days: "Segunda a sexta", time: "08:00 – 17:00" },
      { days: "Sábado", time: "09:00 – 13:00" },
    ],
    serviceAreas: [
      "Barcelos",
      "Braga",
      "Vila Nova de Famalicão",
      "Guimarães",
      "Viana do Castelo",
      "Porto",
    ],
  },
  footer: {
    tagline: "Proteção. Personalização. Precisão.",
    brandSub: "PPF & car wrap",
    copyrightLocation: "Barcelos",
  },
};
