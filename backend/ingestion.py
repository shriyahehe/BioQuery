"""Source ingestion helpers for PMC XML and user-supplied PDF papers.

The returned passages retain stable source locators so later analysis can cite
specific sections/paragraphs or PDF pages instead of inventing citations.
"""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from io import BytesIO
from typing import Any

from fastapi import HTTPException
from pypdf import PdfReader

MAX_PDF_BYTES = 15 * 1024 * 1024
MAX_PDF_PAGES = 100
MAX_SOURCE_CHARS = 150_000


def _clean_text(value: str) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def parse_pmc_xml(xml_text: str, pmcid: str, pmid: str | None = None) -> dict[str, Any]:
    """Parse PMC JATS XML into source-located article paragraphs."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise HTTPException(status_code=502, detail="PMC returned an unreadable full-text record.") from exc

    if pmid is not None:
        article_pmids = {
            (node.text or "").strip()
            for node in root.iter()
            if node.tag.rsplit("}", 1)[-1] == "article-id"
            and node.attrib.get("pub-id-type", "").lower() == "pmid"
            and (node.text or "").strip()
        }
        if pmid not in article_pmids:
            raise HTTPException(
                status_code=502,
                detail="PMC returned an article that cannot be verified against the requested PMID.",
            )

    def text_at(path: str) -> str | None:
        node = root.find(path)
        value = _clean_text("".join(node.itertext())) if node is not None else ""
        return value or None

    title = text_at(".//article-title") or "Untitled article"
    journal = text_at(".//journal-title")
    year = text_at(".//pub-date/year")
    abstract_parts = [
        _clean_text("".join(node.itertext()))
        for node in root.findall(".//abstract/p")
    ]
    abstract = "\n\n".join(part for part in abstract_parts if part) or None

    passages: list[dict[str, str]] = []
    body = root.find(".//body")
    if body is not None:
        def walk(node: ET.Element, headings: list[str]) -> None:
            title_node = node.find("./title")
            current = headings
            if title_node is not None:
                heading = _clean_text("".join(title_node.itertext()))
                if heading:
                    current = [*headings, heading]

            if node.tag.rsplit("}", 1)[-1] == "p":
                content = _clean_text("".join(node.itertext()))
                if content:
                    section = " > ".join(current) if current else "Main text"
                    passages.append({
                        "passage_id": f"{pmcid}-P{len(passages) + 1}",
                        "section": section,
                        "text": content,
                    })
                return

            for child in list(node):
                tag = child.tag.rsplit("}", 1)[-1].lower()
                if tag in {"ref-list", "fig", "table-wrap", "supplementary-material"}:
                    continue
                walk(child, current)

        walk(body, [])

    total_chars = 0
    bounded_passages = []
    for passage in passages:
        remaining = MAX_SOURCE_CHARS - total_chars
        if remaining <= 0:
            break
        text = passage["text"][:remaining]
        bounded_passages.append({**passage, "text": text})
        total_chars += len(text)

    if not bounded_passages:
        raise HTTPException(
            status_code=422,
            detail="This PMC record does not expose extractable article body text.",
        )

    return {
        "source_type": "pmc_full_text",
        "source_id": pmcid,
        "pmid": pmid,
        "pmcid": pmcid,
        "title": title,
        "journal": journal,
        "publication_year": year,
        "abstract": abstract,
        "passages": bounded_passages,
        "passage_count": len(bounded_passages),
        "truncated": total_chars >= MAX_SOURCE_CHARS,
        "source_url": f"https://pmc.ncbi.nlm.nih.gov/articles/{pmcid}/",
    }


def parse_pdf_bytes(data: bytes, filename: str) -> dict[str, Any]:
    """Extract text from a bounded PDF and retain page-level source locators."""
    if not data:
        raise HTTPException(status_code=400, detail="The uploaded PDF is empty.")
    if len(data) > MAX_PDF_BYTES:
        raise HTTPException(status_code=413, detail="PDF uploads must be 15 MB or smaller.")
    if not data.startswith(b"%PDF-"):
        raise HTTPException(status_code=415, detail="Upload a valid PDF file.")

    try:
        reader = PdfReader(BytesIO(data), strict=False)
        if reader.is_encrypted:
            raise HTTPException(status_code=422, detail="Password-protected PDFs are not supported.")
        if len(reader.pages) > MAX_PDF_PAGES:
            raise HTTPException(status_code=413, detail="PDF uploads are limited to 100 pages.")

        passages = []
        total_chars = 0
        for page_number, page in enumerate(reader.pages, start=1):
            text = _clean_text(page.extract_text() or "")
            if not text:
                continue
            remaining = MAX_SOURCE_CHARS - total_chars
            if remaining <= 0:
                break
            text = text[:remaining]
            passages.append({
                "passage_id": f"PDF-P{page_number}",
                "section": f"Page {page_number}",
                "page": page_number,
                "text": text,
            })
            total_chars += len(text)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=422, detail="The PDF could not be read. Try a text-based PDF.") from exc

    if not passages:
        raise HTTPException(
            status_code=422,
            detail="No selectable text was found. Scanned PDFs need OCR before BioQuery can analyse them.",
        )

    safe_name = filename.rsplit("/", 1)[-1].rsplit("\\", 1)[-1][:180]
    return {
        "source_type": "uploaded_pdf",
        "source_id": None,
        "filename": safe_name or "uploaded-paper.pdf",
        "title": safe_name or "Uploaded paper",
        "passages": passages,
        "passage_count": len(passages),
        "truncated": total_chars >= MAX_SOURCE_CHARS,
    }
