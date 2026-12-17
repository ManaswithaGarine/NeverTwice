from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.agents.incident_agent import IncidentAgent
from app.dependencies import get_agent
from app.schemas import (
    MemoryHistoryResponse,
    MemoryRecallRequest,
    MemoryRecallResponse,
    MemoryReflectRequest,
    MemoryReflectResponse,
)

router = APIRouter(prefix="/api/memory", tags=["memory"])


@router.post("/recall", response_model=MemoryRecallResponse)
async def recall_memory(
    payload: MemoryRecallRequest,
    agent: IncidentAgent = Depends(get_agent),
) -> MemoryRecallResponse:
    return await agent.recall_memory(payload)


@router.post("/reflect", response_model=MemoryReflectResponse)
async def reflect_memory(
    payload: MemoryReflectRequest,
    agent: IncidentAgent = Depends(get_agent),
) -> MemoryReflectResponse:
    return await agent.reflect_memory(payload)


@router.get("/history", response_model=MemoryHistoryResponse)
async def memory_history(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    operation: str | None = Query(default=None),
    incident_id: str | None = Query(default=None),
    agent: IncidentAgent = Depends(get_agent),
) -> MemoryHistoryResponse:
    return agent.memory_history(
        limit=limit, offset=offset, operation=operation, incident_id=incident_id
    )
