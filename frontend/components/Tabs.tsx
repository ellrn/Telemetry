import { LayoutDashboard, Table as TableIcon } from "lucide-react";

interface TabsProps {
  activeTab: "dashboard" | "data";
  onTabChange: (tab: "dashboard" | "data") => void;
  darkMode: boolean;
}

function TabButton({
  active,
  onClick,
  label,
  icon,
  darkMode,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
  darkMode: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex h-auto min-h-9 min-w-0 flex-1 items-center justify-center gap-2 rounded-md px-2 py-2 text-center text-xs font-semibold transition sm:flex-none sm:px-3 ${
        active
          ? darkMode
            ? "bg-[#30363d] text-white shadow-sm"
            : "bg-white text-red-700 shadow-sm"
          : darkMode
            ? "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200"
            : "text-zinc-500 hover:bg-white/70 hover:text-zinc-900"
      }`}
      aria-pressed={active}
      aria-current={active ? "page" : undefined}
    >
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 break-words">{label}</span>
    </button>
  );
}

export default function Tabs({ activeTab, onTabChange, darkMode }: TabsProps) {
  return (
    <div className={`mb-5 inline-flex w-full max-w-full flex-wrap items-center gap-1 rounded-lg border p-1 sm:w-fit ${darkMode ? "border-white/10 bg-[#171b20]" : "border-zinc-200 bg-zinc-100/80"}`}>
      <TabButton active={activeTab === "dashboard"} onClick={() => onTabChange("dashboard")} label="Visual Dashboard" icon={<LayoutDashboard size={18} />} darkMode={darkMode} />
      <TabButton active={activeTab === "data"} onClick={() => onTabChange("data")} label="Raw Telemetry" icon={<TableIcon size={18} />} darkMode={darkMode} />
    </div>
  );
}
