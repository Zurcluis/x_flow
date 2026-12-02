export interface PrintedVinylFilm {
  id: string;
  label: string;
  brand: string;
  pricePerSqm: number;
}

export const COMUNICACAO_VISUAL_SERVICE_LABEL = "Comunicação Visual — Vinil Impresso";

export const COMUNICACAO_VISUAL_FILMS: PrintedVinylFilm[] = [
  { id: "orajet-3551", label: "Orajet 3551", brand: "Orajet", pricePerSqm: 30 },
  { id: "orajet-3951", label: "Orajet 3951", brand: "Orajet", pricePerSqm: 45 },
];
