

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

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
DATASET_PATH = ROOT / "evaluation/dataset/real_paper_cases.json"
SOURCES_PATH = ROOT / "evaluation/dataset/real_paper_sources.json"
CACHE_DIR = ROOT / "evaluation/cache/source_audit_v3"
LOCAL_PDF_DIR = ROOT / "evaluation/sources"
REPORT_DIR = ROOT / "evaluation/results"

TARGET_CASES = {
    "REAL-012", "REAL-013", "REAL-014", "REAL-015",
    "REAL-016", "REAL-017", "REAL-018", "REAL-019",
}
RETRIES = 3
TIMEOUT = 45
AUDIT_VERSION = "3.2"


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
        r"(?<!\w)[+-]?\d+(?:\.\d+)?%?(?:\s*[-â€“]\s*[+-]?\d+(?:\.\d+)?%?)?",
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



def extract_local_pdf_text(pdf_path: Path | str) -> str:
    """Extract page-labelled text from a local PDF without losing page boundaries."""
    path = Path(pdf_path)

    if not path.exists():
        raise FileNotFoundError(f"Local PDF not found: {path}")
    if not path.is_file():
        raise ValueError(f"Local PDF path is not a file: {path}")

    try:
        reader = PdfReader(str(path))
        if reader.is_encrypted:
            try:
                decrypted = reader.decrypt("")
            except Exception as exc:
                raise ValueError(
                    f"PDF is encrypted and could not be opened: {exc}"
                ) from exc
            if not decrypted:
                raise ValueError("PDF is encrypted and requires a password.")

        page_sections: list[str] = []
        for page_number, page in enumerate(reader.pages, start=1):
            page_text = page.extract_text() or ""
            page_text = page_text.replace("\r", "\n")
            page_text = re.sub(r"[ \t]+", " ", page_text)
            page_text = re.sub(r" *\n *", "\n", page_text)
            page_text = re.sub(r"\n{3,}", "\n\n", page_text).strip()
            if page_text:
                page_sections.append(f"[PAGE {page_number}]\n{page_text}")

        if not page_sections:
            raise ValueError("Local PDF contains no extractable text.")

        return "\n\n".join(page_sections)

    except (FileNotFoundError, ValueError):
        raise
    except Exception as exc:
        raise ValueError(f"Could not read local PDF '{path}': {exc}") from exc


def _metadata_path(pmcid: str) -> Path:
    return CACHE_DIR / f"{pmcid}.metadata.json"


def fetch_paper(
    pmcid: str,
    pmid: str | None = None,
    local_pdf_path: Path | str | None = None,
) -> tuple[str | None, str | None, str | None]:
    """
    Prefer a local PDF, then online full text, then a separately cached
    PubMed abstract. Abstract content is never stored as full text.
    """
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    cache_path = CACHE_DIR / f"{pmcid}.txt"
    metadata_path = _metadata_path(pmcid)

    abstract_cache_path = CACHE_DIR / f"{pmcid}.abstract.txt"
    abstract_metadata_path = CACHE_DIR / f"{pmcid}.abstract.metadata.json"

    # Prefer a source-specific local PDF when one is available.
    candidate_pdf = (
        Path(local_pdf_path)
        if local_pdf_path is not None
        else LOCAL_PDF_DIR / f"{pmcid}.pdf"
    )
    if candidate_pdf.exists():
        try:
            local_text = extract_local_pdf_text(candidate_pdf)
            return local_text, "local_pdf_full_text", None
        except Exception as exc:
            # Do not silently substitute a different copy if the configured
            # local source exists but cannot be read.
            return None, None, f"Local PDF: {exc}"

    # 1. Check full-text cache.
    if cache_path.exists():
        cached = cache_path.read_text(encoding="utf-8")

        if cached.strip():
            method = "legacy_cache_unknown"

            if metadata_path.exists():
                try:
                    metadata = json.loads(
                        metadata_path.read_text(encoding="utf-8")
                    )
                    method = metadata.get(
                        "retrieval_method",
                        method,
                    )
                except (OSError, json.JSONDecodeError):
                    method = "cache_metadata_unreadable"

            return cached, f"cache:{method}", None

    # 2. Check abstract cache separately.
    if abstract_cache_path.exists():
        cached = abstract_cache_path.read_text(encoding="utf-8")

        if cached.strip():
            method = "ncbi_pubmed_bioc_abstract"

            if abstract_metadata_path.exists():
                try:
                    metadata = json.loads(
                        abstract_metadata_path.read_text(
                            encoding="utf-8"
                        )
                    )
                    method = metadata.get(
                        "retrieval_method",
                        method,
                    )
                except (OSError, json.JSONDecodeError):
                    method = "abstract_cache_metadata_unreadable"

            return cached, f"cache:{method}", None

    errors: list[str] = []

    def save_full_text(text: str, method: str):
        cache_path.write_text(text, encoding="utf-8")

        metadata_path.write_text(
            json.dumps(
                {
                    "pmcid": pmcid,
                    "retrieval_method": method,
                    "retrieval_level": "full_text",
                    "retrieved_at": datetime.now(
                        timezone.utc
                    ).isoformat(),
                    "text_characters": len(text),
                },
                indent=2,
            ),
            encoding="utf-8",
        )

        return text, method, None

    def save_abstract(text: str):
        method = "ncbi_pubmed_bioc_abstract"

        abstract_cache_path.write_text(
            text,
            encoding="utf-8",
        )

        abstract_metadata_path.write_text(
            json.dumps(
                {
                    "pmcid": pmcid,
                    "pmid": pmid,
                    "retrieval_method": method,
                    "retrieval_level": "abstract_only",
                    "retrieved_at": datetime.now(
                        timezone.utc
                    ).isoformat(),
                    "text_characters": len(text),
                },
                indent=2,
            ),
            encoding="utf-8",
        )

        return text, method, None

    # 3. Europe PMC full text.
    europe_url = (
        "https://www.ebi.ac.uk/europepmc/webservices/rest/"
        f"{pmcid}/fullTextXML"
    )

    try:
        content = request_url(europe_url)
        root = ET.fromstring(content.decode("utf-8"))

        if root.tag.lower().endswith("article"):
            text = " ".join(
                part.strip()
                for part in root.itertext()
                if part and part.strip()
            )

            if len(text) >= 5000:
                return save_full_text(
                    text,
                    "europe_pmc_xml",
                )

        raise ValueError(
            "Europe PMC returned unexpected or incomplete XML."
        )

    except Exception as exc:
        errors.append(f"Europe PMC: {exc}")
        print(f"    Europe PMC unavailable: {exc}")

    # 4. NCBI PMC full-text BioC.
    bioc_url = (
        "https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/"
        f"pmcoa.cgi/BioC_json/{pmcid}/unicode"
    )

    try:
        content = request_url(bioc_url)
        data = json.loads(content.decode("utf-8"))
        text = extract_bioc_text(data)

        if len(text) < 5000:
            raise ValueError(
                f"BioC extraction suspiciously short: "
                f"{len(text)} characters."
            )

        return save_full_text(text, "ncbi_bioc_json")

    except Exception as exc:
        errors.append(f"NCBI BioC: {exc}")
        print(f"    NCBI BioC unavailable: {exc}")

    # 5. PMC HTML full text.
    pmc_url = f"https://pmc.ncbi.nlm.nih.gov/articles/{pmcid}/"

    try:
        content = request_url(
            pmc_url,
            accept="text/html,application/xhtml+xml",
        )

        html = content.decode(
            "utf-8",
            errors="replace",
        )

        text = extract_pmc_html_text(html)

        print(
            f"    Retrieved through PMC HTML: "
            f"{len(text)} characters."
        )

        return save_full_text(text, "pmc_html")

    except Exception as exc:
        errors.append(f"PMC HTML: {exc}")
        print(f"    PMC HTML unavailable: {exc}")

    # 6. PubMed abstract fallback.
    if pmid:
        pubmed_url = (
            "https://www.ncbi.nlm.nih.gov/research/bionlp/"
            "RESTful/pubmed.cgi/"
            f"bioc_json/{pmid}/unicode"
        )

        try:
            content = request_url(pubmed_url)
            data = json.loads(content.decode("utf-8"))

            abstract_parts: list[str] = []

            def collect_abstracts(node: Any) -> None:
                if isinstance(node, list):
                    for item in node:
                        collect_abstracts(item)

                elif isinstance(node, dict):
                    passages = node.get("passages", [])

                    if isinstance(passages, list):
                        for passage in passages:
                            if not isinstance(passage, dict):
                                continue

                            infons = passage.get("infons", {})
                            passage_type = (
                                infons.get("type", "")
                                if isinstance(infons, dict)
                                else ""
                            )

                            passage_text = passage.get("text", "")

                            if (
                                passage_type == "abstract"
                                and isinstance(passage_text, str)
                                and passage_text.strip()
                            ):
                                abstract_parts.append(
                                    passage_text.strip()
                                )

                    for key, value in node.items():
                        if key != "passages":
                            collect_abstracts(value)

            collect_abstracts(data)

            abstract_text = "\n".join(abstract_parts)

            if not abstract_text.strip():
                raise ValueError(
                    "PubMed response contained no abstract passage."
                )

            print(
                f"    Retrieved PubMed abstract: "
                f"{len(abstract_text)} characters."
            )

            return save_abstract(abstract_text)

        except Exception as exc:
            errors.append(f"PubMed abstract: {exc}")
            print(f"    PubMed abstract unavailable: {exc}")

    return None, None, "; ".join(errors)



def split_page_sections(paper_text: str) -> list[dict]:
    """Split page-labelled local PDF text into page records."""
    matches = list(re.finditer(r"(?m)^\[PAGE\s+(\d+)\]\s*$", paper_text))
    if not matches:
        return [{"page_number": None, "text": paper_text.strip()}] if paper_text.strip() else []

    pages: list[dict] = []
    for index, match in enumerate(matches):
        start = match.end()
        end = matches[index + 1].start() if index + 1 < len(matches) else len(paper_text)
        page_text = paper_text[start:end].strip()
        pages.append({
            "page_number": int(match.group(1)),
            "text": page_text,
        })
    return pages


def _candidate_score(passage: str, source_text: str) -> dict:
    """Score lexical and numeric overlap as a locator aid, never verification."""
    claim_numbers = set(numeric_tokens(passage))
    source_numbers = set(numeric_tokens(source_text))
    numeric_overlap = sorted(claim_numbers & source_numbers)

    claim_words = {
        token for token in re.findall(r"[a-z]{3,}", passage.casefold())
        if token not in {"the", "and", "for", "with", "was", "were", "from"}
    }
    source_words = set(re.findall(r"[a-z]{3,}", source_text.casefold()))
    lexical_overlap = sorted(claim_words & source_words)

    numeric_coverage = (
        round(len(numeric_overlap) / len(claim_numbers), 3)
        if claim_numbers else 0.0
    )
    lexical_coverage = (
        round(len(lexical_overlap) / len(claim_words), 3)
        if claim_words else 0.0
    )

    combined_score = round(0.65 * lexical_coverage + 0.35 * numeric_coverage, 3)
    return {
        "numeric_overlap": numeric_overlap,
        "numeric_coverage": numeric_coverage,
        "lexical_overlap": lexical_overlap[:30],
        "lexical_coverage": lexical_coverage,
        "combined_score": combined_score,
        "diagnostic_only": True,
    }


def best_page_matches(passage: str, paper_text: str, limit: int = 8) -> list[dict]:
    """Rank pages by claim-specific numeric and lexical overlap."""
    ranked_pages = []
    for page in split_page_sections(paper_text):
        score = _candidate_score(passage, page["text"])
        if score["numeric_overlap"] or score["lexical_overlap"]:
            ranked_pages.append({
                "page_number": page["page_number"],
                **score,
                # Preserve original line breaks in this excerpt for manual review.
                "source_excerpt": page["text"][:5000],
            })

    ranked_pages.sort(
        key=lambda item: (
            item["combined_score"],
            item["lexical_coverage"],
            item["numeric_coverage"],
        ),
        reverse=True,
    )
    return ranked_pages[:limit]



def _table_title_at(lines: list[str], index: int) -> bool:
    """Return whether a line looks like a numbered table caption."""
    return bool(re.match(r"^\s*(?:table|supplementary table)\s+\d+[A-Za-z]?(?:\s*[.:—-]|\s*$)", lines[index], re.IGNORECASE))


def _is_page_furniture(line: str) -> bool:
    """Identify recurring browser/PDF footer material, not scientific content."""
    value = re.sub(r"\s+", " ", line).strip()
    return bool(
        re.search(r"https?://", value, re.I)
        or re.search(r"\b\d{1,2}/\d{1,2}/\d{2,4},\s*\d{1,2}:\d{2}\s*(?:AM|PM)\b", value, re.I)
        or (
            re.search(r"\b\d+\s*/\s*\d+\s*$", value)
            and re.search(r"\b\d{1,2}:\d{2}\s*(?:AM|PM)\b", value, re.I)
        )
        or re.search(r"\b(?:downloaded from|printed from|copyright)\b", value, re.I)
    )


def _is_table_section_or_header(line: str) -> bool:
    """Exclude captions, column headings, section labels and page furniture."""
    value = re.sub(r"\s+", " ", line).strip()
    if not value or _table_title_at([value], 0) or _is_page_furniture(value):
        return True
    alpha_tokens = re.findall(r"[A-Za-z]", value)
    word_tokens = re.findall(r"[A-Za-z]+", value)
    if len(word_tokens) >= 3 and all(len(word) == 1 for word in word_tokens):
        return True
    if re.fullmatch(r"C\s*I\s*\)?\s*a?", value, re.I):
        return True
    if len(word_tokens) >= 6 and sum(len(word) == 1 for word in word_tokens) / len(word_tokens) >= 0.40:
        return True
    compact_value = re.sub(r"\s+", "", value).casefold()
    if any(term in compact_value for term in (
        "effectslogisticregressionmodels", "thataccountforwithin-hospitalclustering",
        "adjusted", "primaryanalysis", "cluster-adjusted", "oddsratio",
        "coefficient", "clusteringandtemporaltrends", "outcomesno.",
    )) and not re.search(r"\b(?:mace|mortality|reinfarction|stroke|aspirin|pci|thrombolysis|angiography|echocardiography|antiplatelet|anticoagulant)\b", value, re.I):
        return True
    # Common split header fragments from PDF text extraction.
    if re.fullmatch(r"[\s(\[\])a-zA-Z%.,;:-]*(?:95\s*%?\s*ci|\bci\b|\bno\.?\s*/?\s*total\s*no\.?\b)[\s)\[\]a-zA-Z%.,;:-]*", value, re.I):
        return True
    header_terms = r"control|intervention|placebo|experimental|primary analysis|adjusted|cluster|95%\s*ci|odds ratio|icc|difference|outcomes?"
    clinical_terms = r"mace|mortality|reinfarction|stroke|aspirin|pci|thrombolysis|angiography|echocardiography|beta.?blocker|anticoagulant|medication|death|readmission"
    if re.search(rf"\b(?:{header_terms})\b", value, re.I) and not re.search(rf"\b(?:{clinical_terms})\b", value, re.I):
        return True
    if re.search(r"\bn\s*=\s*\d", value, re.I) and not re.search(rf"\b(?:{clinical_terms})\b", value, re.I):
        return True
    if value.casefold() in {
        "medications", "studies and procedures", "primary outcome",
        "secondary outcomes", "outcomes", "characteristics", "ci",
        "primary", "secondary", "studies and procedures", "studies and", "procedures",
    }:
        return True
    return False


def _duration_prefix_only(line: str) -> bool:
    """Recognize a duration token broken away from its outcome label (e.g. '30-d')."""
    return bool(re.fullmatch(r"\s*\d+\s*-\s*(?:d(?:ay)?|h(?:our)?)\s*", line, re.I))


def _is_label_only_line(line: str) -> bool:
    """Recognize wrapped row labels such as 'reinfarction' or '30-d mortality'."""
    value = line.strip()
    if _duration_prefix_only(value):
        return True
    if re.search(r"\bnonestimable\b", value, re.I):
        return False
    value = re.sub(r"^\s*\d+\s*-\s*(?:d(?:ay)?|h(?:our)?)\s*", "", value, flags=re.I)
    return bool(re.search(r"[A-Za-zβ]", value)) and not bool(re.search(r"\d", value))


def _has_row_data_after_label(line: str) -> bool:
    """A data row has a clinical label followed by numeric content."""
    value = line.strip()
    meaningful_words = [
        word for word in re.findall(r"[A-Za-zβ][A-Za-zβ-]*", value)
        if len(word) >= 3 and word.casefold() not in {"the", "and", "for", "with", "from", "to", "ci"}
    ]
    return bool(meaningful_words) and bool(re.search(r"\d", value)) and not _is_table_section_or_header(line)


def _candidate_row_label(first_line: str) -> str:
    """Extract a conservative label prefix from the first line of a row."""
    value = first_line.strip()
    duration = ""
    match = re.match(r"^(\d+\s*-\s*(?:d(?:ay)?|h(?:our)?))\s*", value, re.I)
    if match:
        duration = re.sub(r"\s+", "", match.group(1))
        value = value[match.end():]
    data_match = re.search(
        r"(?<![A-Za-z])(?:\d{1,3}(?:[\s,\u2009]\d{3})+|\d+(?:\.\d+)?%?)(?![A-Za-z])",
        value,
    )
    label = value[:data_match.start()].strip(" :-|") if data_match else value
    label = re.sub(r"^(?:nonestimable\s+)+", "", label, flags=re.I).strip()
    return " ".join(part for part in (duration, label) if part).strip()


def reconstruct_table_rows(raw_lines: list[str]) -> list[dict]:
    """Group wrapped PDF table fragments into conservative diagnostic row candidates."""
    rows: list[dict] = []
    current: dict | None = None
    pending_label = ""
    pending_duration = ""

    def finish():
        nonlocal current
        if current is None:
            return
        combined = " ".join(current["raw_fragments"])
        current["combined_text"] = combined
        current["numeric_tokens"] = numeric_tokens(combined)
        current["column_assignment_status"] = "not_inferred_without_cell_coordinates"
        current["diagnostic_only"] = True
        rows.append(current)
        current = None

    for line_number, raw in enumerate(raw_lines, start=1):
        line = re.sub(r"\s+", " ", raw).strip()
        if not line or _is_page_furniture(line):
            continue
        if _is_table_section_or_header(line):
            if line.casefold() in {"studies and", "procedures", "medications"}:
                pending_label = ""
            continue

        if re.fullmatch(r"nonestimable(?:\s+nonestimable)?", line, re.I) and current is not None:
            current["raw_fragments"].append(line)
            continue

        if _duration_prefix_only(line):
            finish()
            pending_duration = re.sub(r"\s+", "", line)
            continue

        if _is_label_only_line(line):
            finish()
            pending_label = " ".join(part for part in (pending_duration, pending_label, line) if part).strip()
            pending_duration = ""
            continue

        if _has_row_data_after_label(line):
            finish()
            label = _candidate_row_label(line)
            if pending_label:
                pending_norm = re.sub(r"\s+", " ", pending_label).casefold()
                label_norm = re.sub(r"\s+", " ", label).casefold()
                if pending_norm and pending_norm not in label_norm and label_norm not in pending_norm:
                    label = " ".join(part for part in (pending_label, label) if part).strip()
            elif pending_duration:
                label = " ".join(part for part in (pending_duration, label) if part).strip()
            current = {
                "line_number": line_number,
                "row_label_candidate": label,
                "raw_fragments": [line],
            }
            pending_label = ""
            pending_duration = ""
            continue

        if current is None:
            # Values may begin on a separate line after a wrapped multi-line label.
            if pending_label and numeric_tokens(line):
                current = {
                    "line_number": line_number,
                    "row_label_candidate": pending_label,
                    "raw_fragments": [line],
                }
                pending_label = ""
                pending_duration = ""
            continue

        # A nonnumeric short section marker closes the current row.
        if not numeric_tokens(line) and len(line.split()) <= 5:
            finish()
            pending_label = line
            continue
        current["raw_fragments"].append(line)

    finish()
    return rows

def _table_row_candidates(lines: list[str]) -> list[dict]:
    """Legacy line-level candidates retained for backward compatibility."""
    candidates: list[dict] = []
    for index, line in enumerate(lines):
        if not numeric_tokens(line):
            continue
        label_parts = []
        for previous in lines[max(0, index - 2):index]:
            previous = previous.strip()
            if previous and not numeric_tokens(previous):
                label_parts.append(previous)
        candidates.append({
            "line_number": index + 1,
            "row_label_context": " ".join(label_parts).strip(),
            "numeric_text": line.strip(),
            "raw_line": line.strip(),
            "diagnostic_only": True,
        })
    return candidates


def extract_table_blocks(paper_text: str, limit: int = 30) -> list[dict]:
    """Extract page-aware table blocks without pretending PDF columns are cells.

    Numbered table captions delimit candidate blocks. For HTML-derived text,
    the existing ``TABLE:`` marker is also recognized. Blocks preserve raw
    lines, page numbers, detected headers, and numeric row candidates.
    """
    blocks: list[dict] = []
    for page in split_page_sections(paper_text):
        lines = page["text"].splitlines()
        starts = [i for i, line in enumerate(lines) if _table_title_at(lines, i)]
        for position, start in enumerate(starts):
            end = starts[position + 1] if position + 1 < len(starts) else len(lines)
            # Stop before a clearly separate major section if one follows the table.
            for cursor in range(start + 1, end):
                if re.match(r"^\s*(?:figure\s+\d+|references|discussion|limitations)\b", lines[cursor], re.I):
                    end = cursor
                    break
            raw_lines = [line.rstrip() for line in lines[start:end] if line.strip()]
            if not raw_lines:
                continue
            title = raw_lines[0].strip()
            joined = "\n".join(raw_lines)
            header_lines = [
                line.strip() for line in raw_lines
                if re.search(r"\b(control|intervention|placebo|experimental|primary analysis|adjusted|95%\s*ci|outcomes?)\b", line, re.I)
            ]
            blocks.append({
                "page_number": page["page_number"],
                "table_title": title,
                "header_candidates": header_lines[:20],
                "row_candidates": _table_row_candidates(raw_lines),
                "reconstructed_row_candidates": reconstruct_table_rows(raw_lines),
                "raw_lines": raw_lines,
                "raw_text": joined[:12000],
                "diagnostic_only": True,
                "extraction_note": (
                    "Wrapped PDF lines are grouped into row candidates, but cell coordinates "
                    "are unavailable. Column assignments are deliberately not inferred; "
                    "all rows require visual/manual confirmation against the source page."
                ),
            })
            if len(blocks) >= limit:
                return blocks

        # Preserve HTML parser table output, which is already row-delimited.
        for line_index, line in enumerate(lines):
            marker = line.find("TABLE:")
            if marker >= 0:
                raw = line[marker + len("TABLE:"):].strip()
                rows = [part.strip() for part in raw.split("||") if part.strip()]
                blocks.append({
                    "page_number": page["page_number"],
                    "table_title": "HTML table (caption unavailable)",
                    "header_candidates": rows[:1],
                    "reconstructed_row_candidates": [
                        {
                            "line_number": index + 1,
                            "row_label_candidate": row.split("|", 1)[0].strip(),
                            "raw_fragments": [row],
                            "combined_text": row,
                            "numeric_tokens": numeric_tokens(row),
                            "column_assignment_status": "html_cell_order_preserved_header_semantics_unreviewed",
                            "diagnostic_only": True,
                        }
                        for index, row in enumerate(rows) if numeric_tokens(row)
                    ],
                    "row_candidates": [
                        {
                            "line_number": index + 1,
                            "row_label_context": "",
                            "numeric_text": row,
                            "raw_line": row,
                            "diagnostic_only": True,
                        }
                        for index, row in enumerate(rows) if numeric_tokens(row)
                    ],
                    "raw_lines": rows,
                    "raw_text": "\n".join(rows)[:12000],
                    "diagnostic_only": True,
                    "extraction_note": "HTML cell order retained; header semantics still require review.",
                })
                if len(blocks) >= limit:
                    return blocks
    return blocks


def best_table_matches(passage: str, paper_text: str, limit: int = 5) -> list[dict]:
    """Rank table blocks as diagnostic evidence locations, never verification."""
    ranked = []
    for block in extract_table_blocks(paper_text):
        score = _candidate_score(passage, block["raw_text"])
        if score["numeric_overlap"] or score["lexical_overlap"]:
            ranked.append({**block, **score})
    ranked.sort(
        key=lambda item: (item["combined_score"], item["lexical_coverage"], item["numeric_coverage"]),
        reverse=True,
    )
    return ranked[:limit]

def best_sentence_matches(passage: str, paper_text: str, limit: int = 3) -> list[dict]:
    results = []
    pages = split_page_sections(paper_text)

    for passage_sentence in split_sentences(passage) or [passage.strip()]:
        target = normalize(passage_sentence)
        ranked = []

        for page in pages:
            for source_sentence in split_sentences(page["text"]):
                candidate = normalize(source_sentence)
                if not candidate:
                    continue
                score = 1.0 if target and (
                    target in candidate or candidate in target
                ) else SequenceMatcher(None, target, candidate).ratio()

                ranked.append((
                    score,
                    page["page_number"],
                    source_sentence,
                ))

        ranked.sort(key=lambda item: item[0], reverse=True)
        results.append({
            "passage_sentence": passage_sentence,
            "candidates": [
                {
                    "similarity": round(score, 3),
                    "page_number": page_number,
                    "source_text": sentence[:1200],
                }
                for score, page_number, sentence in ranked[:limit]
            ],
        })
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
    pages = split_page_sections(paper_text)
    source_sentences = [
        normalize(sentence)
        for page in pages
        for sentence in split_sentences(page["text"])
    ]
    sentence_details = []

    for sentence in passage_sentences:
        target = normalize(sentence)
        exact = bool(target) and any(
            target in source or source in target
            for source in source_sentences if source
        )
        sentence_details.append({
            "sentence": sentence,
            "exact_sentence_match": exact,
        })

    exact_sentence_count = sum(
        item["exact_sentence_match"] for item in sentence_details
    )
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
        "best_page_matches": best_page_matches(passage, paper_text),
        "best_table_matches": best_table_matches(passage, paper_text),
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
            text, method, error = fetch_paper(
    pmcid,
    source.get("pmid"),
    source.get("local_pdf"),
)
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

        exact_count = sum(
            p.get("matched") is True
            for p in passage_results
        )

        is_abstract_only = (
            "ncbi_pubmed_bioc_abstract" in (paper["method"] or "")
        )

        results.append(
            {
                "case_id": case_id,
                "source_id": source_id,
                "pmcid": pmcid,
                "pmid": source.get("pmid"),
                "paper_title": source.get("title"),
                "retrieval_method": paper["method"],
                "retrieval_level": (
                    "abstract_only"
                    if is_abstract_only
                    else "full_text"
                ),
                "passages": passage_results,
                "exact_matches": exact_count,
                "total_passages": len(passage_results),
                "status": (
                    "abstract_only_requires_full_text_review"
                    if is_abstract_only
                    else (
                        "all_exact"
                        if passage_results
                        and exact_count == len(passage_results)
                        else "requires_manual_review"
                    )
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
        "cases_requiring_full_text_review": sum(
    result.get("retrieval_level") == "abstract_only"
    for result in results
),
"abstract_only_cases": sum(
    result.get("retrieval_level") == "abstract_only"
    for result in results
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

    output = REPORT_DIR / "source_verification_phase2_page_matching.json"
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


