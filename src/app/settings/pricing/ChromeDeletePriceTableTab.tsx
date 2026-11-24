import { formatCurrency } from "@/lib/formatting";
import {
  CHROME_DELETE_DURATION_HOURS,
  CHROME_DELETE_ITEMS,
  CHROME_DELETE_NOTES,
  CHROME_DELETE_PARTNER,
  CHROME_DELETE_PARTNER_COMMISSION_PERCENT,
  chromeDeletePriceTableRow,
  chromeDeleteTotals,
} from "@/domains/pricing/chrome-delete";

export function ChromeDeletePriceTableTab() {
  const rows = CHROME_DELETE_ITEMS.map((item) => chromeDeletePriceTableRow(item));
  const totals = chromeDeleteTotals();

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-white/[0.08] bg-[#101314] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-white/[0.06]">
          <div>
            <h2 className="text-sm font-bold text-[#f1ede5]">
              Tabela de preços — Chrome Delete
            </h2>
            <p className="text-xs text-[#a9adae]">
              Valores ao cliente, comissão de {CHROME_DELETE_PARTNER_COMMISSION_PERCENT}% de{" "}
              {CHROME_DELETE_PARTNER} e líquido para a X-Motion. Duração estimada:{" "}
              {CHROME_DELETE_DURATION_HOURS}h.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full border border-[#d3a548]/40 bg-[#1f1b14] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#f7d46d]">
            Parceiro: {CHROME_DELETE_PARTNER}
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-[#8a9092]">
                <th className="py-2 pr-3 font-semibold">Item</th>
                <th className="py-2 px-3 text-right font-semibold">Preço cliente</th>
                <th className="py-2 px-3 text-right font-semibold">Comissão {CHROME_DELETE_PARTNER_COMMISSION_PERCENT}%</th>
                <th className="py-2 pl-3 text-right font-semibold">Líquido X-Motion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {rows.map((row) => (
                <tr key={row.id} className="text-[#f1ede5]">
                  <td className="py-2.5 pr-3">{row.label}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatCurrency(row.priceEur)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#e0b389]">
                    −{formatCurrency(row.commissionEur)}
                  </td>
                  <td className="py-2.5 pl-3 text-right tabular-nums font-semibold text-[#68a46b]">
                    {formatCurrency(row.netEur)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-white/[0.1] text-[#f1ede5]">
                <td className="py-3 pr-3 font-bold">Total</td>
                <td className="py-3 px-3 text-right font-bold tabular-nums">
                  {formatCurrency(totals.totalEur)}
                </td>
                <td className="py-3 px-3 text-right font-bold tabular-nums text-[#e0b389]">
                  −{formatCurrency(totals.commissionEur)}
                </td>
                <td className="py-3 pl-3 text-right font-bold tabular-nums text-[#68a46b]">
                  {formatCurrency(totals.netEur)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="mt-3 text-xs text-[#a9adae]">{CHROME_DELETE_NOTES}</p>
      </div>
    </div>
  );
}
