import { useState, type FormEvent } from 'react'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dna,
  Download,
  Fingerprint,
  FlaskConical,
  Loader2,
  Microscope,
  RotateCcw,
} from 'lucide-react'

import { authenticatedApiFetch } from '../api'
import { API_URL } from '../lib/apiConfig'

type ProteinAnalysis = {
  identifier: string
  description: string
  sequence_length: number
  sequence_sha256: string
  molecular_weight_da: number
  theoretical_isoelectric_point: number
  instability_index: number
  aromaticity: number
  gravy: number
  charge_at_ph: number
  charge_ph: number
  secondary_structure_fraction: {
    helix: number
    turn: number
    sheet: number
  }
  software: Record<string, string>
  warnings: string[]
}

type ProteinResponse = {
  job: {
    job_id: string
    analysis_type: string
    dataset: { source: string; accession: string }
  }
  result: {
    source: string
    accession: string
    source_url: string
    analysis: ProteinAnalysis
  }
  provenance: {
    job_id: string
    pipeline_name: string
    pipeline_version: string
    status: string
    started_at?: string | null
    finished_at?: string | null
    parameters: Record<string, unknown>
    software_versions: Record<string, string>
    inputs: Array<{
      logical_name: string
      sha256: string
      size_bytes: number
      source: string
    }>
    warnings: string[]
  }
}

function formatNumber(value: number, digits = 2) {
  return new Intl.NumberFormat('en', { maximumFractionDigits: digits }).format(value)
}

function Metric({ label, value, unit, note }: { label: string; value: string; unit?: string; note?: string }) {
  return (
    <div className="min-w-0 border border-[#dce4d9] bg-white p-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#718071]">{label}</p>
      <p className="mt-2 break-words text-2xl font-semibold tracking-tight text-[#19321d]">
        {value}<span className="ml-1 text-xs font-normal text-[#718071]">{unit}</span>
      </p>
      {note && <p className="mt-1 text-[11px] leading-5 text-[#718071]">{note}</p>}
    </div>
  )
}

export default function ProteinAnalysisPanel() {
  const [accession, setAccession] = useState('P04637')
  const [ph, setPh] = useState('7.0')
  const [result, setResult] = useState<ProteinResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showProvenance, setShowProvenance] = useState(false)

  async function runAnalysis(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedAccession = accession.trim().toUpperCase()
    const numericPh = Number(ph)

    if (!normalizedAccession) {
      setError('Enter a UniProt accession.')
      return
    }
    if (!Number.isFinite(numericPh) || numericPh < 0 || numericPh > 14) {
      setError('Enter a pH value between 0 and 14.')
      return
    }

    setLoading(true)
    setError('')
    setResult(null)
    setShowProvenance(false)

    try {
      const response = await authenticatedApiFetch(`${API_URL}/api/protein/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accession: normalizedAccession, ph: numericPh }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.detail || data.error || 'Protein analysis failed.')
      }
      setResult(data as ProteinResponse)
      setAccession(normalizedAccession)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyse this protein right now.')
    } finally {
      setLoading(false)
    }
  }

  function downloadProvenance() {
    if (!result) return
    const blob = new Blob([JSON.stringify(result.provenance, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `bioquery-${result.result.accession}-provenance.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const analysis = result?.result.analysis
  const structure = analysis?.secondary_structure_fraction
  const structureRows = structure
    ? [
        { label: 'Helix', value: structure.helix },
        { label: 'Turn', value: structure.turn },
        { label: 'Sheet', value: structure.sheet },
      ]
    : []

  return (
    <section className="mx-auto w-full max-w-6xl px-6 pb-16" id="protein-analysis">
      <div className="overflow-hidden border border-[#d5ddd1] bg-[#fbfcf8]">
        <div className="flex flex-col gap-4 border-b border-[#dce3d8] px-6 py-6 md:flex-row md:items-end md:justify-between md:px-8">
          <div>
            <div className="mb-3 flex items-center gap-2 text-[#71836d]">
              <Dna size={15} />
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">Computational biology · 02</span>
            </div>
            <h2 className="font-serif text-3xl tracking-[-0.03em] text-[#19321d]">Protein Sequence Analysis</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#647064]">
              Retrieve a UniProtKB protein sequence and calculate reproducible physicochemical descriptors with Biopython.
            </p>
          </div>
          <a href="https://www.uniprot.org/" target="_blank" rel="noreferrer" className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#607c60] hover:text-[#234a2c]">
            Data source / UniProtKB ↗
          </a>
        </div>

        <form onSubmit={runAnalysis} className="grid gap-4 border-b border-[#dce3d8] p-5 md:grid-cols-[minmax(0,1fr)_150px_auto] md:items-end md:px-8">
          <label className="block">
            <span className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#657765]">UniProt accession</span>
            <input
              value={accession}
              onChange={(event) => setAccession(event.target.value)}
              placeholder="e.g. P04637"
              maxLength={20}
              autoCapitalize="characters"
              className="h-12 w-full border border-[#d5ddd1] bg-white px-3 text-sm text-[#263b2a] outline-none focus:border-[#789474]"
            />
            <span className="mt-1 block text-[11px] text-[#829087]">Try P04637 (human cellular tumour antigen p53).</span>
          </label>
          <label className="block">
            <span className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#657765]">Charge at pH</span>
            <input
              type="number"
              min="0"
              max="14"
              step="0.1"
              value={ph}
              onChange={(event) => setPh(event.target.value)}
              className="h-12 w-full border border-[#d5ddd1] bg-white px-3 text-sm text-[#263b2a] outline-none focus:border-[#789474]"
            />
          </label>
          <button type="submit" disabled={loading} className="inline-flex h-12 items-center justify-center gap-2 bg-[#234a2c] px-6 text-xs font-semibold uppercase tracking-[0.1em] text-white transition hover:bg-[#193b22] disabled:cursor-not-allowed disabled:opacity-60">
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Microscope size={15} />}
            {loading ? 'Analysing' : 'Run analysis'}
          </button>
        </form>

        {error && (
          <div role="alert" className="mx-5 mt-5 flex items-start gap-3 border border-[#e5c7c1] bg-[#fff7f5] p-4 text-sm text-[#963f36] md:mx-8">
            <AlertCircle size={17} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-6 text-center">
            <Loader2 size={25} className="animate-spin text-[#668b68]" />
            <p className="text-sm font-medium text-[#405744]">Retrieving sequence and calculating descriptors</p>
            <p className="text-xs text-[#829087]">UniProtKB request · Biopython analysis</p>
          </div>
        )}

        {!loading && !result && !error && (
          <div className="flex min-h-56 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#e8f0e5] text-[#527553]"><FlaskConical size={21} /></div>
            <p className="text-sm font-semibold text-[#314a35]">Ready to analyse a protein</p>
            <p className="mt-2 max-w-md text-xs leading-5 text-[#718071]">Enter a UniProt accession to calculate molecular weight, theoretical pI, instability index, hydropathicity, charge and secondary-structure propensities.</p>
          </div>
        )}

        {analysis && result && (
          <div className="space-y-6 p-5 md:p-8">
            <div className="flex flex-col gap-3 border-b border-[#dce3d8] pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#527553]">
                  <CheckCircle2 size={14} /> Analysis completed
                </div>
                <h3 className="text-xl font-semibold tracking-tight text-[#19321d]">{result.result.accession}</h3>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-[#647064]">{analysis.description || analysis.identifier}</p>
              </div>
              <a href={result.result.source_url} target="_blank" rel="noreferrer" className="shrink-0 text-xs font-semibold text-[#527553] hover:underline">Open UniProt record ↗</a>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric label="Sequence length" value={formatNumber(analysis.sequence_length, 0)} unit="aa" />
              <Metric label="Molecular weight" value={formatNumber(analysis.molecular_weight_da)} unit="Da" />
              <Metric label="Theoretical pI" value={formatNumber(analysis.theoretical_isoelectric_point)} />
              <Metric label="Instability index" value={formatNumber(analysis.instability_index)} note={analysis.instability_index > 40 ? 'Above conventional heuristic threshold' : 'Sequence-derived heuristic'} />
              <Metric label="GRAVY" value={formatNumber(analysis.gravy, 3)} note="Grand average of hydropathicity" />
              <Metric label="Aromaticity" value={formatNumber(analysis.aromaticity, 3)} />
              <Metric label={`Estimated charge at pH ${formatNumber(analysis.charge_ph, 1)}`} value={formatNumber(analysis.charge_at_ph)} />
              <Metric label="Sequence SHA-256" value={analysis.sequence_sha256.slice(0, 12)} note="Fingerprint · full hash in provenance" />
            </div>

            <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
              <div className="border border-[#dce4d9] bg-white p-5">
                <div className="mb-4 flex items-center gap-2 text-[#527553]"><Activity size={15} /><h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#405744]">Secondary structure propensities</h4></div>
                <div className="space-y-4">
                  {structureRows.map((item) => (
                    <div key={item.label}>
                      <div className="mb-1.5 flex justify-between text-xs text-[#526454]"><span>{item.label}</span><span>{formatNumber(item.value * 100, 1)}%</span></div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#edf1eb]"><div className="h-full rounded-full bg-[#668b68]" style={{ width: `${Math.max(0, Math.min(100, item.value * 100))}%` }} /></div>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-[11px] leading-5 text-[#829087]">Biopython propensity fractions. These are not experimentally determined structural assignments.</p>
              </div>

              <div className="border border-[#dce4d9] bg-white p-5">
                <div className="mb-3 flex items-center gap-2 text-[#527553]"><Fingerprint size={15} /><h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#405744]">Reproducibility</h4></div>
                <dl className="space-y-3 text-xs">
                  <div className="flex justify-between gap-4"><dt className="text-[#718071]">Pipeline</dt><dd className="text-right font-medium text-[#314a35]">{result.provenance.pipeline_name} v{result.provenance.pipeline_version}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-[#718071]">Job ID</dt><dd className="break-all text-right font-mono text-[10px] text-[#314a35]">{result.job.job_id}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-[#718071]">Software</dt><dd className="text-right font-medium text-[#314a35]">{Object.entries(analysis.software).map(([name, version]) => `${name} ${version}`).join(', ')}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-[#718071]">Status</dt><dd className="font-semibold text-[#28623b]">{result.provenance.status}</dd></div>
                </dl>
                <button type="button" onClick={downloadProvenance} className="mt-5 inline-flex min-h-10 items-center gap-2 border border-[#d5ddd1] px-3 text-xs font-semibold text-[#405744] transition hover:bg-[#eef3e9]"><Download size={14} /> Download provenance JSON</button>
              </div>
            </div>

            {analysis.warnings.length > 0 && (
              <div className="border border-[#eadbb8] bg-[#fffaf0] p-4">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#805b19]">Scientific caveats</p>
                <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-[#725a2e]">{analysis.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
              </div>
            )}

            <div className="border-t border-[#dce3d8] pt-4">
              <button type="button" onClick={() => setShowProvenance((value) => !value)} className="flex w-full items-center justify-between gap-3 py-2 text-left text-xs font-semibold uppercase tracking-[0.1em] text-[#405744]">
                <span>Full provenance record</span>{showProvenance ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {showProvenance && <pre className="mt-3 max-h-80 overflow-auto border border-[#dce4d9] bg-white p-4 text-[10px] leading-5 text-[#405044]">{JSON.stringify(result.provenance, null, 2)}</pre>}
            </div>
          </div>
        )}
      </div>
      <p className="mt-3 text-[11px] leading-5 text-[#829087]">All reported values are sequence-derived descriptors. They do not establish experimental structure, biological function, cellular localization, pathogenicity or in-vivo stability.</p>
    </section>
  )
}
