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

export function groupedMean(
  rows: Row[],
  key: string,
  valueKey: string,
): Array<{ name: string; mean: number }> {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const row of rows) {
    const name = asString(row[key]);
    if (!name) continue;
    const raw = row[valueKey];
    // Missing values must not count as a real 0 in the mean.
    if (raw === null || raw === undefined) continue;
    const entry = totals.get(name) ?? { sum: 0, count: 0 };
    entry.sum += asNumber(raw);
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
    return `In this range, ${best.name} films return about ${roi(best.mean)} per dollar spent.`;
  }
  const worst = ranked[ranked.length - 1];
  return `${best.name} has the highest average yearly median return (${roi(best.mean)} per dollar spent), ahead of ${worst.name} at ${roi(worst.mean)}.`;
}

/**
 * Focus note for one genre: its peak year and where it sits today.
 * Rendered when the user focuses a genre in the ROI explorer.
 */
export function genreFocusNote(dataset?: DataSet, genre?: string): string | null {
  if (!genre) return null;
  const rows = toRecords(dataset).filter(
    (row) => asString(row.genre) === genre && asNumber(row.median_roi) > 0,
  );
  if (rows.length === 0) return null;

  const sorted = [...rows].sort((a, b) => asNumber(a.release_year) - asNumber(b.release_year));
  const latest = sorted[sorted.length - 1];
  const peak = sorted.reduce((a, b) => (asNumber(b.median_roi) > asNumber(a.median_roi) ? b : a));
  const peakYear = asNumber(peak.release_year);
  const peakValue = asNumber(peak.median_roi);
  const latestYear = asNumber(latest.release_year);
  const latestValue = asNumber(latest.median_roi);

  if (sorted.length === 1) {
    return `${genre} sits at ${roi(peakValue)} in ${peakYear}.`;
  }
  if (peakYear === latestYear) {
    return `${genre} is at its best in this range: ${roi(peakValue)} per dollar spent in ${latestYear}.`;
  }
  return `${genre} peaked at ${roi(peakValue)} in ${peakYear}; ${roi(latestValue)} by ${latestYear}.`;
}

/**
 * Did genre outcomes converge? Compares the best-to-worst median gap early in
 * the catalogue (1965–1985) with the gap in recent years (2000 onward).
 */
export function convergenceInsight(dataset?: DataSet): string | null {
  const rows = toRecords(dataset).filter((row) => asNumber(row.median_roi) > 0);
  if (rows.length === 0) return null;

  const byYear = new Map<number, number[]>();
  for (const row of rows) {
    const year = asNumber(row.release_year);
    const values = byYear.get(year) ?? [];
    values.push(asNumber(row.median_roi));
    byYear.set(year, values);
  }

  const meanSpread = (from: number, to: number): number | null => {
    const spreads: number[] = [];
    for (const [year, values] of byYear) {
      if (year < from || year > to || values.length < 4) continue;
      spreads.push(Math.max(...values) - Math.min(...values));
    }
    if (spreads.length < 3) return null;
    return spreads.reduce((a, b) => a + b, 0) / spreads.length;
  };

  const maxYear = Math.max(...byYear.keys());
  const early = meanSpread(1965, 1985);
  const recent = meanSpread(2000, maxYear);
  if (early === null || recent === null || early <= 0 || recent < 0) return null;
  if (recent < early * 0.6) {
    return `Genres converged: the gap between best and worst narrowed from ${roi(early)} on average through 1985 to ${roi(recent)} since 2000.`;
  }
  if (recent > early * 1.4) {
    return `Genres diverged: the gap between best and worst widened from ${roi(early)} on average through 1985 to ${roi(recent)} since 2000.`;
  }
  return null;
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
    return `${list} each hold ${formatPercent(topPct)} of ${latestYear} genre tags.`;
  }

  const second = latest[1];
  const lead = `${asString(top.genre)} holds ${formatPercent(topPct)} of ${latestYear} genre tags`;
  return second
    ? `${lead}, ahead of ${asString(second.genre)} at ${formatPercent(asNumber(second.market_share_pct))}.`
    : `${lead}.`;
}

/** Seasonality: the strongest and weakest release months by median ROI. */
export function seasonalInsight(dataset?: DataSet): string | null {
  const rows = toRecords(dataset)
    .map((row) => ({ row, value: row.median_roi ?? row.avg_roi }))
    .filter(({ value }) => value !== null && value !== undefined && asNumber(value) > 0)
    .map(({ row, value }) => ({ row, value: asNumber(value) }));
  if (rows.length < 2) return null;

  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  return `${monthLabel(asNumber(best.row.month))} releases return the most on average (${roi(
    best.value,
  )}), versus ${roi(worst.value)} in ${monthLabel(asNumber(worst.row.month))}.`;
}

const QUARTILE_NAMES = ["lowest budgets", "Q2 budgets", "Q3 budgets", "highest budgets"];

/** Budget cohorts: does spending more actually buy a better return? */
export function budgetCohortInsight(dataset?: DataSet): string | null {
  const rows = toRecords(dataset).filter((row) => {
    const value = row.median_roi ?? row.avg_roi;
    return value !== null && value !== undefined && asNumber(value) > 0;
  });
  if (rows.length === 0) return null;

  const byQuartile = [...rows].sort(
    (a, b) =>
      asNumber(b.median_roi ?? b.avg_roi) - asNumber(a.median_roi ?? a.avg_roi),
  );
  const best = byQuartile[0];
  const quartile = asNumber(best.budget_quartile);
  const label = QUARTILE_NAMES[quartile - 1] ?? `budget group ${quartile}`;
  return `${label[0].toUpperCase()}${label.slice(1)} earn the best typical ROI (${roi(
    asNumber(best.median_roi ?? best.avg_roi),
  )}) of the four groups.`;
}

/** Top titles: the highest-rated title currently in view. */
export function topTitlesInsight(dataset?: DataSet): string | null {
  const rows = toRecords(dataset).filter((row) => asString(row.title));
  if (rows.length === 0) return null;

  const score = (row: Row) => asNumber(row.weighted_rating) || asNumber(row.rating);
  const best = [...rows].sort((a, b) => score(b) - score(a))[0];
  return `Among the titles shown, ${asString(best.title)} leads: ${formatDecimal(
    asNumber(best.rating),
    1,
  )}/10 from ${formatInt(asNumber(best.vote_count))} votes.`;
}
