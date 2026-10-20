import { BarChart3, LayoutGrid, ListChecks, Sparkles } from "lucide-react";
import type { ComponentType } from "react";
import { NavLink } from "react-router-dom";

import { useHealth } from "@/api/hooks";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  end?: boolean;
}

const NAV: NavItem[] = [
  { to: "/", label: "Overview", icon: LayoutGrid, end: true },
  { to: "/composition", label: "Composition", icon: BarChart3 },
  { to: "/titles", label: "Titles", icon: ListChecks },
  { to: "/ask", label: "Ask AI", icon: Sparkles },
];

interface SidebarProps {
  onNavigate: () => void;
}

/** Primary navigation rail. */
export function Sidebar({ onNavigate }: SidebarProps) {
  const health = useHealth();
  const online = health.data?.status === "ok";

  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <div className="flex items-center gap-2.5 px-1">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900">
          <span className="font-display text-lg leading-none text-white" aria-hidden="true">
            M
          </span>
        </span>
        <div className="flex flex-col leading-tight">
          <span className="text-[13px] font-semibold tracking-tight">Media Insights</span>
          <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            Platform
          </span>
        </div>
      </div>

      <nav className="flex flex-col gap-0.5" aria-label="Primary">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "relative flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors duration-150 hover:bg-muted/70 hover:text-foreground",
                isActive && "bg-muted font-medium text-foreground",
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute -left-4 h-4 w-0.5 rounded-full bg-primary transition-opacity duration-150",
                    isActive ? "opacity-100" : "opacity-0",
                  )}
                />
                <item.icon className="size-4" aria-hidden="true" />
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto border-t px-1 pt-3">
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full",
              health.isLoading ? "bg-zinc-300" : online ? "bg-emerald-500" : "bg-red-400",
            )}
          />
          {health.isLoading
            ? "Connecting…"
            : online
              ? `Live · v${health.data?.version}`
              : "API unreachable"}
        </p>
      </div>
    </div>
  );
}
