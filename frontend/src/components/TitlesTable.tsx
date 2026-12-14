import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { toRecords } from "@/api/transform";
import type { DataSet } from "@/api/types";
import { nextSort, pageSlice, sortRecords, totalPages, type SortState } from "@/lib/table";
import { formatDecimal, formatInt } from "@/lib/format";
import { formatYear } from "@/lib/dates";
import { topTitlesInsight } from "@/lib/insights";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ChartCard } from "./ChartCard";

interface TitlesTableProps {
  dataset?: DataSet;
  isLoading?: boolean;
  error?: string | null;
}

const COLUMNS: Array<{ key: string; label: string; numeric?: boolean; hideOnMobile?: boolean }> = [
  { key: "title", label: "Title" },
  { key: "genre", label: "Genre", hideOnMobile: true },
  { key: "release_year", label: "Year", numeric: true, hideOnMobile: true },
  { key: "rating", label: "Rating", numeric: true },
  { key: "vote_count", label: "Votes", numeric: true, hideOnMobile: true },
  { key: "rank_in_genre", label: "Rank", numeric: true, hideOnMobile: true },
];

const PAGE_SIZES = [25, 50, 100];

/** Sortable, paginated table of top-rated titles. */
export function TitlesTable({
  dataset,
  isLoading = false,
  error = null,
}: TitlesTableProps): ReactNode {
  const [sort, setSort] = useState<SortState | null>({ key: "release_year", direction: "desc" });
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);

  const rows = useMemo(() => toRecords(dataset), [dataset]);
  // A new dataset can shrink the list under the current page; start over.
  useEffect(() => setPage(0), [dataset]);
  const sorted = useMemo(() => sortRecords(rows, sort), [rows, sort]);
  const pages = totalPages(sorted.length, pageSize);
  const safePage = Math.min(page, pages - 1);
  const pageRows = useMemo(
    () => pageSlice(sorted, safePage, pageSize),
    [sorted, safePage, pageSize],
  );

  const onSort = (key: string) => {
    setSort((current) => nextSort(current, key));
    setPage(0);
  };

  return (
    <ChartCard
      title="Top titles"
      subtitle="Top-rated titles, ranked overall and within each genre"
      isLoading={isLoading}
      error={error}
      isEmpty={rows.length === 0}
      skeleton="table"
      insight={topTitlesInsight(dataset)}
      askPrompt="Which titles have the highest ratings?"
    >
      <div className="space-y-4">
        <Table>
          <TableHeader>
            <TableRow className="border-border/70 hover:bg-transparent">
              {COLUMNS.map((column) => {
                const active = sort?.key === column.key;
                return (
                  <TableHead
                    key={column.key}
                    aria-sort={
                      active
                        ? sort.direction === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className={`h-9 border-border/60 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground ${
                      column.numeric ? "text-right" : ""
                    } ${column.hideOnMobile ? "hidden sm:table-cell" : ""}`}
                  >
                    <button
                      type="button"
                      className={`inline-flex items-center gap-1 rounded-sm text-left transition-colors duration-150 hover:text-foreground ${
                        active ? "text-foreground" : ""
                      } ${column.numeric ? "flex-row-reverse" : ""}`}
                      onClick={() => onSort(column.key)}
                    >
                      {column.label}
                      {active ? (
                        sort.direction === "asc" ? (
                          <ChevronUp className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="size-3.5" aria-hidden="true" />
                        )
                      ) : (
                        <ChevronsUpDown className="size-3.5 opacity-40" aria-hidden="true" />
                      )}
                    </button>
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageRows.map((row, index) => (
              <TableRow
                key={String(row.title_id ?? row.title ?? index)}
                className="border-border/50 transition-colors duration-150 hover:bg-muted/40"
              >
                <TableCell className="py-3 text-[13px] font-medium">
                  <span data-key="title">{String(row.title ?? "")}</span>
                  <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground sm:hidden">
                    {String(row.genre ?? "")}
                    {row.release_year ? ` · ${formatYear(Number(row.release_year))}` : ""}
                    {` · ${formatInt(Number(row.vote_count ?? 0))} votes`}
                  </span>
                </TableCell>
                <TableCell data-key="genre" className="hidden py-3 sm:table-cell">
                  <span className="inline-flex items-center rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                    {String(row.genre ?? "")}
                  </span>
                </TableCell>
                <TableCell className="hidden py-3 text-right tabular-nums text-muted-foreground sm:table-cell">
                  {row.release_year === null || row.release_year === undefined
                    ? ""
                    : formatYear(Number(row.release_year))}
                </TableCell>
                <TableCell className="py-3 text-right text-[13px] font-semibold tabular-nums">
                  {row.rating === null || row.rating === undefined
                    ? ""
                    : formatDecimal(Number(row.rating), 1)}
                </TableCell>
                <TableCell className="hidden py-3 text-right tabular-nums text-muted-foreground sm:table-cell">
                  {formatInt(Number(row.vote_count ?? 0))}
                </TableCell>
                <TableCell className="hidden py-3 text-right tabular-nums text-muted-foreground sm:table-cell">
                  {String(row.rank_in_genre ?? "")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3.5 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {sorted.length} titles · page {safePage + 1} of {pages}
          </span>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2">
              Rows
              <Select
                value={String(pageSize)}
                onValueChange={(value) => {
                  setPageSize(Number(value));
                  setPage(0);
                }}
              >
                <SelectTrigger size="sm" className="w-16" aria-label="Rows per page">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={safePage === 0}
              >
                Prev
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}
                disabled={safePage >= pages - 1}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      </div>
    </ChartCard>
  );
}
