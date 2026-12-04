from __future__ import annotations

import unittest
from unittest.mock import patch
from tempfile import TemporaryDirectory
from pathlib import Path
import json

from evaluation.source_audit import (
    normalize,
    passage_match,
    split_page_sections,
    best_page_matches,
    extract_table_blocks,
    reconstruct_table_rows,
    best_table_matches,
    best_sentence_matches,
    extract_bioc_text,
    extract_pmc_html_text,
    extract_local_pdf_text,
    fetch_paper,
)


class TestSourceAuditV3(unittest.TestCase):
    def test_normalization_handles_unicode_minus_and_whitespace(self):
        self.assertEqual(normalize("SBP (−4.1 mmHg)"), normalize("SBP (-4.1 mmHg)"))

    def test_exact_passage_match(self):
        passage = "The intervention reduced risk by 12.5%."
        result = passage_match(passage, "Abstract. The intervention reduced risk by 12.5%. Discussion.")
        self.assertEqual(result["status"], "exact_match_after_normalization")
        self.assertIs(result["matched"], True)

    def test_non_exact_component_match_is_not_semantically_verified(self):
        passage = (
            "The primary outcome was 5.3%. "
            "The intervention also improved medication use."
        )
        paper = "The primary outcome was 5.3%. Medication use was higher."
        result = passage_match(passage, paper)
        self.assertEqual(result["status"], "verified_component_matches")
        self.assertIs(result["matched"], False)
        self.assertTrue(result["manual_review_required"])

    def test_numeric_overlap_is_only_a_candidate(self):
        passage = "The adjusted odds ratio was 0.94 (95% CI, 0.74-1.19)."
        paper = "Table 2: mortality 0.94 (0.74-1.19)."
        result = passage_match(passage, paper)
        self.assertIn(
            result["status"],
            {"verified_component_matches", "table_evidence_candidate"},
        )
        self.assertIs(result["matched"], False)
        self.assertEqual(result["verification_level"], "diagnostic_only")

    def test_unmatched_passage_requires_review(self):
        result = passage_match(
            "The intervention eliminated every adverse event.",
            "The study recruited participants across multiple hospitals.",
        )
        self.assertEqual(result["status"], "requires_manual_review")
        self.assertIs(result["matched"], False)

    def test_split_page_sections_preserves_page_numbers(self):
        text = "[PAGE 2]\nAbstract evidence.\n\n[PAGE 18]\nTable evidence."
        pages = split_page_sections(text)
        self.assertEqual([page["page_number"] for page in pages], [2, 18])
        self.assertIn("Table evidence.", pages[1]["text"])

    def test_best_page_matches_identifies_numeric_evidence_page(self):
        text = (
            "[PAGE 16]\nMedication process outcomes improved.\n"
            "[PAGE 18]\n30-day reinfarction 121 (1.2%) 135 (1.2%) "
            "primary analysis odds ratio 1.39 (0.87-2.22).\n"
            "[PAGE 19]\nOther process outcomes."
        )
        claim = (
            "30-day reinfarction occurred in 121 control participants (1.2%) "
            "and 135 intervention participants (1.2%); primary analysis odds "
            "ratio was 1.39 (95% CI, 0.87-2.22)."
        )
        candidates = best_page_matches(claim, text)
        self.assertTrue(candidates)
        self.assertEqual(candidates[0]["page_number"], 18)
        self.assertGreater(candidates[0]["numeric_coverage"], 0)
        self.assertTrue(candidates[0]["diagnostic_only"])

    def test_best_page_matches_uses_claim_terms_to_rank_table_page(self):
        text = (
            "[PAGE 17]\nGeneral results and study methods.\n"
            "[PAGE 18]\n30-day mortality 509 (5.1%) 445 (3.9%) "
            "primary analysis odds ratio 0.94 (0.74-1.19).\n"
            "[PAGE 23]\nOther outcomes 0.94 0.74 1.19."
        )
        claim = "primary analysis odds ratio for 30-day mortality 0.94 (0.74-1.19)."
        candidates = best_page_matches(claim, text)
        self.assertEqual(candidates[0]["page_number"], 18)


    def test_extract_table_blocks_preserves_caption_page_headers_and_numeric_rows(self):
        paper = (
            "[PAGE 17]\nResults narrative.\n"
            "[PAGE 18]\n"
            "Table 3. Trial outcomes by treatment group.\n"
            "Outcomes No. (%) Control Intervention Primary analysis\n"
            "30-d mortality 509 (5.1%) 445 (3.9%) OR 0.94 (0.74-1.19)\n"
            "30-d reinfarction 121 (1.2%) 135 (1.2%) OR 1.39 (0.87-2.22)\n"
        )
        tables = extract_table_blocks(paper)
        self.assertEqual(len(tables), 1)
        table = tables[0]
        self.assertEqual(table["page_number"], 18)
        self.assertIn("Table 3", table["table_title"])
        self.assertTrue(any("Control" in header and "Intervention" in header for header in table["header_candidates"]))
        self.assertGreaterEqual(len(table["row_candidates"]), 2)
        self.assertIn("0.94", table["raw_text"])
        self.assertTrue(table["diagnostic_only"])
        self.assertTrue(table["reconstructed_row_candidates"])
        self.assertTrue(all(row["diagnostic_only"] for row in table["reconstructed_row_candidates"]))

    def test_reconstruct_table_rows_groups_wrapped_numeric_fragments(self):
        lines = [
            "Table 3. Trial outcomes",
            "Outcomes Control Intervention Primary analysis",
            "30-d mortality 509",
            "(5.1)",
            "445 (3.9) -0.65 (-1.34",
            "to 0.03) 0.87 (0.75-1.00)",
            "30-d reinfarction",
            "121 (1.2)",
            "135 (1.2) 0.12 (-0.31 to 0.55)",
            "1.08 (0.82-1.42)",
        ]
        rows = reconstruct_table_rows(lines)
        self.assertEqual(len(rows), 2)
        self.assertIn("mortality", rows[0]["row_label_candidate"])
        self.assertIn("0.87", rows[0]["combined_text"])
        self.assertIn("reinfarction", rows[1]["row_label_candidate"])
        self.assertIn("1.08", rows[1]["combined_text"])
        self.assertEqual(
            rows[0]["column_assignment_status"],
            "not_inferred_without_cell_coordinates",
        )
        self.assertTrue(all(row["diagnostic_only"] for row in rows))

    def test_reconstruct_table_rows_handles_wrapped_label_before_values(self):
        rows = reconstruct_table_rows([
            "In-hospital",
            "second antiplatelet",
            "9861/10050",
            "(98.1)",
            "11112/11297",
            "(98.4)",
            "-0.05 (-0.89 to 0.79)",
            "0.98 (0.67-1.43)",
        ])
        self.assertEqual(len(rows), 1)
        self.assertIn("In-hospital", rows[0]["row_label_candidate"])
        self.assertIn("second antiplatelet", rows[0]["row_label_candidate"])
        self.assertIn("0.98", rows[0]["combined_text"])

    def test_reconstruct_table_rows_keeps_split_duration_with_following_outcome(self):
        rows = reconstruct_table_rows([
            "30-d mortality 509",
            "(5.1)",
            "445 (3.9) -0.65 (-1.34 to 0.03)",
            "0.87 (0.75-1.00)",
            "30-d",
            "reinfarction",
            "121 (1.2)",
            "135 (1.2) 0.12 (-0.31 to 0.55)",
            "1.08 (0.82-1.42)",
        ])
        self.assertEqual(len(rows), 2)
        self.assertIn("30-d mortality", rows[0]["row_label_candidate"])
        self.assertNotIn("30-d", rows[0]["combined_text"].split("1.00)")[-1])
        self.assertIn("30-d reinfarction", rows[1]["row_label_candidate"])
        self.assertIn("1.08", rows[1]["combined_text"])

    def test_reconstruct_table_rows_discards_headers_and_page_footer(self):
        rows = reconstruct_table_rows([
            "Table 3. Trial outcomes",
            "Outcomes No. (%) Control Intervention",
            "Primary Analysis Difference, % (95% CI)a",
            "30-d mortality 509 (5.1) 445 (3.9) 0.94 (0.74-1.19)",
            "11/15/26, 7:28 PM Effect of a Clinical Trial 18/35",
            "https://pmc.ncbi.nlm.nih.gov/articles/PMC5838631/",
        ])
        self.assertEqual(len(rows), 1)
        self.assertIn("mortality", rows[0]["row_label_candidate"])
        self.assertNotIn("11/15/26", rows[0]["combined_text"])
        self.assertNotIn("95% CI", rows[0]["combined_text"])

    def test_reconstruct_table_rows_preserves_split_antiplatelet_label(self):
        rows = reconstruct_table_rows([
            "In-hospital",
            "second antiplatelet",
            "9861/10050",
            "(98.1)",
            "11112/11297",
            "(98.4)",
            "-0.05 (-0.89 to 0.79)",
            "0.98 (0.67-1.43)",
        ])
        self.assertEqual(len(rows), 1)
        self.assertIn("In-hospital", rows[0]["row_label_candidate"])
        self.assertIn("second antiplatelet", rows[0]["row_label_candidate"])

    def test_best_table_matches_ranks_relevant_table_without_verifying_claim(self):
        paper = (
            "[PAGE 18]\n"
            "Table 3. Trial outcomes.\n"
            "Outcomes Control Intervention Primary analysis\n"
            "30-d mortality 509 (5.1%) 445 (3.9%) OR 0.94 (0.74-1.19)\n"
            "30-d reinfarction 121 (1.2%) 135 (1.2%) OR 1.39 (0.87-2.22)\n"
        )
        claim = "30-day mortality control 5.1% intervention 3.9% odds ratio 0.94 (0.74-1.19)."
        matches = best_table_matches(claim, paper)
        self.assertTrue(matches)
        self.assertEqual(matches[0]["page_number"], 18)
        self.assertTrue(matches[0]["diagnostic_only"])

    def test_passage_match_includes_table_candidates_as_diagnostics(self):
        paper = (
            "[PAGE 18]\nTable 3. Trial outcomes.\n"
            "30-d mortality 509 (5.1%) 445 (3.9%) OR 0.94 (0.74-1.19).\n"
        )
        result = passage_match("30-day mortality odds ratio 0.94 (0.74-1.19).", paper)
        self.assertIn("best_table_matches", result)
        self.assertTrue(result["best_table_matches"])
        self.assertEqual(result["verification_level"], "diagnostic_only")

    def test_best_sentence_matches_include_page_numbers(self):
        text = (
            "[PAGE 2]\nThe trial included multiple hospitals and participants.\n"
            "[PAGE 17]\nThe adjusted odds ratio was 0.98 (95% CI, 0.80-1.21)."
        )
        results = best_sentence_matches(
            "The adjusted odds ratio was 0.98 (95% CI, 0.80-1.21).",
            text,
        )
        self.assertEqual(results[0]["candidates"][0]["page_number"], 17)

    def test_bioc_nested_passages(self):
        data = [{"documents": [{"passages": [{"text": "Abstract text"}, {"text": "Results text"}]}]}]
        self.assertEqual(extract_bioc_text(data), "Abstract text\nResults text")

    def test_bioc_empty_response_raises(self):
        with self.assertRaises(ValueError):
            extract_bioc_text({"message": "no result"})

    def test_pmc_html_extracts_body_and_table(self):
        html = (
            '<html><body><section class="body main-article-body">'
            + ("<p>Introduction Methods Results Discussion clinical evidence.</p>" * 150)
            + '<table><tr><th>Outcome</th><th>Intervention</th></tr>'
            + '<tr><td>30-day mortality</td><td>3.9%</td></tr></table>'
            + '</section></body></html>'
        )
        extracted = extract_pmc_html_text(html)
        self.assertIn("30-day mortality", extracted)
        self.assertIn("3.9%", extracted)
        self.assertIn("TABLE:", extracted)

    def test_pmc_html_missing_body_raises(self):
        with self.assertRaises(ValueError):
            extract_pmc_html_text("<html><body><p>No PMC article body</p></body></html>")

    def test_extract_local_pdf_preserves_page_numbers(self):
        import evaluation.source_audit as audit

        class FakePage:
            def __init__(self, text):
                self.text = text

            def extract_text(self):
                return self.text

        class FakeReader:
            def __init__(self, _path):
                self.is_encrypted = False
                self.pages = [
                    FakePage("First page evidence."),
                    FakePage("Second page evidence."),
                ]

        with TemporaryDirectory() as temp:
            pdf_path = Path(temp) / "paper.pdf"
            pdf_path.write_bytes(b"%PDF-fake")
            with patch.object(audit, "PdfReader", FakeReader):
                extracted = extract_local_pdf_text(pdf_path)

        self.assertIn("[PAGE 1]", extracted)
        self.assertIn("First page evidence.", extracted)
        self.assertIn("[PAGE 2]", extracted)
        self.assertIn("Second page evidence.", extracted)

    def test_extract_local_pdf_missing_file_raises(self):
        with TemporaryDirectory() as temp:
            missing_path = Path(temp) / "missing.pdf"
            with self.assertRaises(FileNotFoundError):
                extract_local_pdf_text(missing_path)

    def test_extract_local_pdf_corrupt_file_raises(self):
        import evaluation.source_audit as audit

        with TemporaryDirectory() as temp:
            pdf_path = Path(temp) / "corrupt.pdf"
            pdf_path.write_bytes(b"not a PDF")
            with patch.object(audit, "PdfReader", side_effect=ValueError("invalid PDF")):
                with self.assertRaises(ValueError):
                    extract_local_pdf_text(pdf_path)

    def test_fetch_paper_prefers_local_pdf_and_uses_distinct_method(self):
        import evaluation.source_audit as audit

        with TemporaryDirectory() as temp:
            cache_dir = Path(temp) / "cache"
            pdf_path = Path(temp) / "PMC123.pdf"
            pdf_path.write_bytes(b"%PDF-fake")
            with patch.object(audit, "CACHE_DIR", cache_dir), patch.object(
                audit, "extract_local_pdf_text", return_value="[PAGE 1] Local article text"
            ):
                text, method, error = fetch_paper("PMC123", local_pdf_path=pdf_path)

        self.assertEqual(text, "[PAGE 1] Local article text")
        self.assertEqual(method, "local_pdf_full_text")
        self.assertIsNone(error)

    def test_fetch_paper_surfaces_corrupt_local_pdf_without_online_fallback(self):
        import evaluation.source_audit as audit

        with TemporaryDirectory() as temp:
            cache_dir = Path(temp) / "cache"
            pdf_path = Path(temp) / "corrupt.pdf"
            pdf_path.write_bytes(b"%PDF-fake")
            with patch.object(audit, "CACHE_DIR", cache_dir), patch.object(
                audit, "extract_local_pdf_text", side_effect=ValueError("corrupt PDF")
            ):
                text, method, error = fetch_paper("PMC123", local_pdf_path=pdf_path)

        self.assertIsNone(text)
        self.assertIsNone(method)
        self.assertIn("corrupt PDF", error)

    def test_fetch_paper_legacy_cache_marks_provenance_unknown(self):
        import evaluation.source_audit as audit

        with TemporaryDirectory() as temp:
            cache_dir = Path(temp)
            with patch.object(audit, "CACHE_DIR", cache_dir):
                (cache_dir / "PMC999.txt").write_text("cached article text", encoding="utf-8")
                text, method, error = fetch_paper("PMC999")
        self.assertEqual(text, "cached article text")
        self.assertEqual(method, "cache:legacy_cache_unknown")
        self.assertIsNone(error)

    def test_fetch_paper_cache_reads_metadata(self):
        import evaluation.source_audit as audit

        with TemporaryDirectory() as temp:
            cache_dir = Path(temp)
            with patch.object(audit, "CACHE_DIR", cache_dir):
                (cache_dir / "PMC998.txt").write_text("cached article text", encoding="utf-8")
                (cache_dir / "PMC998.metadata.json").write_text(
                    json.dumps({"retrieval_method": "pmc_html"}), encoding="utf-8"
                )
                text, method, error = fetch_paper("PMC998")
        self.assertEqual(method, "cache:pmc_html")
        self.assertIsNone(error)


if __name__ == "__main__":
    unittest.main()
