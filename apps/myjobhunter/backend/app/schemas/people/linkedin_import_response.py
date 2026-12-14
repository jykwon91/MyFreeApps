from pydantic import BaseModel


class LinkedInImportResponse(BaseModel):
    imported: int
    # Lines of the file left out as broken or repeated.
    skipped: int
