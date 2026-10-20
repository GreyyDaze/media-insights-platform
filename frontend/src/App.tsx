import { BarChart3, Menu } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Navigate, Route, Routes, useSearchParams } from "react-router-dom";

import { Footer } from "@/components/Footer";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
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
    <div className="min-h-svh bg-background">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <div className="grid w-full lg:grid-cols-[240px_1fr]">
        <aside className="hidden border-r bg-card lg:block">
          <Sidebar onNavigate={() => setNavOpen(false)} />
        </aside>

        {navOpen ? (
          <>
            <div className="fixed inset-y-0 left-0 z-40 w-64 border-r bg-card lg:hidden">
              <Sidebar onNavigate={() => setNavOpen(false)} />
            </div>
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setNavOpen(false)}
              className="fixed inset-0 z-30 bg-black/40 lg:hidden"
            />
          </>
        ) : null}

        <div className="flex min-w-0 flex-col">
          <header className="flex h-12 items-center gap-3 border-b bg-card px-4 lg:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Open navigation"
              onClick={() => setNavOpen(true)}
            >
              <Menu />
            </Button>
            <span className="flex items-center gap-2 text-sm font-semibold">
              <BarChart3 className="size-4 text-primary" aria-hidden="true" />
              Media Insights
            </span>
          </header>

          <main id="main" className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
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
    </div>
  );
}
