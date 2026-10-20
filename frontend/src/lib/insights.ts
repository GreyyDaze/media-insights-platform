/**
 * Deterministic "so what?" one-liners for each panel.
 *
 * These are intentionally rule-based (no LLM): the same data always yields the
 * same sentence, so they can be unit-tested and rendered instantly alongside a
 * chart. Each function returns `null` when there is nothing meaningful to say.
 */

import { asNumber, asString, toRecords, type Row } from "@/api/transform";
import type { DataSet } from "@/api/types";
import { monthLabel } from "./dates";
import { formatDecimal, formatInt, formatPercent, formatRoi } from "./format";

function groupedMean(
  rows: Row[],
  key: string,
  valueKey: string,
): Array<{ name: string; mean: number }> {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const row of rows) {
    const name = asString(row[key]);
    if (!name) continue;
    const entry = totals.get(name) ?? { sum: 0, count: 0 };
    entry.sum += asNumber(row[valueKey]);
    entry.count += 1;
    totals.set(name, entry);
  }
  return Array.from(totals, ([name, { sum, count }]) => ({
    name,
    mean: count === 0 ? 0 : sum / count,
  })).sort((a, b) => b.mean - a.mean);
}

function roi(value: number): string {
  return formatRoi(value, value >= 10 ? 1 : 2);
}

/** Genre ROI: which genre earns the most, and how far behind the weakest is. */
export function genreRoiInsight(dataset?: DataSet): string | null {
  const ranked = groupedMean(toRecords(dataset), "genre", "median_roi");
  if (ranked.length === 0) return null;
  const [best] = ranked;
  if (ranked.length === 1) {
    return `${best.name} averages ${roi(best.mean)} ROI across the selected years.`;
  }
  const worst = ranked[ranked.length - 1];
  return `${best.name} averages the highest ROI (${roi(best.mean)}), ahead of ${worst.name} at ${roi(worst.mean)}.`;
}

/**
 * Market share: the leading genre in the most recent credible year.
 *
 * Trailing years can hold a single title, where every genre reads as a 25%
 * "leader". A year only counts once it has at least `MIN_SAMPLE` genre rows;
 * when nothing qualifies we fall back to the latest year in the data.
 */
const MIN_SAMPLE = 50;

export function marketShareInsight(dataset?: DataSet): string | null {
  const rows = toRecords(dataset);
  if (rows.length === 0) return null;

  const totals = new Map<number, number>();
  for (const row of rows) {
    const year = asNumber(row.year);
    const total = asNumber(row.total_releases);
    totals.set(year, Math.max(totals.get(year) ?? 0, total));
  }
  const years = [...new Set(rows.map((row) => asNumber(row.year)))].sort(
    (a, b) => b - a,
  );
  const latestYear = years.find((year) => (totals.get(year) ?? 0) >= MIN_SAMPLE) ?? years[0];

  const latest = rows
    .filter((row) => asNumber(row.year) === latestYear)
    .sort((a, b) => asNumber(b.market_share_pct) - asNumber(a.market_share_pct));
  if (latest.length === 0) return null;

  const top = latest[0];
  const topPct = asNumber(top.market_share_pct);
  const leaders = latest.filter((row) => asNumber(row.market_share_pct) === topPct);
  if (leaders.length > 1) {
    const names = leaders.map((row) => asString(row.genre));
    const list =
      names.length > 3
        ? `${names.length} genres`
        : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
    return `${list} each hold ${formatPercent(topPct)} of ${latestYear} releases.`;
  }

  const second = latest[1];
  const lead = `${asString(top.genre)} holds ${formatPercent(topPct)} of ${latestYear} releases`;
  return second
    ? `${lead}, ahead of ${asString(second.genre)} at ${formatPercent(asNumber(second.market_share_pct))}.`
    : `${lead}.`;
}

/** Seasonality: the strongest and weakest release months by average ROI. */
export function seasonalInsight(dataset?: DataSet): string | null {
  const rows = toRecords(dataset).filter((row) => asNumber(row.avg_roi) > 0);
  if (rows.length < 2) return null;

  const sorted = [...rows].sort((a, b) => asNumber(b.avg_roi) - asNumber(a.avg_roi));
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  return `${monthLabel(asNumber(best.month))} releases return the most on average (${roi(
    asNumber(best.avg_roi),
  )}), versus ${roi(asNumber(worst.avg_roi))} in ${monthLabel(asNumber(worst.month))}.`;
}

const QUARTILE_NAMES = ["lowest budgets", "Q2 budgets", "Q3 budgets", "highest budgets"];

/** Budget cohorts: does spending more actually buy a better return? */
export function budgetCohortInsight(dataset?: DataSet): string | null {
  const rows = toRecords(dataset).filter((row) => asNumber(row.avg_roi) > 0);
  if (rows.length === 0) return null;

  const byQuartile = [...rows].sort(
    (a, b) => asNumber(b.avg_roi) - asNumber(a.avg_roi),
  );
  const best = byQuartile[0];
  const quartile = asNumber(best.budget_quartile);
  const label = QUARTILE_NAMES[quartile - 1] ?? `budget quartile ${quartile}`;
  return `${label[0].toUpperCase()}${label.slice(1)} earn the best average ROI (${roi(
    asNumber(best.avg_roi),
  )}) of the four cohorts.`;
}

/** Top titles: the single highest-rated title currently in view. */
export function topTitlesInsight(dataset?: DataSet): string | null {
  const rows = toRecords(dataset).filter((row) => asString(row.title));
  if (rows.length === 0) return null;

  const best = [...rows].sort((a, b) => asNumber(b.rating) - asNumber(a.rating))[0];
  const year = asNumber(best.release_year);
  const yearLabel = year > 0 ? ` (${year})` : "";
  return `${asString(best.title)}${yearLabel} is the highest-rated title in view at ${formatDecimal(
    asNumber(best.rating),
    1,
  )}/10, with ${formatInt(asNumber(best.vote_count))} votes.`;
}
