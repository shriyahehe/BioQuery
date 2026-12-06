import pytest
import httpx

from computational_engine.geo_ingestion import (
    geo_series_directory,
    list_geo_processed_files,
)


def test_geo_series_directory_uses_ncbi_accession_bucket():
    assert geo_series_directory("GSE12345") == (
        "https://ftp.ncbi.nlm.nih.gov/geo/series/GSE12nnn/GSE12345/suppl/"
    )


@pytest.mark.asyncio
async def test_list_geo_files_prioritizes_series_matrix_and_excludes_raw_reads():
    html = """
    <html><body>
      <a href="GSE12345_series_matrix.txt.gz">matrix</a>
      <a href="GSE12345_RAW.tar">raw archive</a>
      <a href="sample.fastq.gz">reads</a>
      <a href="processed_counts.tsv.gz">counts</a>
      <a href="../">parent</a>
      <a href="https://example.com/evil.csv">external</a>
    </body></html>
    """

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.host == "ftp.ncbi.nlm.nih.gov"
        return httpx.Response(200, text=html)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await list_geo_processed_files("GSE12345", client=client)

    assert result["count"] == 2
    assert result["files"][0]["filename"] == "GSE12345_series_matrix.txt.gz"
    assert result["files"][0]["file_type"] == "series_matrix"
    assert result["files"][1]["filename"] == "processed_counts.tsv.gz"



def test_geo_file_discovery_requires_series_accession():
    from computational_engine.common.contracts import ContractError
    with pytest.raises(ContractError, match="GSE series"):
        geo_series_directory("GSM12345")
