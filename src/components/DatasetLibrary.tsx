import { useEffect, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  ArrowDownToLine,
  Database,
  FileArchive,
  FileSearch,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react'

import { authenticatedApiFetch } from '../api'
import { API_URL } from '../lib/apiConfig'
import LoadingSkeleton from './LoadingSkeleton'

type GeoStudy = {
  accession: string
  title: string
  summary?: string | null
  organism?: string | null
  study_type?: string | null
  samples?: number | string | null
  source_url: string
}

type GeoFile = {
  filename: string
  url: string
  file_type: string
}

type DatasetVersionRecord = {
  id: string
  version: number
  file_format: string
  size_bytes: number
  sha256: string
  created_at: string
}

type DatasetQCReport = {
  analysis_run_id: string
  dataset_id: string
  dataset_version_id: string
  accession: string
  version: number
  qc: Record<string, unknown>
  artifact?: { id: string | null; artifact_type: string; file_format: string; size_bytes: number; sha256: string }
}

type DatasetRecord = {
  id: string
  source: string
  accession: string
  title: string
  organism?: string | null
  license?: string | null
  lifecycle: string
  metadata?: Record<string, unknown>
  dataset_versions?: DatasetVersionRecord[]
  created_at: string
}

type DatasetListResponse = {
  datasets: DatasetRecord[]
  count: number
  has_more: boolean
}

function DatasetLibrary() {
  const [query, setQuery] = useState('')
  const [studies, setStudies] = useState<GeoStudy[]>([])
  const [selectedStudy, setSelectedStudy] = useState<GeoStudy | null>(null)
  const [files, setFiles] = useState<GeoFile[]>([])
  const [selectedFileUrl, setSelectedFileUrl] = useState('')
  const [datasets, setDatasets] = useState<DatasetRecord[]>([])
  const [license, setLicense] = useState('')
  const [loadingSearch, setLoadingSearch] = useState(false)
  const [loadingFiles, setLoadingFiles] = useState(false)
  const [loadingDatasets, setLoadingDatasets] = useState(true)
  const [loadingMoreDatasets, setLoadingMoreDatasets] = useState(false)
  const [hasMoreDatasets, setHasMoreDatasets] = useState(false)
  const [ingesting, setIngesting] = useState(false)
  const [downloadingId, setDownloadingId] = useState('')
  const [qcRunningId, setQcRunningId] = useState('')
  const [lastQCReport, setLastQCReport] = useState<DatasetQCReport | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [lastPreview, setLastPreview] = useState<Record<string, unknown> | null>(null)

  async function loadDatasets(reset = true) {
    const offset = reset ? 0 : datasets.length
    if (reset) {
      setLoadingDatasets(true)
    } else {
      setLoadingMoreDatasets(true)
    }
    setError('')
    try {
      const response = await authenticatedApiFetch(
        `${API_URL}/api/datasets?limit=50&offset=${offset}`,
      )
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.error || payload.detail || 'Unable to load your dataset library.')
      }
      const payload = await response.json() as DatasetListResponse
      setDatasets((current) => reset ? payload.datasets ?? [] : [...current, ...(payload.datasets ?? [])])
      setHasMoreDatasets(Boolean(payload.has_more))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your dataset library.')
    } finally {
      setLoadingDatasets(false)
      setLoadingMoreDatasets(false)
    }
  }

  useEffect(() => {
    void loadDatasets()
  }, [])

  async function searchGeo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!query.trim()) return
    setLoadingSearch(true)
    setError('')
    setNotice('')
    setSelectedStudy(null)
    setFiles([])
    setSelectedFileUrl('')
    try {
      const response = await fetch(
        `${API_URL}/api/biological/geo?q=${encodeURIComponent(query.trim())}&limit=12`,
      )
      if (!response.ok) throw new Error('GEO search is temporarily unavailable.')
      const payload = await response.json()
      setStudies(payload.studies ?? [])
      if (!payload.studies?.length) setNotice('No GEO studies matched that search.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GEO search failed.')
    } finally {
      setLoadingSearch(false)
    }
  }

  async function chooseStudy(study: GeoStudy) {
    setSelectedStudy(study)
    setFiles([])
    setSelectedFileUrl('')
    setLoadingFiles(true)
    setError('')
    try {
      const response = await fetch(
        `${API_URL}/api/biological/geo/${encodeURIComponent(study.accession)}/files`,
      )
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.detail || 'Could not retrieve processed GEO files.')
      setFiles(payload.files ?? [])
      if (!payload.files?.length) setNotice('No supported processed files were found for this study.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load processed files.')
    } finally {
      setLoadingFiles(false)
    }
  }

  async function ingestSelectedStudy() {
    if (!selectedStudy || !selectedFileUrl) return
    setIngesting(true)
    setError('')
    setNotice('')
    try {
      const body = new FormData()
      body.set('accession', selectedStudy.accession)
      body.set('file_url', selectedFileUrl)
      body.set('title', selectedStudy.title || selectedStudy.accession)
      if (selectedStudy.organism) body.set('organism', String(selectedStudy.organism))
      if (license.trim()) body.set('license_name', license.trim())

      const response = await authenticatedApiFetch(
        `${API_URL}/api/datasets/ingest/geo`,
        { method: 'POST', body },
      )
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || payload.detail || 'GEO ingestion failed.')
      setLastPreview(payload.preview ?? null)
      setNotice(
        `Stored ${payload.ingestion.filename} (${(payload.ingestion.size_bytes / 1024 / 1024).toFixed(2)} MB). SHA-256 verified.`,
      )
      await loadDatasets()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GEO ingestion failed.')
    } finally {
      setIngesting(false)
    }
  }

  async function runDatasetQC(dataset: DatasetRecord) {
    const latestVersion = [...(dataset.dataset_versions ?? [])].sort(
      (a, b) => b.version - a.version,
    )[0]
    if (!latestVersion) {
      setError('This dataset has no registered file version to analyse.')
      return
    }

    setQcRunningId(dataset.id)
    setError('')
    setNotice('')
    try {
      const response = await authenticatedApiFetch(
        `${API_URL}/api/datasets/${encodeURIComponent(dataset.id)}/qc`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataset_version_id: latestVersion.id }),
        },
      )
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(payload.error || payload.detail || 'Dataset QC failed.')
      }
      setLastQCReport(payload as DatasetQCReport)
      const qc = payload.qc as Record<string, unknown>
      setNotice(
        `QC completed for ${dataset.accession} v${latestVersion.version}: ${String(qc.feature_count)} features, ${String(qc.sample_count)} samples.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dataset QC failed.')
    } finally {
      setQcRunningId('')
    }
  }

  async function downloadDataset(dataset: DatasetRecord) {
    setDownloadingId(dataset.id)
    setError('')
    try {
      const response = await authenticatedApiFetch(
        `${API_URL}/api/datasets/${encodeURIComponent(dataset.id)}/download-url`,
      )
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || payload.detail || 'Could not create download link.')
      window.open(payload.download_url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download dataset.')
    } finally {
      setDownloadingId('')
    }
  }

  return (
    <section className="border-y border-[#d6e0d1] bg-[#f9fbf6] px-5 py-14 md:px-8">
      <div className="mx-auto max-w-[1180px]">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#748b76]">
              Biological data workspace
            </p>
            <h2 className="text-3xl font-semibold tracking-[-0.04em] text-[#17301c] md:text-4xl">
              Dataset library
            </h2>
            <p className="mt-3 max-w-[650px] text-sm leading-6 text-[#657468]">
              Discover public GEO studies, select a processed file, and store a private, versioned copy for reproducible analysis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDatasets()}
            disabled={loadingDatasets}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#cbd8c8] px-4 py-2.5 text-xs font-semibold text-[#36523c] transition hover:bg-[#eef4e9] disabled:opacity-50"
          >
            <RefreshCw size={14} className={loadingDatasets ? 'animate-spin' : ''} />
            Refresh library
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="rounded-2xl border border-[#dce5d8] bg-white p-5 md:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#edf4e9] text-[#52745a]">
                <FileSearch size={19} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#203a26]">Find GEO datasets</h3>
                <p className="text-xs text-[#829087]">NCBI GEO study discovery</p>
              </div>
            </div>

            <form onSubmit={searchGeo} className="flex gap-2">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="e.g. breast cancer gene expression"
                className="min-w-0 flex-1 rounded-xl border border-[#dce5d8] bg-[#fbfcf9] px-4 py-3 text-sm text-[#24392a] outline-none transition focus:border-[#77977c]"
              />
              <button
                type="submit"
                disabled={loadingSearch || !query.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#24452d] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#315b3b] disabled:opacity-50"
              >
                {loadingSearch ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
                <span className="hidden sm:inline">Search</span>
              </button>
            </form>

            <div className="mt-5 space-y-2">
              {studies.map((study) => (
                <button
                  type="button"
                  key={study.accession}
                  onClick={() => void chooseStudy(study)}
                  className={`w-full rounded-xl border p-4 text-left transition ${selectedStudy?.accession === study.accession ? 'border-[#769779] bg-[#f1f6ed]' : 'border-[#e5ebe2] hover:border-[#c6d5c2] hover:bg-[#fafcf8]'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[10px] font-bold tracking-[0.12em] text-[#6b876d]">{study.accession}</span>
                    {study.samples && <span className="text-[10px] text-[#8a968b]">{study.samples} samples</span>}
                  </div>
                  <p className="mt-1 text-sm font-semibold leading-5 text-[#253b2a]">{study.title}</p>
                  {study.organism && <p className="mt-1 text-xs text-[#849087]">{study.organism}</p>}
                </button>
              ))}
              {!studies.length && !loadingSearch && (
                <div className="rounded-xl border border-dashed border-[#dce5d8] px-4 py-8 text-center text-xs text-[#8a968b]">
                  Search for a biological condition, organism, or experiment.
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-[#dce5d8] bg-white p-5 md:p-6">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#edf4e9] text-[#52745a]">
                  <FileArchive size={19} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#203a26]">Select processed data</h3>
                  <p className="text-xs text-[#829087]">Raw sequencing reads are excluded</p>
                </div>
              </div>

              {!selectedStudy && (
                <p className="rounded-xl bg-[#f7f9f5] p-4 text-xs leading-5 text-[#829087]">
                  Select a GEO study to inspect its available processed files.
                </p>
              )}
              {selectedStudy && (
                <>
                  <p className="mb-3 text-xs font-semibold text-[#36523c]">{selectedStudy.accession} · {selectedStudy.title}</p>
                  {loadingFiles ? (
                    <div className="flex items-center gap-2 py-6 text-xs text-[#829087]">
                      <Loader2 size={15} className="animate-spin" /> Loading available files...
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {files.map((file) => (
                        <label key={file.url} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${selectedFileUrl === file.url ? 'border-[#769779] bg-[#f1f6ed]' : 'border-[#e5ebe2] hover:bg-[#fafcf8]'}`}>
                          <input
                            type="radio"
                            name="geo-file"
                            value={file.url}
                            checked={selectedFileUrl === file.url}
                            onChange={() => setSelectedFileUrl(file.url)}
                            className="mt-1 accent-[#315b3b]"
                          />
                          <span className="min-w-0">
                            <span className="block break-all text-xs font-semibold text-[#314736]">{file.filename}</span>
                            <span className="mt-1 block text-[10px] uppercase tracking-[0.1em] text-[#89968a]">{file.file_type.replace('_', ' ')}</span>
                          </span>
                        </label>
                      ))}
                      {!files.length && <p className="text-xs text-[#829087]">No supported processed files found.</p>}
                    </div>
                  )}
                  <label className="mt-4 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#718273]">
                    Dataset license / usage terms (optional)
                    <input
                      value={license}
                      onChange={(event) => setLicense(event.target.value)}
                      placeholder="e.g. GEO terms or publication-specific license"
                      className="mt-2 w-full rounded-xl border border-[#dce5d8] bg-[#fbfcf9] px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-[#24392a] outline-none focus:border-[#77977c]"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void ingestSelectedStudy()}
                    disabled={!selectedFileUrl || ingesting || loadingFiles}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#24452d] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#315b3b] disabled:opacity-50"
                  >
                    {ingesting ? <Loader2 size={15} className="animate-spin" /> : <Database size={15} />}
                    {ingesting ? 'Downloading, validating and storing...' : 'Ingest selected dataset'}
                  </button>
                </>
              )}
            </div>

            <div className="rounded-2xl border border-[#dce5d8] bg-white p-5 md:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#edf4e9] text-[#52745a]">
                    <Database size={19} />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#203a26]">Your stored datasets</h3>
                    <p className="text-xs text-[#829087]">{datasets.length} dataset{datasets.length === 1 ? '' : 's'} loaded</p>
                  </div>
                </div>
                <ShieldCheck size={18} className="text-[#66856b]" />
              </div>
              {loadingDatasets ? (
                <LoadingSkeleton label="Loading dataset library" rows={2} className="py-2" />
              ) : datasets.length ? (
                <div className="space-y-2">
                  {datasets.map((dataset) => (
                    <div key={dataset.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#e5ebe2] p-3">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-xs font-semibold text-[#314736] [overflow-wrap:anywhere]">{dataset.title}</p>
                        <p className="mt-1 text-[10px] text-[#89968a]">{dataset.accession} · {dataset.lifecycle}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {dataset.source === 'ncbi_geo' && dataset.lifecycle === 'available' && (
                          <button
                            type="button"
                            onClick={() => void runDatasetQC(dataset)}
                            disabled={qcRunningId === dataset.id || !(dataset.dataset_versions?.length)}
                            className="rounded-full border border-[#cbd8c8] px-3 py-2 text-[10px] font-semibold text-[#36523c] hover:bg-[#eef4e9] disabled:opacity-50"
                          >
                            {qcRunningId === dataset.id ? 'Running QC…' : 'Run QC'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void downloadDataset(dataset)}
                          disabled={downloadingId === dataset.id}
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#dce5d8] text-[#52745a] hover:bg-[#edf4e9] disabled:opacity-50"
                          aria-label={`Download ${dataset.accession}`}
                        >
                          {downloadingId === dataset.id ? <Loader2 size={14} className="animate-spin" /> : <ArrowDownToLine size={14} />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-[#dce5d8] px-4 py-7 text-center text-xs text-[#8a968b]">
                  Your dataset library is empty. Discover a GEO study to get started.
                </p>
              )}
              {hasMoreDatasets && (
                <button
                  type="button"
                  onClick={() => void loadDatasets(false)}
                  disabled={loadingMoreDatasets}
                  className="mt-3 w-full rounded-xl border border-[#cbd8c8] px-4 py-2.5 text-xs font-semibold text-[#36523c] transition hover:bg-[#eef4e9] disabled:opacity-50"
                >
                  {loadingMoreDatasets ? 'Loading…' : 'Load more datasets'}
                </button>
              )}
            </div>
          </div>
        </div>

        {lastQCReport && (
          <div className="mt-5 rounded-2xl border border-[#dce5d8] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#314736]">Latest dataset QC report</p>
                <p className="mt-1 text-[10px] text-[#89968a]">
                  {lastQCReport.accession} · registered version {lastQCReport.version} · run {lastQCReport.analysis_run_id.slice(0, 8)}
                </p>
              </div>
              <span className="rounded-full bg-[#edf4e9] px-3 py-1 text-[10px] font-semibold text-[#456a4b]">Succeeded</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              {[
                ['Features', lastQCReport.qc.feature_count],
                ['Samples', lastQCReport.qc.sample_count],
                ['Missing cells', lastQCReport.qc.missing_cells],
                ['Numeric fraction', lastQCReport.qc.numeric_fraction],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl bg-[#f7f9f5] p-3">
                  <p className="text-[10px] text-[#829087]">{String(label)}</p>
                  <p className="mt-1 text-sm font-semibold text-[#314736]">{String(value ?? 'n/a')}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[10px] leading-5 text-[#89968a]">
              {String(lastQCReport.qc.interpretation_warning ?? '')}
            </p>
          </div>
        )}

        {lastPreview && (
          <div className="mt-5 overflow-hidden rounded-2xl border border-[#dce5d8] bg-white">
            <div className="border-b border-[#e5ebe2] px-5 py-4">
              <p className="text-xs font-semibold text-[#314736]">Series matrix quality preview</p>
              <p className="mt-1 text-[10px] text-[#89968a]">
                {String(lastPreview.feature_count ?? 0)} features · {String(lastPreview.sample_count ?? 0)} samples · numeric fraction {String(lastPreview.numeric_fraction ?? 'n/a')}
              </p>
            </div>
            <div className="overflow-x-auto p-4">
              <table className="min-w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr>
                    {(lastPreview.preview_columns as string[] | undefined)?.map((column) => (
                      <th key={column} className="border-b border-[#e5ebe2] px-3 py-2 font-semibold text-[#607365]">{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(lastPreview.preview_rows as string[][] | undefined)?.map((row, index) => (
                    <tr key={index}>
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="border-b border-[#f0f3ed] px-3 py-2 text-[#4b5d50]">{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(lastPreview.sample_metadata_preview as Array<{ sample_accession: string; title?: string | null; source_name?: string | null; characteristics?: string[] }> | undefined)?.length ? (
              <div className="border-t border-[#e5ebe2] px-5 py-4">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#718273]">Sample annotations · preview</p>
                <div className="space-y-2">
                  {(lastPreview.sample_metadata_preview as Array<{ sample_accession: string; title?: string | null; source_name?: string | null; characteristics?: string[] }>).slice(0, 5).map((sample) => (
                    <div key={sample.sample_accession} className="rounded-lg bg-[#f7f9f5] px-3 py-2">
                      <p className="text-[10px] font-semibold text-[#45634b]">{sample.sample_accession} · {sample.title || sample.source_name || 'Sample'}</p>
                      <p className="mt-1 text-[10px] leading-4 text-[#829087]">{(sample.characteristics ?? []).join(' · ')}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="px-5 pb-4 text-[10px] leading-5 text-[#89968a]">
              {String(lastPreview.interpretation_warning ?? '')}
            </p>
          </div>
        )}

        {(error || notice) && (
          <div className={`mt-5 flex items-start gap-2 rounded-xl border p-3 text-xs leading-5 ${error ? 'border-[#e7c8bf] bg-[#fff7f4] text-[#9b4b3a]' : 'border-[#d4e1cf] bg-[#f0f6ec] text-[#456a4b]'}`}>
            {error ? <AlertCircle size={15} className="mt-0.5 shrink-0" /> : <ShieldCheck size={15} className="mt-0.5 shrink-0" />}
            <span>{error || notice}</span>
          </div>
        )}

        <p className="mt-5 text-[10px] leading-5 text-[#89968a]">
          Files are stored privately under your account. Ingestion is capped at 100 MB per file. GEO processed values are not automatically treated as raw counts, and no model training occurs in this workflow.
        </p>
      </div>
    </section>
  )
}

export default DatasetLibrary
