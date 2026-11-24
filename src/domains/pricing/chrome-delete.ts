import { round2 } from "./engine";

export interface ChromeDeleteItem {
  id: string;
  label: string;
  priceEur: number;
}

export interface ChromeDeleteLineFinances {
  priceEur: number;
  commissionEur: number;
  netEur: number;
}

export interface ChromeDeleteTotals {
  totalEur: number;
  commissionEur: number;
  netEur: number;
}

export const CHROME_DELETE_PARTNER = "Jorge Películas";
export const CHROME_DELETE_PARTNER_COMMISSION_PERCENT = 20;
export const CHROME_DELETE_DURATION_HOURS = 4;
export const CHROME_DELETE_NOTES = "Símbolos e emblemas não incluídos.";

export const CHROME_DELETE_ITEMS: ChromeDeleteItem[] = [
  { id: "frisos-janelas", label: "Frisos das janelas", priceEur: 150 },
  { id: "embaladeiras", label: "Embaladeiras", priceEur: 70 },
  { id: "grelha-frisos-superiores", label: "Grelha + frisos superiores", priceEur: 70 },
  { id: "frisos-parachoques-dianteiro", label: "Frisos do para-choques dianteiro", priceEur: 45 },
  { id: "puxadores", label: "Puxadores", priceEur: 25 },
  { id: "frisos-parachoques-traseiro", label: "Frisos do para-choques traseiro", priceEur: 50 },
];

export function chromeDeleteLineFinances(
  priceEur: number,
  commissionPercent: number = CHROME_DELETE_PARTNER_COMMISSION_PERCENT
): ChromeDeleteLineFinances {
  const price = round2(priceEur);
  const commissionEur = round2((price * commissionPercent) / 100);
  return {
    priceEur: price,
    commissionEur,
    netEur: round2(price - commissionEur),
  };
}

export function chromeDeleteTotals(
  items: ChromeDeleteItem[] = CHROME_DELETE_ITEMS,
  commissionPercent: number = CHROME_DELETE_PARTNER_COMMISSION_PERCENT
): ChromeDeleteTotals {
  const totalEur = round2(items.reduce((acc, item) => acc + item.priceEur, 0));
  const commissionEur = round2((totalEur * commissionPercent) / 100);
  return {
    totalEur,
    commissionEur,
    netEur: round2(totalEur - commissionEur),
  };
}

export function chromeDeletePriceTableRow(
  item: ChromeDeleteItem,
  commissionPercent: number = CHROME_DELETE_PARTNER_COMMISSION_PERCENT
): ChromeDeleteItem & ChromeDeleteLineFinances {
  return { ...item, ...chromeDeleteLineFinances(item.priceEur, commissionPercent) };
}
