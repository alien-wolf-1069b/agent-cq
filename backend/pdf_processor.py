"""
PDF Processor for the Construction Document Intelligence System.

Extracts text blocks and images from PDF files using PyMuPDF (fitz).
For pages with no extractable text and no embedded images, the full page
is rendered as a PNG image chunk.
"""

from __future__ import annotations

from pathlib import Path

import fitz  # PyMuPDF

from models import ExtractionResult, ExtractedImage, ExtractedTextBlock


class PDFExtractionError(Exception):
    """Raised when a PDF file cannot be read or processed."""

    def __init__(self, message: str, filename: str | None = None) -> None:
        super().__init__(message)
        self.filename = filename


def extract_pdf(file_path: Path, document_id: str) -> ExtractionResult:
    """Extract all text blocks and images from a PDF file.

    Args:
        file_path: Path to the PDF file on disk.
        document_id: Unique identifier for the document.

    Returns:
        ExtractionResult containing all extracted text blocks and images.

    Raises:
        PDFExtractionError: If the file is corrupt, unreadable, or a fitz
            error occurs during processing.
    """
    try:
        doc = fitz.open(str(file_path))
    except Exception as exc:
        raise PDFExtractionError(
            f"Failed to open PDF: {exc}", filename=file_path.name
        ) from exc

    try:
        text_blocks: list[ExtractedTextBlock] = []
        images: list[ExtractedImage] = []

        for page_index in range(len(doc)):
            page_number = page_index + 1  # 1-indexed
            page = doc[page_index]

            # --- Extract text blocks ---
            page_text_blocks: list[ExtractedTextBlock] = []
            try:
                raw_blocks = page.get_text("blocks")
            except Exception as exc:
                raise PDFExtractionError(
                    f"Failed to extract text from page {page_number}: {exc}",
                    filename=file_path.name,
                ) from exc

            for block in raw_blocks:
                # block tuple: (x0, y0, x1, y1, text, block_no, block_type)
                x0, y0, x1, y1, text, _block_no, block_type = block
                if block_type == 0 and text.strip():  # 0 = text block
                    page_text_blocks.append(
                        ExtractedTextBlock(
                            page_number=page_number,
                            text=text,
                            bbox=(x0, y0, x1, y1),
                        )
                    )

            text_blocks.extend(page_text_blocks)

            # --- Extract embedded images ---
            page_images: list[ExtractedImage] = []
            try:
                image_list = page.get_images(full=True)
            except Exception as exc:
                raise PDFExtractionError(
                    f"Failed to get image list from page {page_number}: {exc}",
                    filename=file_path.name,
                ) from exc

            for image_index, img_info in enumerate(image_list):
                xref = img_info[0]
                try:
                    image_data = doc.extract_image(xref)
                    image_bytes = image_data["image"]
                    # Convert to PNG if not already PNG
                    if image_data.get("ext", "png").lower() != "png":
                        # Re-encode as PNG via a fitz Pixmap
                        pix = fitz.Pixmap(image_bytes)
                        if pix.alpha:
                            pix = fitz.Pixmap(fitz.csRGB, pix)
                        image_bytes = pix.tobytes("png")
                except Exception as exc:
                    raise PDFExtractionError(
                        f"Failed to extract image (xref={xref}) from page {page_number}: {exc}",
                        filename=file_path.name,
                    ) from exc

                # Attempt to find the bounding box of this image on the page
                bbox: tuple[float, float, float, float] | None = None
                try:
                    for img_block in page.get_text("rawdict")["blocks"]:
                        if img_block.get("type") == 1:  # image block
                            if img_block.get("xref") == xref:
                                b = img_block["bbox"]
                                bbox = (b[0], b[1], b[2], b[3])
                                break
                except Exception:
                    # bbox is optional; swallow errors here
                    bbox = None

                page_images.append(
                    ExtractedImage(
                        page_number=page_number,
                        image_index=image_index,
                        image_bytes=image_bytes,
                        bbox=bbox,
                    )
                )

            images.extend(page_images)

            # --- Fallback: render image-only pages ---
            if not page_text_blocks and not page_images:
                try:
                    png_bytes = page.get_pixmap(dpi=150).tobytes("png")
                except Exception as exc:
                    raise PDFExtractionError(
                        f"Failed to render page {page_number} as image: {exc}",
                        filename=file_path.name,
                    ) from exc

                images.append(
                    ExtractedImage(
                        page_number=page_number,
                        image_index=0,
                        image_bytes=png_bytes,
                        bbox=None,
                    )
                )

        return ExtractionResult(
            document_id=document_id,
            filename=file_path.name,
            page_count=len(doc),
            text_blocks=text_blocks,
            images=images,
        )

    except PDFExtractionError:
        raise
    except Exception as exc:
        raise PDFExtractionError(
            f"Unexpected error processing PDF: {exc}", filename=file_path.name
        ) from exc
    finally:
        doc.close()
