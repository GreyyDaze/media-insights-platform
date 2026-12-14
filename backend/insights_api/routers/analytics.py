"""Analytical endpoints backed by the materialized views.

Reads are served through :func:`query_view` (parameterized, whitelisted) and
cached per request path + query parameters.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import Engine

from ..cache import cache_key
from ..deps import get_engine
from ..schemas import CoverageResponse, DataSet, OverviewResponse
from ..services import get_coverage, get_overview, get_view

router = APIRouter(tags=["analytics"])


def _cached(request: Request, params: dict[str, Any], producer: Any) -> tuple[Any, bool]:
    cache = request.app.state.cache
    settings = request.app.state.settings
    key = cache_key(request.url.path, params)
    try:
        hit = cache.get(key)
    except Exception:  # cache is an optimization: a Redis blip must not 500
        hit = None
    if hit is not None:
        return hit, True
    value = producer()
    try:
        cache.set(key, value, settings.cache_ttl_seconds)
    except Exception:
        pass
    return value, False


def _view_response(
    request: Request,
    engine: Engine,
    name: str,
    filters: dict[str, Any] | None = None,
    ranges: dict[str, tuple[Any | None, Any | None]] | None = None,
    limit: int | None = None,
    order_by: str | None = None,
) -> DataSet:
    clean = {key: value for key, value in (filters or {}).items() if value not in (None, [], ())}
    clean_ranges = {
        key: bounds
        for key, bounds in (ranges or {}).items()
        if bounds and any(bound is not None for bound in bounds)
    }
    params = {"view": name, **clean, "ranges": clean_ranges, "limit": limit, "order_by": order_by}
    data, cached = _cached(
        request,
        params,
        lambda: get_view(
            engine,
            name,
            filters=clean or None,
            ranges=clean_ranges or None,
            limit=limit,
            order_by=order_by,
        ),
    )
    return DataSet(**data, cached=cached)


@router.get("/coverage", response_model=CoverageResponse)
def coverage(request: Request, engine: Engine = Depends(get_engine)) -> CoverageResponse:
    data, _ = _cached(request, {}, lambda: get_coverage(engine))
    return CoverageResponse(**data)


@router.get("/overview", response_model=OverviewResponse)
def overview(
    request: Request,
    genre: list[str] | None = Query(default=None),
    year_from: int | None = Query(default=None, ge=1800, le=2100),
    year_to: int | None = Query(default=None, ge=1800, le=2100),
    engine: Engine = Depends(get_engine),
) -> OverviewResponse:
    params = {"genre": sorted(genre) if genre else None, "year_from": year_from, "year_to": year_to}
    data, _ = _cached(
        request,
        params,
        lambda: get_overview(
            engine,
            year_from=year_from,
            year_to=year_to,
            genres=sorted(genre) if genre else None,
        ),
    )
    return OverviewResponse(**data)


@router.get("/overview/budget-cohorts", response_model=DataSet)
def budget_cohorts(request: Request, engine: Engine = Depends(get_engine)) -> DataSet:
    return _view_response(request, engine, "mv_budget_cohorts")


@router.get("/overview/franchise-vs-standalone", response_model=DataSet)
def franchise_vs_standalone(request: Request, engine: Engine = Depends(get_engine)) -> DataSet:
    return _view_response(request, engine, "mv_franchise_vs_standalone")


@router.get("/trends/genre-roi", response_model=DataSet)
def genre_roi(
    request: Request,
    genre: list[str] | None = Query(default=None, description="Repeat for multiple genres"),
    year_from: int | None = Query(default=None, ge=1800, le=2100),
    year_to: int | None = Query(default=None, ge=1800, le=2100),
    limit: int | None = Query(default=None, ge=1, le=1000),
    engine: Engine = Depends(get_engine),
) -> DataSet:
    return _view_response(
        request,
        engine,
        "mv_genre_roi",
        filters={"genre": genre},
        ranges={"release_year": (year_from, year_to)},
        limit=limit,
    )


@router.get("/trends/revenue-growth", response_model=DataSet)
def revenue_growth(
    request: Request,
    genre: list[str] | None = Query(default=None),
    limit: int | None = Query(default=None, ge=1, le=5000),
    engine: Engine = Depends(get_engine),
) -> DataSet:
    return _view_response(
        request, engine, "mv_revenue_growth", filters={"genre": genre}, limit=limit
    )


@router.get("/trends/market-share", response_model=DataSet)
def market_share(
    request: Request,
    genre: list[str] | None = Query(default=None),
    year_from: int | None = Query(default=None, ge=1800, le=2100),
    year_to: int | None = Query(default=None, ge=1800, le=2100),
    engine: Engine = Depends(get_engine),
) -> DataSet:
    return _view_response(
        request,
        engine,
        "mv_market_share",
        filters={"genre": genre},
        ranges={"year": (year_from, year_to)},
    )


@router.get("/trends/seasonal", response_model=DataSet)
def seasonal(
    request: Request,
    month: int | None = Query(default=None, ge=1, le=12),
    engine: Engine = Depends(get_engine),
) -> DataSet:
    return _view_response(request, engine, "mv_seasonal", filters={"month": month})


@router.get("/top-items/titles", response_model=DataSet)
def top_titles(
    request: Request,
    genre: list[str] | None = Query(default=None),
    year_from: int | None = Query(default=None, ge=1800, le=2100),
    year_to: int | None = Query(default=None, ge=1800, le=2100),
    limit: int | None = Query(default=100, ge=1, le=500),
    engine: Engine = Depends(get_engine),
) -> DataSet:
    return _view_response(
        request,
        engine,
        "mv_top_titles",
        filters={"genre": genre},
        ranges={"release_year": (year_from, year_to)},
        limit=limit,
    )


@router.get("/drill-down/director", response_model=DataSet)
def director(
    request: Request,
    name: str = Query(min_length=1, description="Director name"),
    limit: int | None = Query(default=None, ge=1, le=500),
    engine: Engine = Depends(get_engine),
) -> DataSet:
    return _view_response(
        request, engine, "mv_director_trajectory", filters={"director": name}, limit=limit
    )
