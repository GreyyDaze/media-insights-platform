import { useState, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { Icon } from "@/components/Icon";
import { Sidebar } from "@/components/Sidebar";
import { AskPage } from "@/pages/AskPage";
import { CompositionPage } from "@/pages/CompositionPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { PerformancePage } from "@/pages/PerformancePage";
import { TitlesPage } from "@/pages/TitlesPage";
import { DEFAULT_FILTERS, type Filters } from "@/state/filters";

export function App(): ReactNode {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [navOpen, setNavOpen] = useState(false);

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <Sidebar open={navOpen} onNavigate={() => setNavOpen(false)} />

      <button
        type="button"
        className="shell__overlay"
        data-open={navOpen}
        aria-label="Close navigation"
        onClick={() => setNavOpen(false)}
      />

      <div className="shell__main">
        <header className="mobilebar">
          <button
            type="button"
            className="mobilebar__toggle"
            aria-label="Open navigation"
            onClick={() => setNavOpen(true)}
          >
            <Icon name="menu" />
          </button>
          <span className="mobilebar__name">Media Insights</span>
        </header>

        <main id="main" className="main">
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route
              path="/performance"
              element={<PerformancePage filters={filters} onChange={setFilters} />}
            />
            <Route
              path="/composition"
              element={<CompositionPage filters={filters} onChange={setFilters} />}
            />
            <Route
              path="/titles"
              element={<TitlesPage filters={filters} onChange={setFilters} />}
            />
            <Route path="/ask" element={<AskPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

          <footer className="footer">
            <span>Media Insights Platform</span>
            <span className="footer__note">
              Synthetic dataset for demonstration · not affiliated with TMDB
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
