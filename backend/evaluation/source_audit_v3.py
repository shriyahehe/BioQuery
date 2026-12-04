from __future__ import annotations

import json
import re
import time
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from difflib import SequenceMatcher
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATASET_PATH = ROOT / "evaluation/dataset/real_paper_cases.json"
SOURCES_PATH = ROOT / "evaluation/dataset/real_paper_sources.json"
CACHE_DIR = ROOT / "evaluation/cache/source_audit"
REPORT_DIR = ROOT / "evaluation/results"

TARGET_CASES = {
    "REAL-012", "REAL-013", "REAL-014", "REAL-015",
    "REAL-016", "REAL-017", "REAL-018", "REAL-019",
}
RETRIES = 3
TIMEOUT = 45
AUDIT_VERSION = "3.0"


def normalize(text: str) -> str:
    """Normalize typography and whitespace without discarding numeric meaning."""
    replacements = {
        "\u00a0": " ", "\u2010": "-", "\u2011": "-", "\u2012": "-",
        "\u2013": "-", "\u2014": "-", "\u2212": "-", "\u00ad": "",
        "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
        "\ufeff": "",
    }
    for old, new in replacements.items():
        text = text.replace(old, new)
    text = text.casefold()
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"[^\w.%+-]", "", text)
    return text


def split_sentences(text: str) -> list[str]:
    """Conservative sentence splitting; table fragments are retained separately."""
    pieces = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", text)
    return [piece.strip() for piece in pieces if len(piece.strip()) >= 20]


def numeric_tokens(text: str) -> list[str]:
    """Extract numeric strings for locating candidate evidence, never verification."""
    return re.findall(
        r"(?<!\w)[+-]?\d+(?:\.\d+)?%?(?:\s*[-–]\s*[+-]?\d+(?:\.\d+)?%?)?",
        text,
    )


def request_url(url: str, accept: str = "application/json, application/xml") -> bytes:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "BioQuery-EIE-SourceAudit/3.0",
            "Accept": accept,
        },
    )
    last_error = None
    for attempt in range(RETRIES):
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
                if response.status != 200:
                    raise RuntimeError(f"HTTP {response.status}")
                return response.read()
        except urllib.error.HTTPError as exc:
            last_error = f"HTTP {exc.code}: {exc.reason}"
            if exc.code not in {429, 500, 502, 503, 504}:
                break
        except Exception as exc:
            last_error = str(exc)
        if attempt < RETRIES - 1:
            delay = 2 ** attempt
            print(f"    Retry {attempt + 1}/{RETRIES - 1} in {delay}s")
            time.sleep(delay)
    raise RuntimeError(last_error or "Unknown network error")


def extract_bioc_text(data: dict | list) -> str:
    """Extract BioC passage text, including nested document responses."""
    texts: list[str] = []

    def walk(node: Any) -> None:
        if isinstance(node, list):
            for item in node:
                walk(item)
        elif isinstance(node, dict):
            passages = node.get("passages")
            if isinstance(passages, list):
                for passage in passages:
                    if isinstance(passage, dict):
                        value = passage.get("text", "")
                        if isinstance(value, str) and value.strip():
                            texts.append(value.strip())
            for key, value in node.items():
                if key != "passages":
                    walk(value)

    walk(data)
    if not texts:
        raise ValueError("BioC response contained no passage text.")
    return "\n".join(texts)


def extract_pmc_html_text(html: str) -> str:
    """Extract article body text, preserving table headings and cell order."""

    class ArticleParser(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.in_body = False
            self.section_depth = 0
            self.skip_depth = 0
            self.parts: list[str] = []
            self.table_depth = 0
            self.table_rows: list[str] = []
            self.current_row: list[str] = []
            self.tables: list[str] = []

        def handle_starttag(self, tag, attrs):
            attrs_dict = dict(attrs)
            classes = set((attrs_dict.get("class") or "").split())

            if not self.in_body:
                if tag == "section" and {"body", "main-article-body"}.issubset(classes):
                    self.in_body = True
                    self.section_depth = 1
                return

            if tag == "section":
                self.section_depth += 1
            if tag in {"script", "style", "noscript"}:
                self.skip_depth += 1
            if self.skip_depth:
                return
            if tag == "table":
                self.table_depth += 1
                if self.table_depth == 1:
                    self.table_rows = []
            elif self.table_depth and tag == "tr":
                self.current_row = []
            elif self.table_depth and tag in {"td", "th"}:
                self.current_row.append(" ")

        def handle_endtag(self, tag):
            if not self.in_body:
                return
            if tag in {"script", "style", "noscript"} and self.skip_depth:
                self.skip_depth -= 1
            if self.skip_depth:
                return
            if self.table_depth and tag == "tr":
                row = " | ".join(part.strip() for part in self.current_row if part.strip())
                if row:
                    self.table_rows.append(row)
                self.current_row = []
            elif tag == "table" and self.table_depth:
                self.table_depth -= 1
                if self.table_depth == 0 and self.table_rows:
                    self.tables.append("TABLE: " + " || ".join(self.table_rows))
                    self.table_rows = []
            if tag == "section" and self.section_depth:
                self.section_depth -= 1

        def handle_data(self, data):
            if not self.in_body or self.skip_depth or not data.strip():
                return
            value = data.strip()
            self.parts.append(value)
            if self.table_depth:
                self.current_row.append(value)

    parser = ArticleParser()
    parser.feed(html)
    parser.close()

    if not parser.in_body:
        raise ValueError("PMC HTML did not contain section.body.main-article-body.")

    body = re.sub(r"\s+", " ", " ".join(parser.parts)).strip()
    table_text = "\n".join(parser.tables)
    text = body + ("\n" + table_text if table_text else "")

    if len(body) < 5000:
        raise ValueError(f"PMC article extraction suspiciously short: {len(body)} characters.")
    return text


def _metadata_path(pmcid: str) -> Path:
    return CACHE_DIR / f"{pmcid}.metadata.json"


def fetch_paper(pmcid: str) -> tuple[str | None, str | None, str | None]:
    """
    Retrieve via Europe PMC XML, NCBI BioC, then PMC HTML.
    Cache metadata records the original route. Legacy caches are labelled unknown.
    """
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_path = CACHE_DIR / f"{pmcid}.txt"
    metadata_path = _metadata_path(pmcid)

    if cache_path.exists():
        cached = cache_path.read_text(encoding="utf-8")
        if cached.strip():
            method = "legacy_cache_unknown"
            if metadata_path.exists():
                try:
                    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
                    method = metadata.get("retrieval_method", method)
                except (OSError, json.JSONDecodeError):
                    method = "cache_metadata_unreadable"
            return cached, f"cache:{method}", None

    errors: list[str] = []

    def save(text: str, method: str):
        cache_path.write_text(text, encoding="utf-8")
        metadata_path.write_text(
            json.dumps(
                {
                    "pmcid": pmcid,
                    "retrieval_method": method,
                    "retrieved_at": datetime.now(timezone.utc).isoformat(),
                    "text_characters": len(text),
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        return text, method, None

    europe_url = (
        "https://www.ebi.ac.uk/europepmc/webservices/rest/"
        f"{pmcid}/fullTextXML"
    )
    try:
        content = request_url(europe_url)
        root = ET.fromstring(content.decode("utf-8"))
        if root.tag.lower().endswith("article"):
            text = " ".join(
                part.strip() for part in root.itertext() if part and part.strip()
            )
            if len(text) >= 5000:
                return save(text, "europe_pmc_xml")
        raise ValueError("Europe PMC returned unexpected or incomplete XML.")
    except Exception as exc:
        errors.append(f"Europe PMC: {exc}")
        print(f"    Europe PMC unavailable: {exc}")

    bioc_url = (
        "https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/"
        f"pmcoa.cgi/BioC_json/{pmcid}/unicode"
    )
    try:
        content = request_url(bioc_url)
        data = json.loads(content.decode("utf-8"))
        text = extract_bioc_text(data)
        if len(text) < 5000:
            raise ValueError(f"BioC extraction suspiciously short: {len(text)} characters.")
        return save(text, "ncbi_bioc_json")
    except Exception as exc:
        errors.append(f"NCBI BioC: {exc}")
        print(f"    NCBI BioC unavailable: {exc}")

    pmc_url = f"https://pmc.ncbi.nlm.nih.gov/articles/{pmcid}/"
    try:
        content = request_url(pmc_url, accept="text/html,application/xhtml+xml")
        html = content.decode("utf-8", errors="replace")
        text = extract_pmc_html_text(html)
        print(f"    Retrieved through PMC HTML: {len(text)} characters.")
        return save(text, "pmc_html")
    except Exception as exc:
        errors.append(f"PMC HTML: {exc}")

    return None, None, "; ".join(errors)


def best_sentence_matches(passage: str, paper_text: str, limit: int = 3) -> list[dict]:
    source_sentences = split_sentences(paper_text)
    results = []
    for passage_sentence in split_sentences(passage) or [passage.strip()]:
        target = normalize(passage_sentence)
        ranked = []
        for source_sentence in source_sentences:
            candidate = normalize(source_sentence)
            if not candidate:
                continue
            score = 1.0 if target and (target in candidate or candidate in target) else (
                SequenceMatcher(None, target, candidate).ratio()
            )
            ranked.append((score, source_sentence))
        ranked.sort(key=lambda item: item[0], reverse=True)
        results.append(
            {
                "passage_sentence": passage_sentence,
                "candidates": [
                    {"similarity": round(score, 3), "source_text": sentence[:1200]}
                    for score, sentence in ranked[:limit]
                ],
            }
        )
    return results


def passage_match(passage: str, paper_text: str) -> dict:
    """
    Return exact matches or diagnostic leads.
    Non-exact matches are never marked as semantically verified.
    """
    normalized_passage = normalize(passage)
    normalized_paper = normalize(paper_text)

    if normalized_passage and normalized_passage in normalized_paper:
        return {
            "status": "exact_match_after_normalization",
            "matched": True,
            "verification_level": "textual_exact",
            "manual_review_required": False,
        }

    passage_sentences = split_sentences(passage)
    source_sentences = [normalize(s) for s in split_sentences(paper_text)]
    sentence_details = []
    for sentence in passage_sentences:
        target = normalize(sentence)
        exact = bool(target) and any(
            target in source or source in target for source in source_sentences if source
        )
        sentence_details.append(
            {"sentence": sentence, "exact_sentence_match": exact}
        )

    exact_sentence_count = sum(item["exact_sentence_match"] for item in sentence_details)
    p_numbers = set(numeric_tokens(passage))
    s_numbers = set(numeric_tokens(paper_text))
    numeric_overlap = sorted(p_numbers & s_numbers)

    if exact_sentence_count:
        status = "verified_component_matches"
    elif numeric_overlap:
        status = "table_evidence_candidate"
    else:
        status = "requires_manual_review"

    return {
        "status": status,
        "matched": False,
        "verification_level": "diagnostic_only",
        "exact_sentence_matches": exact_sentence_count,
        "passage_sentence_count": len(sentence_details),
        "sentence_match_details": sentence_details,
        "numeric_tokens_in_passage": sorted(p_numbers),
        "numeric_tokens_also_in_source": numeric_overlap,
        "best_source_sentence_matches": best_sentence_matches(passage, paper_text),
        "manual_review_required": True,
    }


def main() -> None:
    dataset = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    registry = json.loads(SOURCES_PATH.read_text(encoding="utf-8"))
    sources = {item["source_id"]: item for item in registry["sources"]}
    cases = [case for case in dataset["cases"] if case["id"] in TARGET_CASES]

    paper_cache: dict[str, dict] = {}
    results: list[dict] = []

    print(f"\n========== BIOQUERY EIE SOURCE AUDIT V{AUDIT_VERSION} ==========")
    print("Cases selected:", len(cases))

    for case in cases:
        case_id = case["id"]
        source_id = case["source_id"]
        source = sources.get(source_id)
        print(f"\nChecking {case_id} -> {source_id}")

        if not source:
            results.append({"case_id": case_id, "status": "missing_source_registry_entry"})
            continue
        pmcid = source.get("pmcid")
        if not pmcid:
            results.append({"case_id": case_id, "status": "missing_pmcid"})
            continue

        if pmcid not in paper_cache:
            print(f"  Retrieving {pmcid}...")
            text, method, error = fetch_paper(pmcid)
            paper_cache[pmcid] = {"text": text, "method": method, "error": error}
            time.sleep(0.5)

        paper = paper_cache[pmcid]
        if paper["error"]:
            print("  RETRIEVAL FAILED:", paper["error"])
            results.append(
                {
                    "case_id": case_id,
                    "source_id": source_id,
                    "pmcid": pmcid,
                    "status": "retrieval_failed",
                    "error": paper["error"],
                    "passages": [
                        {
                            "passage_id": p["passage_id"],
                            "status": "unverified_retrieval_failure",
                            "matched": None,
                        }
                        for p in case.get("passages", [])
                    ],
                }
            )
            continue

        print("  Retrieved using:", paper["method"])
        passage_results = []
        for passage in case.get("passages", []):
            result = passage_match(passage["text"], paper["text"])
            passage_results.append({"passage_id": passage["passage_id"], **result})
            print(f"  {passage['passage_id']}: {result['status']}")

        exact_count = sum(p.get("matched") is True for p in passage_results)
        results.append(
            {
                "case_id": case_id,
                "source_id": source_id,
                "pmcid": pmcid,
                "paper_title": source.get("title"),
                "retrieval_method": paper["method"],
                "passages": passage_results,
                "exact_matches": exact_count,
                "total_passages": len(passage_results),
                "status": (
                    "all_exact"
                    if passage_results and exact_count == len(passage_results)
                    else "requires_manual_review"
                ),
            }
        )

    all_passages = [p for result in results for p in result.get("passages", [])]
    retrieval_failures = sum(
        result.get("status") in {
            "retrieval_failed", "missing_source_registry_entry", "missing_pmcid"
        }
        for result in results
    )
    summary = {
        "audit_name": "EIE Real-Paper Source Verification",
        "version": AUDIT_VERSION,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "cases_requested": len(cases),
        "cases_audited": len(results),
        "cases_with_retrieval_failure": retrieval_failures,
        "cases_requiring_manual_review": sum(
            result.get("status") == "requires_manual_review" for result in results
        ),
        "passages_checked": len(all_passages),
        "exact_passage_matches": sum(p.get("matched") is True for p in all_passages),
        "diagnostic_only_passages": sum(
            p.get("verification_level") == "diagnostic_only" for p in all_passages
        ),
        "unverified_passages": sum(p.get("matched") is None for p in all_passages),
        "important_note": (
            "Sentence similarity and numeric overlap are diagnostic leads only. "
            "They do not establish semantic support or replace human source review."
        ),
        "results": results,
    }

    output = REPORT_DIR / "source_verification_phase2.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")

    print("\n========== AUDIT SUMMARY ==========")
    print("Cases audited:", summary["cases_audited"])
    print("Retrieval failures:", summary["cases_with_retrieval_failure"])
    print("Passages checked:", summary["passages_checked"])
    print("Exact matches:", summary["exact_passage_matches"])
    print("Diagnostic-only passages:", summary["diagnostic_only_passages"])
    print("Unverified:", summary["unverified_passages"])
    print("Report:", output)


if __name__ == "__main__":
    main()
