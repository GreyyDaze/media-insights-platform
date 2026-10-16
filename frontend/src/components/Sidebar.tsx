import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";

import { Icon, type IconName } from "./Icon";

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

const NAV: NavItem[] = [
  { to: "/", label: "Overview", icon: "overview", end: true },
  { to: "/performance", label: "Performance", icon: "performance" },
  { to: "/composition", label: "Composition", icon: "composition" },
  { to: "/titles", label: "Titles", icon: "titles" },
  { to: "/ask", label: "Ask AI", icon: "ask" },
];

interface SidebarProps {
  open: boolean;
  onNavigate: () => void;
}

/** Primary navigation rail. */
export function Sidebar({ open, onNavigate }: SidebarProps): ReactNode {
  return (
    <aside className={`sidebar${open ? " sidebar--open" : ""}`} aria-label="Primary">
      <div className="sidebar__brand">
        <span className="sidebar__mark" aria-hidden="true" />
        <div className="sidebar__brand-text">
          <span className="sidebar__name">Media Insights</span>
          <span className="sidebar__sub">Platform</span>
        </div>
      </div>

      <nav className="sidebar__nav">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) => `side-link${isActive ? " side-link--active" : ""}`}
          >
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar__foot">
        <span>Synthetic dataset</span>
        <span className="sidebar__foot-note">Demo build</span>
      </div>
    </aside>
  );
}
