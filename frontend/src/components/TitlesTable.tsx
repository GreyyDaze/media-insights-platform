import { useMemo, useRef, useState, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

import { toRecords } from "@/api/transform";
import type { DataSet } from "@/api/types";
import { colorFor } from "@/lib/palette";
import { nextSort, pageSlice, sortRecords, totalPages, type SortState } from "@/lib/table";
import { formatInt } from "@/lib/format";
import { formatYear } from "@/lib/dates";
import { topTitlesInsight } from "@/lib/insights";
import { ChartCard } from "./ChartCard";

interface TitlesTableProps {
  dataset?: DataSet;
  isLoading?: boolean;
  error?: string | null;
}

const COLUMNS: Array<{ key: string; label: string; numeric?: boolean }> = [
  { key: "title", label: "Title" },
  { key: "genre", label: "Genre" },
  { key: "release_year", label: "Year", numeric: true },
  { key: "rating", label: "Rating", numeric: true },
  { key: "vote_count", label: "Votes", numeric: true },
  { key: "rank_in_genre", label: "Rank", numeric: true },
];

const PAGE_SIZES = [25, 50, 100];
const ROW_HEIGHT = 40;
const VIEWPORT_HEIGHT = 440;

/** Sortable, paginated, virtualized table of top-rated titles. */
export function TitlesTable({
  dataset,
  isLoading = false,
  error = null,
}: TitlesTableProps): ReactNode {
  const [sort, setSort] = useState<SortState | null>({ key: "rank_in_genre", direction: "asc" });
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => toRecords(dataset), [dataset]);
  const sorted = useMemo(() => sortRecords(rows, sort), [rows, sort]);
  const pages = totalPages(sorted.length, pageSize);
  const safePage = Math.min(page, pages - 1);
  const pageRows = useMemo(() => pageSlice(sorted, safePage, pageSize), [sorted, safePage, pageSize]);

  const virtualizer = useVirtualizer({
    count: pageRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  });
  const virtualItems = virtualizer.getVirtualItems();
  // Fallback for environments without measured layout (e.g. tests, SSR).
  const virtualize = virtualItems.length > 0 && virtualItems.length < pageRows.length;

  const onSort = (key: string) => {
    setSort((current) => nextSort(current, key));
    setPage(0);
  };

  const renderRow = (row: (typeof pageRows)[number], index: number, style?: React.CSSProperties) => (
    <div className="table__row" key={index} style={style} role="row">
      <span className="table__cell" role="cell" data-key="title">
        {String(row.title ?? "")}
      </span>
      <span className="table__cell" role="cell">
        <span
          className="tag"
          style={{ borderColor: colorFor(String(row.genre).length) }}
          data-key="genre"
        >
          {String(row.genre ?? "")}
        </span>
      </span>
      <span className="table__cell table__cell--num" role="cell">
        {row.release_year === null || row.release_year === undefined
          ? ""
          : formatYear(Number(row.release_year))}
      </span>
      <span className="table__cell table__cell--num" role="cell">
        {String(row.rating ?? "")}
      </span>
      <span className="table__cell table__cell--num" role="cell">
        {formatInt(Number(row.vote_count ?? 0))}
      </span>
      <span className="table__cell table__cell--num" role="cell">
        {String(row.rank_in_genre ?? "")}
      </span>
    </div>
  );

  return (
    <ChartCard
      title="Top titles"
      subtitle="Highest-rated titles (unique per genre), sortable"
      isLoading={isLoading}
      error={error}
      isEmpty={rows.length === 0}
      insight={topTitlesInsight(dataset)}
      askPrompt="Which titles have the highest ratings?"
    >
      <div className="table">
        <div className="table__head" role="row">
          {COLUMNS.map((column) => (
            <button
              type="button"
              key={column.key}
              role="columnheader"
              aria-sort={sort?.key === column.key ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}
              className={`table__cell table__cell--head${column.numeric ? " table__cell--num" : ""}`}
              onClick={() => onSort(column.key)}
            >
              {column.label}
              {sort?.key === column.key ? (sort.direction === "asc" ? " ▲" : " ▼") : ""}
            </button>
          ))}
        </div>

        <div
          className="table__body"
          role="rowgroup"
          ref={scrollRef}
          style={{ height: VIEWPORT_HEIGHT, overflowY: "auto" }}
        >
          {virtualize ? (
            <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
              {virtualItems.map((item) =>
                renderRow(pageRows[item.index], item.index, {
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  transform: `translateY(${item.start}px)`,
                }),
              )}
            </div>
          ) : (
            pageRows.map((row, index) => renderRow(row, index))
          )}
        </div>

        <div className="table__footer">
          <span>
            {sorted.length} titles · page {safePage + 1} of {pages}
          </span>
          <label>
            Rows
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(0);
              }}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <div className="table__pager">
            <button type="button" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={safePage === 0}>
              Prev
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}
              disabled={safePage >= pages - 1}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </ChartCard>
  );
}
