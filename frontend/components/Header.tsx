import { Activity, FileUp, Moon, RefreshCw, Sun } from "lucide-react";

interface HeaderProps {
  selectedCsvFile: File | null;
  setSelectedCsvFile: (file: File | null) => string | null;
  darkMode: boolean;
  setDarkMode: (mode: boolean) => void;
  loading?: boolean;
}

export default function Header({ selectedCsvFile, setSelectedCsvFile, darkMode, setDarkMode, loading = false }: HeaderProps) {
  return (
    <header className={`sticky top-0 z-50 border-b px-4 py-3 sm:px-6 ${darkMode ? "border-white/10 bg-[#111519]/95 text-zinc-100" : "border-zinc-200 bg-white/95 text-zinc-950"}`}>
      <div className="mx-auto flex w-full max-w-[144rem] flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-lg border ${darkMode ? "border-red-400/25 bg-red-400/[0.08]" : "border-red-200 bg-red-50"}`}>
            <Activity className="h-5 w-5 text-red-500" />
            <span className="absolute -bottom-px -right-px h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-[#111519]" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[0.95rem] font-bold tracking-tight">Telemetry Analytics</h1>
            <p className="text-[0.65rem] font-medium uppercase tracking-[0.16em] text-zinc-500">Motorsport engineering · session analysis</p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 lg:justify-end">
          <label className={`flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2 lg:flex-nowrap lg:flex-none ${darkMode ? "border-white/10 bg-white/[0.035]" : "border-zinc-200 bg-zinc-50"}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-md ${darkMode ? "bg-red-400/10 text-red-300" : "bg-red-100 text-red-600"}`}>
              <FileUp size={16} />
            </span>
            <span className="min-w-0">
              <span className="block text-[0.65rem] font-semibold uppercase tracking-wider text-zinc-500">Telemetry file</span>
              <span className="block max-w-[15rem] truncate text-xs font-medium" title={selectedCsvFile?.name ?? "No CSV selected"}>
                {selectedCsvFile ? selectedCsvFile.name : "Choose a session CSV"}
              </span>
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="Choose telemetry CSV"
              onChange={(event) => {
                const validationError = setSelectedCsvFile(event.target.files?.[0] ?? null);

                if (validationError) event.currentTarget.value = "";
              }}
              className={`w-full min-w-0 max-w-full cursor-pointer text-[0.68rem] file:mr-2 file:cursor-pointer file:rounded-md file:border-0 file:px-2.5 file:py-1.5 file:text-[0.68rem] file:font-semibold lg:w-auto lg:max-w-[12rem] ${darkMode ? "text-zinc-400 file:bg-white/10 file:text-zinc-100 hover:file:bg-white/15" : "text-zinc-500 file:bg-zinc-200 file:text-zinc-800 hover:file:bg-zinc-300"}`}
            />
          </label>

          {loading && <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-red-400" aria-label="Loading telemetry" />}

          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg border ${darkMode ? "border-white/10 bg-white/[0.035] text-zinc-300 hover:bg-white/10" : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100"}`}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            aria-pressed={darkMode}
            title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </div>
    </header>
  );
}
