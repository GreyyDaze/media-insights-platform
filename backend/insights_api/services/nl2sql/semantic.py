"""Semantic layer: turn business language into technical definitions.

The LLM is a translator, so it must be told *exactly* what vague business words
mean before it writes SQL. "Best ROI" means ``revenue / NULLIF(budget, 0)``;
"low-budget" means ``budget < 10_000_000``; "recent" means within a bounded
window. Doing this deterministically (not asking the model to guess) removes a
whole class of hallucination, and the interpretations it makes are surfaced back
to the user as *assumptions*.

This module is intentionally data + pure functions: no I/O, no model calls.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field


@dataclass(frozen=True)
class SemanticTerm:
    """A business phrase and the technical definition it maps to.

    ``definition`` is technical and only ever shown to the LLM (it must be
    exact SQL semantics). ``plain`` is the same meaning in everyday language,
    shown to the user as an assumption.
    """

    key: str
    phrases: tuple[str, ...]
    definition: str
    plain: str


# ~20 core terms. Definitions reference only the allow-listed tables/views and
# columns so the model cannot be nudged toward a non-existent object.
GLOSSARY: tuple[SemanticTerm, ...] = (
    SemanticTerm(
        "roi",
        ("roi", "return on investment"),
        "ROI = revenue / NULLIF(budget, 0). budget or revenue of 0 means unknown (NULL).",
        "ROI is revenue divided by what a title cost to make; free or unknown "
        "budgets are left out.",
    ),
    SemanticTerm(
        "best_roi",
        ("best roi", "highest roi", "top roi"),
        "Best ROI = highest revenue / NULLIF(budget, 0); exclude rows with budget = 0.",
        "Best ROI means the biggest return relative to production cost; titles without "
        "a budget are left out.",
    ),
    SemanticTerm(
        "worst_roi",
        ("worst roi", "lowest roi", "poor roi"),
        "Worst ROI = lowest revenue / NULLIF(budget, 0); exclude rows with budget = 0.",
        "Worst ROI means the smallest return relative to production cost; titles "
        "without a budget are left out.",
    ),
    SemanticTerm(
        "blockbuster",
        ("blockbuster", "hit", "smash hit"),
        "Blockbuster = revenue >= 100_000_000 (100M USD).",
        "Blockbuster means a title that earned $100 million or more.",
    ),
    SemanticTerm(
        "flop",
        ("flop", "bomb", "underperformer"),
        "Flop = budget > 0 AND revenue < budget (lost money).",
        "Flop means a title that earned less than it cost to make.",
    ),
    SemanticTerm(
        "low_budget",
        ("low budget", "low-budget", "cheap", "micro-budget"),
        "Low-budget = budget > 0 AND budget < 10_000_000.",
        "Low-budget means titles that cost under $10 million to make.",
    ),
    SemanticTerm(
        "mid_budget",
        ("mid budget", "mid-budget", "medium budget"),
        "Mid-budget = budget between 10_000_000 and 50_000_000.",
        "Mid-budget means titles that cost between $10 million and $50 million.",
    ),
    SemanticTerm(
        "high_budget",
        ("high budget", "high-budget", "big budget", "tentpole"),
        "High-budget = budget >= 50_000_000.",
        "High-budget means titles that cost $50 million or more.",
    ),
    SemanticTerm(
        "recent_years",
        ("recent", "recently", "last few years"),
        "Recent = the most recent 5 release_years present in the data.",
        "Recent means the last five years covered by the data.",
    ),
    SemanticTerm(
        "last_three_years",
        ("last 3 years", "past 3 years", "last three years"),
        "Last 3 years = release_year >= (max release_year - 2).",
        "The last 3 years means the final three years covered by the data.",
    ),
    SemanticTerm(
        "franchise",
        ("franchise", "sequel", "series", "studio"),
        "There is no franchise data; closest proxy is studio size: production_company "
        "with 3+ titles. See mv_studio_segments.",
        "Franchise is not tracked; using studio size (companies with three or more titles).",
    ),
    SemanticTerm(
        "standalone",
        ("standalone", "one-off", "original"),
        "Standalone = a production_company with fewer than 3 titles.",
        "Standalone means studios that have produced fewer than three titles.",
    ),
    SemanticTerm(
        "seasonality",
        ("seasonality", "seasonal", "by month", "monthly pattern"),
        "Seasonality = releases/revenue grouped by calendar month; see mv_seasonal.",
        "Seasonality means looking at how releases and revenue differ by month of the year.",
    ),
    SemanticTerm(
        "market_share",
        ("market share", "share of market", "dominance"),
        "Market share = a genre's revenue divided by total revenue for the year; "
        "see mv_market_share.",
        "Market share means a genre's slice of all revenue in a given year.",
    ),
    SemanticTerm(
        "box_office",
        ("box office", "gross", "grossing"),
        "Box office = the revenue column (USD).",
        "Box office means total money earned at the box office.",
    ),
    SemanticTerm(
        "growth",
        ("growth", "momentum", "trend", "month over month", "mom"),
        "Growth = month-over-month percentage change; see mv_revenue_growth.mom_growth_pct.",
        "Growth means the change in revenue from one month to the next.",
    ),
    SemanticTerm(
        "cohort",
        ("cohort", "quartile", "budget band", "budget bucket"),
        "Cohort = budget quartile bucket; see mv_budget_cohorts.",
        "Cohort means grouping titles into four budget groups, from smallest to biggest.",
    ),
    SemanticTerm(
        "director_trajectory",
        ("director", "directed", "filmmaker", "career"),
        "Director trajectory = per-director career sequence; see mv_director_trajectory.",
        "Director trajectory means how an individual director's results change over their career.",
    ),
    SemanticTerm(
        "top_titles",
        ("top titles", "best titles", "highest rated", "most popular"),
        "Top titles = rank titles by rating (then vote_count); see titles.",
        "Top titles means the best-rated titles, preferring the ones with more viewer ratings.",
    ),
    SemanticTerm(
        "genre_roi",
        ("genre roi", "roi by genre", "genre profitability"),
        "Genre ROI = median ROI per genre; see mv_genre_roi.",
        "Genre ROI means the typical return for each genre.",
    ),
)


@dataclass
class SemanticMatch:
    term: SemanticTerm
    phrase: str

    @property
    def assumption(self) -> str:
        return f'Interpreted "{self.phrase}" as: {self.term.plain}'


@dataclass
class SemanticNormalization:
    """Result of scanning a question against the glossary."""

    question: str
    matches: list[SemanticMatch] = field(default_factory=list)

    @property
    def assumptions(self) -> list[str]:
        # De-duplicate while preserving order (a term may match once).
        seen: set[str] = set()
        out: list[str] = []
        for match in self.matches:
            if match.term.key in seen:
                continue
            seen.add(match.term.key)
            out.append(match.assumption)
        return out

    @property
    def definitions(self) -> list[str]:
        return [match.term.definition for match in self.matches]

    def render(self) -> str:
        """Block injected into the generation prompt."""
        if not self.definitions:
            return ""
        lines = ["Business term definitions (apply these literally):"]
        lines.extend(f"- {definition}" for definition in self.definitions)
        return "\n".join(lines)


_WORD_BOUNDARY = r"(?<![\w-]){phrase}(?![\w-])"


def normalize_question(question: str) -> SemanticNormalization:
    """Find glossary terms in the question (longest phrase wins per term)."""
    lowered = question.lower()
    matches: list[SemanticMatch] = []
    for term in GLOSSARY:
        for phrase in sorted(term.phrases, key=len, reverse=True):
            pattern = _WORD_BOUNDARY.format(phrase=re.escape(phrase))
            if re.search(pattern, lowered):
                matches.append(SemanticMatch(term=term, phrase=phrase))
                break
    return SemanticNormalization(question=question, matches=matches)
