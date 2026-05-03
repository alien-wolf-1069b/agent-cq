from fastapi import HTTPException

MAX_FILE_SIZE_BYTES = 200 * 1024 * 1024  # 200 MB

def validate_upload(filename: str, size_bytes: int) -> None:
    """
    Validate an uploaded file's name and size.
    
    Raises:
        HTTPException(422): if filename does not end with '.pdf'
        HTTPException(422): if size_bytes exceeds 200 MB
    """
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=422,
            detail="Only PDF files are accepted"
        )
    if size_bytes > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=422,
            detail="File size exceeds the 200 MB limit"
        )
