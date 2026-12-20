import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { formatValue } from "../utils/formatValue";

interface TelemetryRow {
  time: string | number;
  [key: string]: string | number | null;
}

interface TelemetryData {
  file: string;
  rows: number;
  columns: string[];
  data: TelemetryRow[];
  metadata?: Record<string, string | number | undefined>;
}

interface DataTableViewProps {
  telemetry: TelemetryData | null;
  filteredData: TelemetryRow[];
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  visibleColumns: string[];
  darkMode: boolean;
}

export default function DataTableView({
  telemetry,
  filteredData,
  searchTerm,
  setSearchTerm,
  visibleColumns,
  darkMode
}: DataTableViewProps) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedCsvLap, setSelectedCsvLap] = useState<number | "all">("all");

  const displayColumns = useMemo(
    () => (telemetry?.columns ?? []).filter((col) => visibleColumns.includes(col)),
    [telemetry?.columns, visibleColumns]
  );
  const searchColumns = useMemo(() => telemetry?.columns ?? [], [telemetry?.columns]);
  const sourceData = telemetry?.data ?? filteredData;
  const lapColumn = useMemo(
    () => searchColumns.find((column) => column.toLowerCase().replace(/[^a-z0-9]/g, "") === "lapnumber") ?? null,
    [searchColumns]
  );

  const availableCsvLaps = useMemo(() => {
    if (!lapColumn) return [];

    const laps = new Set<number>();
    for (const row of sourceData) {
      const value = row[lapColumn];
      if (value == null || (typeof value === "string" && value.trim() === "")) continue;

      const lap = typeof value === "number" ? value : Number(value);
      if (Number.isInteger(lap) && lap >= 0) laps.add(lap);
    }

    return Array.from(laps).sort((a, b) => a - b);
  }, [lapColumn, sourceData]);

  const lapFilteredSource = useMemo(() => {
    if (selectedCsvLap === "all" || !lapColumn) return sourceData;

    return sourceData.filter((row) => {
      const value = row[lapColumn];
      if (value == null || (typeof value === "string" && value.trim() === "")) return false;

      const lap = typeof value === "number" ? value : Number(value);
      return Number.isInteger(lap) && lap === selectedCsvLap;
    });
  }, [lapColumn, selectedCsvLap, sourceData]);

  const sampledData = useMemo(() => {
    const rowsBySecond = new Map<number, TelemetryRow>();

    for (const row of lapFilteredSource) {
      const time = Number(row.time);

      if (!Number.isFinite(time)) {
        return lapFilteredSource;
      }

      const second = Math.floor(time);

      if (!rowsBySecond.has(second)) {
        rowsBySecond.set(second, row);
      }
    }

    return Array.from(rowsBySecond.values());
  }, [lapFilteredSource]);

  const tableData = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return sampledData;

    return sampledData.filter((row) =>
      searchColumns.some((column) => {
        const columnMatch = column.toLowerCase().includes(query);
        const valueMatch = String(row[column] ?? "").toLowerCase().includes(query);

        return columnMatch || valueMatch;
      })
    );
  }, [sampledData, searchColumns, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(tableData.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pageRows = tableData.slice(pageStart, pageStart + pageSize);
  const firstRow = tableData.length === 0 ? 0 : pageStart + 1;
  const lastRow = Math.min(pageStart + pageSize, tableData.length);

  const isNumericColumn = (column: string) =>
    tableData.some((row) => Number.isFinite(Number(row?.[column])));

  if (!telemetry?.columns || !Array.isArray(filteredData)) {
    return (
      <div className={`rounded-xl border p-8 text-center text-sm shadow-sm ${darkMode ? "border-white/10 bg-[#171b20] text-zinc-400" : "border-zinc-200 bg-white text-zinc-600"}`}>
        No telemetry loaded.
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-xl border shadow-sm ${
        darkMode ? "border-white/10 bg-[#171b20]" : "border-zinc-200 bg-white"
      }`}
    >
      <div className={`flex flex-wrap items-center justify-between gap-4 border-b p-4 sm:px-5 ${darkMode ? "border-white/10 bg-white/[0.015]" : "border-zinc-200 bg-zinc-50/70"}`}>
        <div className="flex w-full min-w-0 flex-col gap-2 md:w-auto md:flex-row">
        <div
          className={`flex w-full max-w-md items-center rounded-lg border px-3 py-2.5 ${
            darkMode
              ? "border-white/10 bg-[#101316]"
              : "border-zinc-200 bg-white"
          }`}
        >
          <Search className="mr-2 text-zinc-500" size={18} />
          <input
            type="text"
            placeholder="Search fields or sample values…"
            aria-label="Search telemetry fields and values"
            value={searchTerm}
            onChange={(e) => {
              setPage(1);
              setSearchTerm(e.target.value);
            }}
            className="w-full bg-transparent text-sm outline-none"
          />
        </div>
        <label className="flex shrink-0 items-center gap-2 text-xs font-medium text-zinc-500">
          In-game lap
          <select
            value={selectedCsvLap === "all" ? "all" : String(selectedCsvLap)}
            disabled={!lapColumn}
            onChange={(event) => {
              const value = event.target.value;
              setSelectedCsvLap(value === "all" ? "all" : Number(value));
              setPage(1);
            }}
            className={`h-10 min-w-32 rounded-lg border px-3 text-xs font-semibold ${darkMode ? "border-white/10 bg-[#111316] text-zinc-200 disabled:text-zinc-600" : "border-zinc-200 bg-white text-zinc-800 disabled:text-zinc-400"}`}
            aria-label="Filter raw telemetry by in-game lap"
          >
            <option value="all">All Laps</option>
            {availableCsvLaps.map((lap) => (
              <option key={lap} value={lap}>Lap {lap + 1}</option>
            ))}
          </select>
        </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500">
          <span className="font-mono">
            Showing {firstRow}-{lastRow} of {tableData.length}
          </span>
          <label className="flex items-center gap-2">
            Rows
            <select
              value={pageSize}
              onChange={(event) => {
                setPage(1);
                setPageSize(Number(event.target.value));
              }}
              className={`rounded-md border px-2 py-1 ${darkMode ? "border-white/10 bg-[#111316] text-zinc-200" : "border-zinc-200 bg-white text-zinc-800"}`}
            >
              {[25, 50, 100].map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="h-[clamp(18rem,70vh,60rem)] w-full min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4">
        {tableData.length === 0 && (
          <div className="p-8 text-center text-zinc-500">
            No matching records found.
          </div>
        )}

        {pageRows.length > 0 && (
          <div className="space-y-3.5">
            {pageRows.map((row, idx) => (
              <article
                key={`${pageStart + idx}-${row.time ?? ""}`}
                className={`overflow-hidden rounded-lg border transition-colors ${
                  darkMode
                    ? "border-white/10 bg-[#111316] hover:bg-red-400/5"
                    : "border-zinc-200 bg-white hover:bg-red-50/60"
                }`}
              >
                <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${darkMode ? "border-white/10 bg-white/[0.025]" : "border-zinc-100 bg-zinc-50/80"}`}>
                  <span className="flex items-center gap-2 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                    <span className={`grid h-5 min-w-5 place-items-center rounded px-1 font-mono text-[0.62rem] ${darkMode ? "bg-white/10 text-zinc-300" : "bg-zinc-200 text-zinc-600"}`}>{pageStart + idx + 1}</span>
                    Sample record
                  </span>
                  <span className={`font-mono text-xs ${darkMode ? "text-red-300" : "text-red-600"}`}>
                    Time {formatValue("time", row.time)}
                  </span>
                </div>

                <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2 p-3">
                  {displayColumns.map((col) => {
                    const numeric = isNumericColumn(col);

                    return (
                      <div
                        key={col}
                        className={`min-w-0 rounded-md border px-3 py-2 ${
                          darkMode ? "border-white/[0.045] bg-black/10" : "border-zinc-100 bg-zinc-50/70"
                        }`}
                      >
                        <dt className="truncate text-[0.63rem] font-semibold uppercase tracking-[0.1em] text-zinc-500" title={col}>
                          {col}
                        </dt>
                        <dd
                          className={`mt-1 break-words font-mono text-[0.82rem] font-medium tabular-nums ${
                            numeric ? "text-right" : "text-left"
                          } ${col.toLowerCase().includes("time") ? darkMode ? "text-red-300" : "text-red-700" : darkMode ? "text-zinc-300" : "text-zinc-700"}`}
                        >
                          {formatValue(col, row?.[col])}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </article>
            ))}
          </div>
        )}
      </div>

      <div className={`flex flex-wrap items-center justify-between gap-3 border-t p-3 sm:px-5 ${darkMode ? "border-white/10 bg-white/[0.015]" : "border-zinc-200 bg-zinc-50/70"}`}>
        <span className="font-mono text-xs text-zinc-500">
          Page {currentPage} / {totalPages} <span className="mx-1.5 text-zinc-400">·</span> {tableData.length} samples
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            disabled={currentPage === 1}
            className={`grid h-9 w-9 place-items-center rounded-md border disabled:cursor-not-allowed disabled:opacity-40 ${darkMode ? "border-white/10 hover:bg-white/10" : "border-zinc-200 hover:bg-zinc-100"}`}
            aria-label="Previous page"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            disabled={currentPage === totalPages}
            className={`grid h-9 w-9 place-items-center rounded-md border disabled:cursor-not-allowed disabled:opacity-40 ${darkMode ? "border-white/10 hover:bg-white/10" : "border-zinc-200 hover:bg-zinc-100"}`}
            aria-label="Next page"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
