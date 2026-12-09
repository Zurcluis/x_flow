export type ReelItem = {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  videoSrc: string;
  posterSrc: string;
  instagramUrl: string;
  viewsLabel: string;
  likesLabel: string;
};

export const featuredReels: ReelItem[] = [
  {
    id: "bmw-m4-car-wrap",
    title: "BMW M4",
    subtitle: "Mudança de cor integral",
    tag: "CAR WRAP",
    videoSrc: "/videos/reels/bmw-m4-car-wrap.mp4",
    posterSrc: "/videos/reels/bmw-m4-car-wrap.webp",
    instagramUrl: "https://www.instagram.com/reel/DJCngVgsdAI/",
    viewsLabel: "15,7 mil",
    likesLabel: "306",
  },
  {
    id: "personalizacao-interior",
    title: "Personalização Interior",
    subtitle: "Acabamento à medida",
    tag: "PERSONALIZAÇÃO",
    videoSrc: "/videos/reels/personalizacao-interior.mp4",
    posterSrc: "/videos/reels/personalizacao-interior.webp",
    instagramUrl: "https://www.instagram.com/reel/C7j1t32IdeA/",
    viewsLabel: "14,3 mil",
    likesLabel: "291",
  },
  {
    id: "porsche-911-gt3-color-ppf",
    title: "Porsche 911 GT3",
    subtitle: "De branco para azul em Color PPF",
    tag: "COLOR PPF",
    videoSrc: "/videos/reels/porsche-911-gt3-color-ppf.mp4",
    posterSrc: "/videos/reels/porsche-911-gt3-color-ppf.webp",
    instagramUrl: "https://www.instagram.com/reel/DXodbJFDF2p/",
    viewsLabel: "9,3 mil",
    likesLabel: "139",
  },
  {
    id: "bmw-x5m-satin-black",
    title: "BMW X5 M Competition",
    subtitle: "Wrap integral Satin Black",
    tag: "CAR WRAP",
    videoSrc: "/videos/reels/bmw-x5m-satin-black.mp4",
    posterSrc: "/videos/reels/bmw-x5m-satin-black.webp",
    instagramUrl: "https://www.instagram.com/reel/DTQnRtPjC8V/",
    viewsLabel: "2,7 mil",
    likesLabel: "33",
  },
  {
    id: "chevrolet-corvette-azul",
    title: "Chevrolet Corvette",
    subtitle: "Do original ao azul vibrante",
    tag: "CAR WRAP",
    videoSrc: "/videos/reels/chevrolet-corvette-azul.mp4",
    posterSrc: "/videos/reels/chevrolet-corvette-azul.webp",
    instagramUrl: "https://www.instagram.com/reel/DcwQXA7R_rO/",
    viewsLabel: "2,1 mil",
    likesLabel: "51",
  },
];
