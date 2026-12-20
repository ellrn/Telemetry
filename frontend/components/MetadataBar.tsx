import { Activity, CalendarDays, Download, Gauge, MapPin, Settings } from "lucide-react";
import { formatValue } from "../utils/formatValue";

interface TelemetryData {
  file: string;
  car: string;
  track: string;
  rows: number;
  columns: string[];
  data: Record<string, string | number | null>[];
  metadata?: Record<string, string | number | undefined>;
}

interface MetadataBarProps {
  telemetry: TelemetryData | null;
  onExport: () => void;
  darkMode: boolean;
}

function MetaItem({ label, value, icon }: { label: string, value?: string | number, icon?: React.ReactNode }) {
  const displayValue = value == null || value === "" ? "-" : formatValue(label, value);

  return (
    <div className="min-w-0 border-l border-zinc-200 pl-3 first:border-0 first:pl-0 dark:border-white/10">
      <span className="flex items-center gap-2 text-[0.64rem] font-semibold uppercase tracking-[0.12em] text-zinc-500">
        {icon} {label}
      </span>
      <span className="mt-1.5 block truncate font-mono text-[0.82rem] font-medium tabular-nums" title={displayValue}>{displayValue}</span>
    </div>
  );
}

export default function MetadataBar({ telemetry, onExport, darkMode }: MetadataBarProps) {
  const metadata = telemetry?.metadata;
  const sampleRate = metadata?.sampleRate ?? metadata?.["Sample Rate"];
  const date = metadata?.date ?? metadata?.["Log Date"];

  return (
    <div className={`mb-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-x-4 gap-y-5 rounded-lg border p-4 ${darkMode ? "border-white/10 bg-[#171b20]" : "border-zinc-200 bg-white"}`}>
      <MetaItem label="Session File" value={telemetry?.file} icon={<Settings size={16}/>} />
      <MetaItem label="Total Samples" value={telemetry?.rows} icon={<Activity size={16}/>} />
      <MetaItem label="Track" value={telemetry?.track} icon={<MapPin size={16}/>} />
      <MetaItem label="Vehicle" value={telemetry?.car} icon={<Gauge size={16}/>} />
      <MetaItem label="Sample Rate" value={sampleRate} />
      <MetaItem label="Date" value={date} icon={<CalendarDays size={16}/>} />
      <div className="flex min-w-0 items-center justify-start">
        <button onClick={onExport} className={`flex h-9 items-center gap-2 rounded-md border px-3 text-xs font-semibold uppercase tracking-wide ${darkMode ? "border-red-400/25 text-red-300 hover:bg-red-400/10" : "border-red-200 text-red-600 hover:bg-red-50"}`}>
          <Download size={16} /> CSV
        </button>
      </div>
    </div>
  );
}
