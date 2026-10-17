"""Few-shot question -> SQL examples used by the retriever.

These are the *style guide* the model retrieves alongside the schema. They are
metadata (question + the SQL that answers it), never raw rows, so the retrieval
index stays tiny and free. Each example only references allow-listed objects.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Example:
    question: str
    sql: str


EXAMPLES: tuple[Example, ...] = (
    Example(
        "Which genres have the best ROI?",
        "SELECT genre, release_year, median_roi FROM mv_genre_roi "
        "ORDER BY median_roi DESC NULLS LAST LIMIT 10",
    ),
    Example(
        "Show median ROI by genre in the 2010s.",
        "SELECT genre, median_roi FROM mv_genre_roi "
        "WHERE release_year BETWEEN 2010 AND 2019 ORDER BY median_roi DESC NULLS LAST LIMIT 10",
    ),
    Example(
        "What is the revenue seasonality by month?",
        "SELECT month, releases, total_revenue, avg_roi FROM mv_seasonal ORDER BY month",
    ),
    Example(
        "Which months release the most films?",
        "SELECT month, releases FROM mv_seasonal ORDER BY releases DESC LIMIT 3",
    ),
    Example(
        "How does genre market share change over time?",
        "SELECT year, genre, market_share_pct FROM mv_market_share "
        "ORDER BY year, market_share_pct DESC LIMIT 100",
    ),
    Example(
        "What share of 2015 releases was Drama?",
        "SELECT genre, market_share_pct FROM mv_market_share WHERE year = 2015 "
        "ORDER BY market_share_pct DESC LIMIT 10",
    ),
    Example(
        "Franchise vs standalone performance",
        "SELECT segment, titles, avg_rating, avg_roi FROM mv_franchise_vs_standalone "
        "ORDER BY segment",
    ),
    Example(
        "How do budget cohorts differ in efficiency?",
        "SELECT budget_quartile, titles, avg_roi FROM mv_budget_cohorts "
        "ORDER BY budget_quartile",
    ),
    Example(
        "What is the month-over-month revenue growth by genre?",
        "SELECT genre, month, mom_growth_pct FROM mv_revenue_growth "
        "ORDER BY mom_growth_pct DESC NULLS LAST LIMIT 20",
    ),
    Example(
        "Which genres are growing fastest?",
        "SELECT genre, AVG(mom_growth_pct) AS avg_growth FROM mv_revenue_growth "
        "GROUP BY genre ORDER BY avg_growth DESC NULLS LAST LIMIT 10",
    ),
    Example(
        "Top rated titles above a vote threshold",
        "SELECT title, genre, release_year, rating, vote_count FROM mv_top_titles "
        "ORDER BY global_rank LIMIT 10",
    ),
    Example(
        "Best rated movies overall",
        "SELECT title, release_year, rating, vote_count FROM titles "
        "WHERE vote_count >= 500 ORDER BY rating DESC, vote_count DESC LIMIT 10",
    ),
    Example(
        "Most popular titles by votes",
        "SELECT title, release_year, rating, vote_count FROM titles "
        "ORDER BY vote_count DESC LIMIT 10",
    ),
    Example(
        "Highest grossing movies",
        "SELECT title, release_year, revenue FROM titles "
        "ORDER BY revenue DESC NULLS LAST LIMIT 10",
    ),
    Example(
        "Show a director's career trajectory",
        "SELECT director, film_index, release_year, rating, career_avg_rating "
        "FROM mv_director_trajectory ORDER BY director, film_index LIMIT 50",
    ),
    Example(
        "Which directors have the highest average ratings?",
        "SELECT director, MAX(career_avg_rating) AS avg_rating FROM mv_director_trajectory "
        "GROUP BY director ORDER BY avg_rating DESC NULLS LAST LIMIT 10",
    ),
    Example(
        "Low-budget movies with the best ROI",
        "SELECT title, budget, revenue FROM titles "
        "WHERE budget > 0 AND budget < 10000000 "
        "ORDER BY revenue / NULLIF(budget, 0) DESC LIMIT 10",
    ),
    Example(
        "How many blockbusters per year?",
        "SELECT release_year, COUNT(*) AS blockbusters FROM titles "
        "WHERE revenue >= 100000000 GROUP BY release_year ORDER BY release_year",
    ),
    Example(
        "Total revenue and average rating by genre",
        "SELECT g.name AS genre, COUNT(*) AS titles, AVG(t.rating) AS avg_rating, "
        "SUM(t.revenue) AS total_revenue FROM titles t "
        "JOIN title_genres tg ON tg.title_id = t.title_id "
        "JOIN genres g ON g.genre_id = tg.genre_id "
        "GROUP BY g.name ORDER BY total_revenue DESC NULLS LAST LIMIT 20",
    ),
    Example(
        "Average runtime by release year for the last 5 years",
        "SELECT release_year, AVG(runtime) AS avg_runtime, COUNT(*) AS titles FROM titles "
        "WHERE runtime > 0 GROUP BY release_year ORDER BY release_year DESC LIMIT 5",
    ),
)
