from __future__ import annotations

from fastapi import Request

from app.agents.incident_agent import IncidentAgent
from app.services.evaluation import EvaluationService


def get_agent(request: Request) -> IncidentAgent:
    return request.app.state.agent


def get_evaluation_service(request: Request) -> EvaluationService:
    return request.app.state.evaluation
