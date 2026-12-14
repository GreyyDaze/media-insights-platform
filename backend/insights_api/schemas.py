"""Pydantic request/response models for the API."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    version: str
    database: bool
    cache: str


class DataSet(BaseModel):
    """Generic tabular payload used by the analytical endpoints."""

    columns: list[str]
    rows: list[list[Any]]
    row_count: int
    cached: bool = False


class OverviewResponse(BaseModel):
    total_titles: int
    titles_with_revenue: int = 0
    total_genres: int
    total_revenue: float
    avg_rating: float | None
    avg_roi: float | None
    roi_sample: int = 0
    top_genre: str | None
    latest_release_year: int | None = None


class CoverageResponse(BaseModel):
    min_year: int | None = None
    max_year: int | None = None


class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)


class AskResponse(BaseModel):
    question: str
    sql: str | None
    columns: list[str] = Field(default_factory=list)
    rows: list[list[Any]] = Field(default_factory=list)
    row_count: int = 0
    summary: str
    confidence: str
    assumptions: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    rejected: bool = False
    reason: str | None = None
    source: str = "postgres"


class ErrorResponse(BaseModel):
    detail: str
