import { useMemo, useState, type FormEvent } from 'react'
import { Activity, ArrowUpRight, Loader2, Search } from 'lucide-react'

type TrendPoint = { year: number; count: number }
type ForecastPoint = {
  year: number
  predicted_count: number
  lower_bound: number
  upper_bound: number
}
type TrendResult = {
  query: string
  date_range: { start_year: number; end_year: number }
  source: string
  history: TrendPoint[]
  forecast: ForecastPoint[]
  metrics: {
    latest_year: number
    latest_count: number
    previous_year_count: number
    year_over_year_change_percent: number | null
    overall_change_percent: number | null
    average_annual_count: number
    direction: 'growing' | 'declining' | 'stable'
    linear_slope_per_year: number
  }
  method: string
  caveats: string[]
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

function formatCount(value: number) {
  return new Intl.NumberFormat('en', { notation: value >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value)
}

export default function TrendsPanel() {
  const [query, setQuery] = useState('')
  const [startYear, setStartYear] = useState('2015')
  const [endYear, setEndYear] = useState('2025')
  const [horizon, setHorizon] = useState('3')
  const [result, setResult] = useState<TrendResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const chartPoints = useMemo(() => {
    if (!result) return []
    return [
      ...result.history.map((point) => ({ year: point.year, value: point.count, kind: 'observed' as const })),
      ...result.forecast.map((point) => ({ year: point.year, value: point.predicted_count, kind: 'forecast' as const })),
    ]
  }, [result])
  const chartMax = Math.max(1, ...chartPoints.map((point) => point.value))

  async function runAnalysis(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!query.trim()) {
      setError('Enter a research topic or PubMed query.')
      return
    }
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const params = new URLSearchParams({
        q: query.trim(),
        start_year: startYear,
        end_year: endYear,
        forecast_years: horizon,
      })
      const response = await fetch(`${API_URL}/api/intelligence/trends?${params.toString()}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || data.detail || 'Trend analysis failed.')
      setResult(data as TrendResult)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyse this topic right now.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section id="research-intelligence" className="mx-auto w-full max-w-6xl px-6 pb-16">
      <div className="border border-[#d5ddd1] bg-[#fbfcf8]">
        <div className="flex flex-col gap-4 border-b border-[#dce3d8] px-6 py-6 md:flex-row md:items-end md:justify-between md:px-8">
          <div>
            <div className="mb-3 flex items-center gap-2 text-[#71836d]">
              <Activity size={15} />
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">Research intelligence · 01</span>
            </div>
            <h2 className="font-serif text-3xl tracking-[-0.03em] text-[#19321d]">Research Trend Predictor</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#647064]">
              Trace publication activity over time, compare momentum, and inspect a transparent baseline forecast from PubMed records.
            </p>
          </div>
          <span className="text-[10px] uppercase tracking-[0.15em] text-[#829087]">Data source / NCBI PubMed</span>
        </div>

        <form onSubmit={runAnalysis} className="grid gap-3 border-b border-[#dce3d8] p-5 md:grid-cols-[minmax(220px,1fr)_110px_110px_110px_auto] md:items-end md:px-8">
          <label className="block">
            <span className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#657765]">Research topic / PubMed query</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. CRISPR diagnostics" maxLength={250} className="h-11 w-full border border-[#d5ddd1] bg-white px-3 text-sm text-[#263b2a] outline-none focus:border-[#789474]" />
          </label>
          <label className="block">
            <span className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#657765]">From</span>
            <input type="number" min="1990" max="2025" value={startYear} onChange={(event) => setStartYear(event.target.value)} className="h-11 w-full border border-[#d5ddd1] bg-white px-3 text-sm outline-none focus:border-[#789474]" />
          </label>
          <label className="block">
            <span className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#657765]">Through</span>
            <input type="number" min="1992" max="2025" value={endYear} onChange={(event) => setEndYear(event.target.value)} className="h-11 w-full border border-[#d5ddd1] bg-white px-3 text-sm outline-none focus:border-[#789474]" />
          </label>
          <label className="block">
            <span className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#657765]">Forecast</span>
            <select value={horizon} onChange={(event) => setHorizon(event.target.value)} className="h-11 w-full border border-[#d5ddd1] bg-white px-3 text-sm outline-none focus:border-[#789474]">
              <option value="1">1 year</option><option value="2">2 years</option><option value="3">3 years</option><option value="4">4 years</option><option value="5">5 years</option>
            </select>
          </label>
          <button type="submit" disabled={loading} className="flex h-11 items-center justify-center gap-2 bg-[#294b2f] px-5 text-[10px] font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-[#1f3c25] disabled:opacity-60">
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
            {loading ? 'Analysing' : 'Analyse'}
          </button>
        </form>

        {error && <p role="alert" className="border-b border-[#ead7d1] bg-[#fff9f6] px-6 py-3 text-sm text-[#9a5b50] md:px-8">{error}</p>}

        {!result && !loading && (
          <div className="px-6 py-12 text-center md:px-8">
            <p className="font-serif text-xl text-[#344b37]">Follow the shape of a research field.</p>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#7a8879]">Enter a topic to retrieve annual publication counts directly from PubMed. Try “CRISPR diagnostics” or “single-cell RNA sequencing”.</p>
          </div>
        )}

        {loading && <div className="flex items-center justify-center gap-3 px-6 py-16 text-sm text-[#657765]"><Loader2 size={17} className="animate-spin" />Retrieving annual publication counts from PubMed…</div>}

        {result && (
          <div className="p-5 md:p-8">
            <div className="mb-7 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7a8a78]">Analysis subject</p>
                <h3 className="mt-1 font-serif text-2xl text-[#203b25]">{result.query}</h3>
                <p className="mt-1 text-xs text-[#7d8a7d]">{result.date_range.start_year}–{result.date_range.end_year} · {result.history.length} annual observations · {result.source}</p>
              </div>
              <span className={`border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${result.metrics.direction === 'growing' ? 'border-[#c7d8c3] bg-[#f0f5ed] text-[#476b49]' : result.metrics.direction === 'declining' ? 'border-[#e4d2cb] bg-[#faf2ef] text-[#8b5a4e]' : 'border-[#d9ded4] bg-[#f5f6f1] text-[#687467]'}`}>{result.metrics.direction} field activity</span>
            </div>

            <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric label={`PubMed records · ${result.metrics.latest_year}`} value={formatCount(result.metrics.latest_count)} note="Latest complete year" />
              <Metric label="Year-on-year change" value={result.metrics.year_over_year_change_percent === null ? '—' : `${result.metrics.year_over_year_change_percent > 0 ? '+' : ''}${result.metrics.year_over_year_change_percent}%`} note="Compared with previous year" />
              <Metric label="Long-range change" value={result.metrics.overall_change_percent === null ? '—' : `${result.metrics.overall_change_percent > 0 ? '+' : ''}${result.metrics.overall_change_percent}%`} note="First vs. latest year" />
              <Metric label="Average per year" value={formatCount(result.metrics.average_annual_count)} note="Across selected period" />
            </div>

            <div className="border border-[#dce3d8] bg-[#f8faf5] p-4 md:p-6">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6e806d]">Publication activity</p>
                  <p className="mt-1 text-xs text-[#899487]">Observed annual counts and linear projection</p>
                </div>
                <div className="flex gap-4 text-[10px] uppercase tracking-[0.1em] text-[#718071]"><span className="flex items-center gap-1.5"><i className="h-2 w-2 bg-[#547b57]" />Observed</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 bg-[#b4c6a8]" />Forecast</span></div>
              </div>
              <div className="flex h-56 items-end gap-1 sm:gap-2">
                {chartPoints.map((point) => (
                  <div key={point.year} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                    <span className="text-[9px] tabular-nums text-[#7b897a]">{formatCount(point.value)}</span>
                    <div className="flex h-[72%] w-full items-end">
                      <div title={`${point.year}: ${point.value.toLocaleString()} records`} className={`w-full min-w-[5px] ${point.kind === 'observed' ? 'bg-[#547b57]' : 'border border-dashed border-[#93ad89] bg-[#dce7d4]'}`} style={{ height: `${Math.max(2, point.value / chartMax * 100)}%` }} />
                    </div>
                    <span className="text-[9px] tabular-nums text-[#879285]">{point.year}</span>
                  </div>
                ))}
              </div>
              <p className="mt-5 border-t border-[#dce3d8] pt-4 text-xs leading-5 text-[#758274]">The shaded bars are model estimates, not observed PubMed records. They extend the historical linear trend and should be treated as directional.</p>
            </div>

            <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1fr]">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6e806d]">Forecast detail</p>
                <div className="mt-3 divide-y divide-[#e1e7dd] border-y border-[#e1e7dd]">
                  {result.forecast.map((point) => <div key={point.year} className="flex items-center justify-between py-3 text-sm"><span className="font-medium text-[#334a36]">{point.year}</span><span className="tabular-nums text-[#334a36]">{formatCount(point.predicted_count)} <span className="ml-2 text-xs text-[#879285]">({formatCount(point.lower_bound)}–{formatCount(point.upper_bound)})</span></span></div>)}
                </div>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6e806d]">Model note</p>
                <p className="mt-3 text-sm leading-6 text-[#657365]">{result.method}</p>
                <p className="mt-2 text-xs leading-5 text-[#879285]">This first release uses a deliberately simple baseline. Later iterations can compare models and validate forecast accuracy on held-out years.</p>
              </div>
            </div>

            <div className="mt-7 border-t border-[#dce3d8] pt-5">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6e806d]">Interpret with care</p>
              <ul className="space-y-1.5">{result.caveats.map((item) => <li key={item} className="flex gap-2 text-xs leading-5 text-[#7b887a]"><span>—</span><span>{item}</span></li>)}</ul>
              <a href={`https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(result.query)}`} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#526d53] hover:text-[#294b2f]">Open query in PubMed <ArrowUpRight size={13} /></a>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="border border-[#dce3d8] bg-white px-4 py-4"><p className="text-[9px] font-semibold uppercase tracking-[0.13em] text-[#849184]">{label}</p><p className="mt-2 font-serif text-2xl tabular-nums text-[#29452e]">{value}</p><p className="mt-1 text-[10px] text-[#9aa397]">{note}</p></div>
}
