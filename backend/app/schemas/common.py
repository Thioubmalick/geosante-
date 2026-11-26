from pydantic import BaseModel, Field


class Page[T](BaseModel):
    items: list[T]
    total: int = Field(description="Nombre total de résultats correspondant aux filtres")
    limit: int
    offset: int


class ErrorResponse(BaseModel):
    detail: str
