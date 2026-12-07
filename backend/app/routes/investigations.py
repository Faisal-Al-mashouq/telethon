"""L1's investigation of a case, for the review console: the tool calls it made and its verdict.

Read-only: L1 proposes, the reviewer decides with the usual commands. The case's own verdict (the
one the console approves) never changes here.
"""

from typing import Annotated

from fastapi import APIRouter, Body, HTTPException, Request

from app.l1.agent import Investigation, L1Settings
from app.l1.runs import InvestigationRuns

router = APIRouter(prefix="/api/cases", tags=["l1"])


def _runs(request: Request) -> InvestigationRuns:
    return request.app.state.l1_runs


@router.get("/{case_id}/investigation", response_model_exclude_none=True)
async def investigation(case_id: str, request: Request) -> Investigation:
    """The case's investigation so far, started on first read. Poll it while `status` is running."""
    inv = await _runs(request).ensure(case_id)
    if inv is None:
        raise HTTPException(404, f"No case {case_id}")
    return inv


@router.post("/{case_id}/investigation", response_model_exclude_none=True)
async def investigate_again(
    case_id: str, request: Request, settings: Annotated[L1Settings | None, Body()] = None
) -> Investigation:
    """Runs L1 on the case again, with the model when one is configured."""
    inv = await _runs(request).restart(case_id, settings or L1Settings())
    if inv is None:
        raise HTTPException(404, f"No case {case_id}")
    return inv
