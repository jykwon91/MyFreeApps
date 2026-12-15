"""Checks the runner's contract posts against the API's own schema for POST /wow/sim-export/results.

    PYTHONPATH=../backend uv run --frozen --project ../backend \
        python tests/contract/validate_contract_submissions.py <file>

Run from apps/mygamingassistant/sim on the file writeContractSubmissions.ts wrote. The posts are made
up, so their errors are printed whole.
"""
import json
import sys
from pathlib import Path

from app.schemas.wow.sim_results.sim_member_submission import SimMemberSubmission
from pydantic import ValidationError


def main(path: str) -> int:
    posts = json.loads(Path(path).read_text(encoding="utf-8"))
    refused = 0
    for post in posts:
        try:
            SimMemberSubmission.model_validate(post)
        except ValidationError as error:
            refused += 1
            print(f"{post['slug']}: {error}")
    planned = sum(post["plan"] is not None for post in posts)
    results = sum(len(post["plan"]["results"]) for post in posts if post["plan"] is not None)
    print(f"{len(posts)} posts ({planned} with a plan, {results} results): {refused} refused")
    # A post with no plan checks nothing about plans: every preset must give one.
    return 1 if refused or planned < len(posts) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
