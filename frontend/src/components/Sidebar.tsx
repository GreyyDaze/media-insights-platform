import { BarChart3, LayoutGrid, ListChecks, Sparkles } from "lucide-react";
import type { ComponentType } from "react";
import { NavLink } from "react-router-dom";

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
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <div className="flex items-center gap-2.5 px-1">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary">
          <BarChart3 className="size-4 text-primary-foreground" aria-hidden="true" />
        </span>
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">Media Insights</span>
          <span className="text-xs text-muted-foreground">Platform</span>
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
                "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
                isActive && "bg-accent font-medium text-accent-foreground",
              )
            }
          >
            <item.icon className="size-4" aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
