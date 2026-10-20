import { useState, type ReactNode } from "react";
import { Navigate, Route, Routes, useSearchParams } from "react-router-dom";

import { Footer } from "@/components/Footer";
import { Icon } from "@/components/Icon";
import { Sidebar } from "@/components/Sidebar";
import { AskPage } from "@/pages/AskPage";
import { CompositionPage } from "@/pages/CompositionPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { TitlesPage } from "@/pages/TitlesPage";
import { filtersFromParams, withFilters, type Filters } from "@/state/filters";

export function App(): ReactNode {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => filtersFromParams(searchParams));
  const [navOpen, setNavOpen] = useState(false);

  // Keep the URL shareable on explicit changes, preserving unrelated params
  // (e.g. `q` on the Ask page). Done in the handler to avoid effect loops.
  const updateFilters = (next: Filters) => {
    setFilters(next);
    setSearchParams((prev) => withFilters(prev, next), { replace: true });
  };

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
            <Route
              path="/"
              element={<OverviewPage filters={filters} onChange={updateFilters} />}
            />
            <Route
              path="/composition"
              element={<CompositionPage filters={filters} onChange={updateFilters} />}
            />
            <Route
              path="/titles"
              element={<TitlesPage filters={filters} onChange={updateFilters} />}
            />
            <Route path="/ask" element={<AskPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

          <Footer />
        </main>
      </div>
    </div>
  );
}
