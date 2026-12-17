from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.dependencies import get_evaluation_service
from app.schemas import (
    EvaluationCompareRequest,
    EvaluationListResponse,
    EvaluationResult,
    EvaluationScenarioCompareRequest,
    EvaluationScenarioSummary,
)
from app.services.evaluation import EvaluationService

router = APIRouter(prefix="/api/evaluation", tags=["evaluation"])


@router.get("/scenarios", response_model=list[EvaluationScenarioSummary])
async def list_evaluation_scenarios(
    service: EvaluationService = Depends(get_evaluation_service),
) -> list[EvaluationScenarioSummary]:
    return service.list_scenarios()


@router.post(
    "/scenarios/{scenario_id}/compare",
    response_model=EvaluationResult,
    status_code=201,
)
async def compare_held_out_scenario(
    scenario_id: str,
    payload: EvaluationScenarioCompareRequest | None = None,
    service: EvaluationService = Depends(get_evaluation_service),
) -> EvaluationResult:
    return await service.compare_scenario(
        scenario_id,
        include_reflection=payload.include_reflection if payload else False,
    )


@router.post("/compare", response_model=EvaluationResult, status_code=201)
async def compare_evaluation(
    payload: EvaluationCompareRequest,
    service: EvaluationService = Depends(get_evaluation_service),
) -> EvaluationResult:
    return await service.compare(payload)


@router.get("/results", response_model=EvaluationListResponse)
async def list_evaluation_results(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    service: EvaluationService = Depends(get_evaluation_service),
) -> EvaluationListResponse:
    return service.list_results(limit=limit, offset=offset)
