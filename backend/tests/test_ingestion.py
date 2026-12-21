import sys
from pathlib import Path

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main
import ingestion

client = TestClient(main.app)


def response(*, json_data=None, text=""):
    request = httpx.Request("GET", "https://example.test")
    if json_data is not None:
        return httpx.Response(200, json=json_data, request=request)
    return httpx.Response(200, text=text, request=request)


def test_pmc_xml_extracts_section_and_paragraph_locators():
    xml = """<article><front><article-meta>
      <article-id pub-id-type="pmid">98765</article-id>
      <title-group><article-title>Example study</article-title></title-group>
      <pub-date><year>2024</year></pub-date>
      <abstract><p>Study abstract.</p></abstract>
    </article-meta></front><body>
      <sec><title>Methods</title><p>Cells were cultured.</p>
        <sec><title>Sequencing</title><p>RNA was sequenced.</p></sec>
      </sec>
      <sec><title>Results</title><p>Expression increased.</p></sec>
    </body></article>"""

    result = ingestion.parse_pmc_xml(xml, "PMC12345", "98765")

    assert result["source_type"] == "pmc_full_text"
    assert result["pmcid"] == "PMC12345"
    assert result["pmid"] == "98765"
    assert result["title"] == "Example study"
    assert result["abstract"] == "Study abstract."
    assert result["passages"][0]["section"] == "Methods"
    assert result["passages"][1]["section"] == "Methods > Sequencing"
    assert result["passages"][1]["passage_id"] == "PMC12345-P2"


def test_pmc_xml_rejects_records_without_body_text():
    with pytest.raises(HTTPException) as exc:
        ingestion.parse_pmc_xml("<article><body /></article>", "PMC123")
    assert exc.value.status_code == 422


def test_pdf_extraction_preserves_page_numbers(monkeypatch):
    class FakePage:
        def __init__(self, text):
            self.text = text

        def extract_text(self):
            return self.text

    class FakeReader:
        is_encrypted = False
        pages = [FakePage("Introduction text"), FakePage("Results text")]

    monkeypatch.setattr(ingestion, "PdfReader", lambda *_args, **_kwargs: FakeReader())
    result = ingestion.parse_pdf_bytes(b"%PDF-1.7 fake bytes", "paper.pdf")

    assert result["source_type"] == "uploaded_pdf"
    assert result["passage_count"] == 2
    assert result["passages"][0]["section"] == "Page 1"
    assert result["passages"][1]["page"] == 2


def test_pdf_rejects_non_pdf_upload():
    with pytest.raises(HTTPException) as exc:
        ingestion.parse_pdf_bytes(b"not a pdf", "paper.pdf")
    assert exc.value.status_code == 415


def test_pdf_rejects_scanned_or_empty_text(monkeypatch):
    class FakePage:
        def extract_text(self):
            return ""

    class FakeReader:
        is_encrypted = False
        pages = [FakePage()]

    monkeypatch.setattr(ingestion, "PdfReader", lambda *_args, **_kwargs: FakeReader())
    with pytest.raises(HTTPException) as exc:
        ingestion.parse_pdf_bytes(b"%PDF-1.7 fake bytes", "scan.pdf")
    assert exc.value.status_code == 422


def test_pmc_full_text_endpoint_resolves_pmid_and_fetches_xml(monkeypatch):
    calls = []

    async def fake_pubmed_get(endpoint, params, attempts=3):
        calls.append((endpoint, params))
        if endpoint == "elink.fcgi":
            return response(json_data={"linksets": [{
                "linksetdbs": [{"linkname": "pubmed_pmc", "dbto": "pmc", "links": ["12345"]}]
            }]})
        return response(text="""<article><front><article-meta>
            <article-id pub-id-type="pmid">98765</article-id></article-meta></front>
            <body><sec><title>Results</title><p>Evidence passage.</p></sec></body></article>""")

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)
    result = client.get("/api/pubmed/full-text/98765")

    assert result.status_code == 200
    assert result.json()["pmcid"] == "PMC12345"
    assert result.json()["passages"][0]["text"] == "Evidence passage."
    assert [call[0] for call in calls] == ["elink.fcgi", "efetch.fcgi"]


def test_pmc_full_text_endpoint_reports_unavailable_article(monkeypatch):
    async def fake_pubmed_get(endpoint, params, attempts=3):
        return response(json_data={"linksets": []})

    monkeypatch.setattr(main, "pubmed_get", fake_pubmed_get)
    result = client.get("/api/pubmed/full-text/98765")

    assert result.status_code == 404
    assert "uploading the paper PDF" in result.json()["error"]


def test_pdf_upload_endpoint_extracts_text(monkeypatch):
    monkeypatch.setitem(
        main.app.dependency_overrides,
        main.require_authenticated_user,
        lambda: {"id": "test-user"},
    )

    class FakePage:
        def extract_text(self):
            return "Uploaded evidence passage."

    class FakeReader:
        is_encrypted = False
        pages = [FakePage()]

    monkeypatch.setattr(ingestion, "PdfReader", lambda *_args, **_kwargs: FakeReader())
    result = client.post(
        "/api/papers/upload-pdf",
        files={"file": ("paper.pdf", b"%PDF-1.7 fake bytes", "application/pdf")},
    )

    assert result.status_code == 200
    assert result.json()["source_type"] == "uploaded_pdf"
    assert result.json()["passages"][0]["page"] == 1
