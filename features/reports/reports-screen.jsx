"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { endOfDay, startOfDay, subDays } from "date-fns";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { TableWrap, THead, Th, Td } from "@/components/ui/table";
import { StockBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { reportsService } from "@/services/reports.service";
import { canViewProfit, canViewReports } from "@/lib/permissions";
import { formatMoney } from "@/lib/currency";
import { formatDateTime } from "@/lib/format";
import { Banknote, BarChart3, Receipt, ShoppingBag } from "lucide-react";

const Charts = dynamic(() => import("@/features/dashboard/charts").then((m) => m.DashboardCharts), { ssr: false });

const TABS = ["daily", "monthly", "product", "cashier", "salesman", "returns", "discounts", "profit", "inventory", "lowStock"];

export function ReportsScreen() {
  const { t } = useI18n();
  const role = useAuthStore((s) => s.user?.role);
  const currency = useSettingsStore((s) => s.settings.currency);
  const salesTick = useDataStore((s) => s.sales);
  const [tab, setTab] = useState("daily");
  const allowed = canViewReports(role);
  const showProfit = canViewProfit(role);

  const from = startOfDay(subDays(new Date(), tab === "monthly" ? 180 : 13)).toISOString();
  const to = endOfDay(new Date()).toISOString();
  const dash = useMemo(() => {
    void salesTick;
    void tab;
    return reportsService.dashboard(from, to);
  }, [from, to, salesTick, tab]);
  const series = tab === "monthly" ? reportsService.monthlySeries() : reportsService.dailySeries(14);
  const productRows = reportsService.productWise(from, to);
  const inventory = reportsService.inventoryReport();
  const returnRows = reportsService.returns(from, to);
  const discountRows = reportsService.discounts(from, to);

  if (!allowed) {
    return <EmptyState icon={BarChart3} title={t("reports.noAccess")} />;
  }

  return (
    <div>
      <PageHeader title={t("reports.title")} subtitle={t("reports.subtitle")} />
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((key) => (
          <button
            key={key}
            className={`rounded-full border px-3 py-1 text-xs ${tab === key ? "border-brand bg-brand text-on-brand" : "border-border"}`}
            onClick={() => setTab(key)}
          >
            {t(`reports.${key}`)}
          </button>
        ))}
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("reports.revenue")} value={formatMoney(dash.revenue, currency)} icon={Banknote} />
        <StatCard label={t("reports.tickets")} value={dash.tickets} icon={Receipt} tone="info" />
        <StatCard label={t("reports.units")} value={dash.units} icon={ShoppingBag} tone="accent" />
        <StatCard
          label={t("reports.profit")}
          value={showProfit ? formatMoney(dash.profit, currency) : "••••"}
          icon={BarChart3}
          tone="success"
        />
      </div>
      {(tab === "daily" || tab === "monthly" || tab === "profit") && (
        <Card className="mb-4">
          <Charts data={series} currency={currency} showProfit={showProfit} />
        </Card>
      )}
      {tab === "product" || tab === "profit" ? (
        <TableWrap>
          <THead>
            <tr>
              <Th>{t("pos.product")}</Th>
              <Th>{t("pos.article")}</Th>
              <Th>{t("pos.qty")}</Th>
              <Th>{t("reports.revenue")}</Th>
              {showProfit ? <Th>{t("reports.profit")}</Th> : null}
            </tr>
          </THead>
          <tbody>
            {productRows.map((r) => (
              <tr key={r.articleNumber}>
                <Td>{r.name}</Td>
                <Td className="font-mono text-xs">{r.articleNumber}</Td>
                <Td>{r.qty}</Td>
                <Td>{formatMoney(r.revenue, currency)}</Td>
                {showProfit ? <Td>{formatMoney(r.profit, currency)}</Td> : null}
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : null}
      {tab === "cashier" ? (
        <Card>
          {dash.byCashier.map((r) => (
            <div key={r.name} className="flex justify-between border-b border-border py-3 last:border-0">
              <span>{r.name}</span>
              <strong>{formatMoney(r.total, currency)}</strong>
            </div>
          ))}
        </Card>
      ) : null}
      {tab === "salesman" ? (
        <Card>
          {dash.bySalesman.map((r) => (
            <div key={r.name} className="flex justify-between border-b border-border py-3 last:border-0">
              <span>{r.name}</span>
              <strong>{formatMoney(r.total, currency)}</strong>
            </div>
          ))}
        </Card>
      ) : null}
      {tab === "returns" ? (
        <TableWrap>
          <THead>
            <tr>
              <Th>{t("sales.invoice")}</Th>
              <Th>{t("sales.date")}</Th>
              <Th>{t("sales.cashier")}</Th>
              <Th>{t("sales.salesman")}</Th>
              <Th>{t("sales.items")}</Th>
              <Th>{t("sales.refund")}</Th>
            </tr>
          </THead>
          <tbody>
            {returnRows.map((r) => (
              <tr key={r.id}>
                <Td className="font-mono text-xs">{r.invoiceNumber}</Td>
                <Td>{formatDateTime(r.createdAt)}</Td>
                <Td>{r.cashier}</Td>
                <Td>{r.salesman}</Td>
                <Td>{(r.items ?? []).reduce((sum, item) => sum + (item.quantity || 0), 0)}</Td>
                <Td className="font-semibold">{formatMoney(r.totalRefund, currency)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : null}
      {tab === "discounts" ? (
        <TableWrap>
          <THead>
            <tr>
              <Th>{t("sales.invoice")}</Th>
              <Th>{t("sales.cashier")}</Th>
              <Th>{t("sales.salesman")}</Th>
              <Th>{t("sales.originalPrice")}</Th>
              <Th>{t("sales.sellingPrice")}</Th>
              <Th>{t("sales.priceDifference")}</Th>
            </tr>
          </THead>
          <tbody>
            {discountRows.map((r) => (
              <tr key={r.id}>
                <Td className="font-mono text-xs">{r.invoiceNumber}</Td>
                <Td>{r.cashierName}</Td>
                <Td>{r.salesmanName}</Td>
                <Td>{formatMoney(r.originalTotal, currency)}</Td>
                <Td>{formatMoney(r.taxable, currency)}</Td>
                <Td className="font-semibold">{formatMoney(r.difference, currency)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : null}
      {(tab === "inventory" || tab === "lowStock") && (
        <TableWrap>
          <THead>
            <tr>
              <Th>{t("pos.product")}</Th>
              <Th>{t("pos.article")}</Th>
              <Th>{t("products.category")}</Th>
              <Th>{t("inventory.stock")}</Th>
              <Th>{t("common.status")}</Th>
              {showProfit ? <Th>{t("inventory.cost")}</Th> : null}
              <Th>{t("inventory.sale")}</Th>
            </tr>
          </THead>
          <tbody>
            {inventory
              .filter((p) => (tab === "lowStock" ? p.stockStatus !== "in" : true))
              .map((p) => (
                <tr key={p.id}>
                  <Td>{p.name}</Td>
                  <Td className="font-mono text-xs">{p.articleNumber}</Td>
                  <Td>{p.category}</Td>
                  <Td>{p.stock}</Td>
                  <Td>
                    <StockBadge status={p.stockStatus} labels={{ in: t("inventory.in"), low: t("inventory.low"), out: t("inventory.out") }} />
                  </Td>
                  {showProfit ? <Td>{formatMoney(p.costValue, currency)}</Td> : null}
                  <Td>{formatMoney(p.retailValue, currency)}</Td>
                </tr>
              ))}
          </tbody>
        </TableWrap>
      )}
    </div>
  );
}
