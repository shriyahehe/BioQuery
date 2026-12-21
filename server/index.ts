import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import { createSupabaseAuthMiddleware, createUserRateLimiter } from './security'

dotenv.config()

const app = express()
const PORT = Number(process.env.PORT) || 5000
const FRONTEND_ORIGINS = (process.env.FRONTEND_ORIGINS || 'https://bio-query-nine.vercel.app')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

app.use(cors({
  origin(origin, callback) {
    if (!origin || FRONTEND_ORIGINS.includes(origin)) {
      callback(null, true)
      return
    }
    callback(new Error('Origin is not allowed by CORS'))
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))
app.use(express.json({ limit: '1mb' }))

const GEMINI_API_KEY = process.env.GEMINI_API_KEY
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\\/+$/, '')
const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY
  || process.env.SUPABASE_ANON_KEY
  || process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const requireAuthenticatedUser = createSupabaseAuthMiddleware({
  supabaseUrl: SUPABASE_URL,
  publishableKey: SUPABASE_PUBLISHABLE_KEY || '',
})
const limitAiRequests = createUserRateLimiter({ maxRequests: 8, windowMs: 60_000, maxUsers: 10_000 })

function isText(value: unknown, maxLength: number, required = false): value is string {
  return typeof value === 'string'
    && value.length <= maxLength
    && (!required || value.trim().length > 0)
}

function isValidPaperInput(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false
  const paper = body as Record<string, unknown>
  return isText(paper.title, 1000, true)
    && isText(paper.abstract, 50_000, true)
    && (paper.authors == null || isText(paper.authors, 5000))
    && (paper.journal == null || isText(paper.journal, 1000))
    && (paper.publication_year == null || isText(paper.publication_year, 20))
}

app.use('/api/ai', requireAuthenticatedUser, limitAiRequests)

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash'
const GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.6-flash'

const RETRYABLE_GEMINI_STATUSES = new Set([429, 500, 502, 503, 504])

// Retry temporary overload/server errors against one model.
async function fetchGeminiWithRetry(
  body: Record<string, unknown>,
  model: string,
  maxAttempts = 3,
): Promise<Response> {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': GEMINI_API_KEY as string,
        },
        body: JSON.stringify(body),
      },
    )

    if (response.ok || !RETRYABLE_GEMINI_STATUSES.has(response.status) || attempt === maxAttempts) {
      return response
    }

    const retryAfterHeader = response.headers.get('retry-after')
    const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : NaN
    const waitMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds >= 0
      ? Math.min(retryAfterSeconds * 1000, 5000)
      : attempt * 1000

    await response.text()
    console.warn(`Gemini model ${model} returned HTTP ${response.status}; retrying attempt ${attempt + 1}/${maxAttempts} in ${waitMs}ms.`)
    await new Promise((resolve) => setTimeout(resolve, waitMs))
  }

  throw new Error(`Gemini model ${model} failed after retries.`)
}

// Try the fallback model if the primary is overloaded or temporarily unavailable.
async function fetchGeminiWithFallback(
  body: Record<string, unknown>,
): Promise<Response> {
  let primaryResponse: Response | undefined

  try {
    primaryResponse = await fetchGeminiWithRetry(body, GEMINI_MODEL)
  } catch (error) {
    console.warn(`Primary Gemini model ${GEMINI_MODEL} failed; switching to ${GEMINI_FALLBACK_MODEL}.`, error)
  }

  if (primaryResponse?.ok) {
    return primaryResponse
  }

  if (primaryResponse && !RETRYABLE_GEMINI_STATUSES.has(primaryResponse.status)) {
    return primaryResponse
  }

  if (primaryResponse) {
    console.warn(`Primary Gemini model ${GEMINI_MODEL} remained unavailable after retries; switching to ${GEMINI_FALLBACK_MODEL}.`)
  }

  return fetchGeminiWithRetry(body, GEMINI_FALLBACK_MODEL)
}

// --------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'BioQuery API',
  })
})

// --------------------------------------------------
// PUBMED SEARCH
// --------------------------------------------------

app.get('/api/pubmed/search', async (req, res) => {
  try {
    const query = String(req.query.q || '').trim()

    if (!query) {
      return res.status(400).json({
        error: 'Search query is required.',
      })
    }

    const searchUrl =
      `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi` +
      `?db=pubmed` +
      `&term=${encodeURIComponent(query)}` +
      `&retmode=json` +
      `&retmax=10`

    const searchResponse = await fetch(searchUrl)

    if (!searchResponse.ok) {
      throw new Error(
        'PubMed search request failed.',
      )
    }

    const searchData = await searchResponse.json()

    const ids =
      searchData?.esearchresult?.idlist || []

    if (ids.length === 0) {
      return res.json({
        count: 0,
        papers: [],
      })
    }

    const summaryUrl =
      `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi` +
      `?db=pubmed` +
      `&id=${ids.join(',')}` +
      `&retmode=json`

    const summaryResponse =
      await fetch(summaryUrl)

    if (!summaryResponse.ok) {
      throw new Error(
        'PubMed summary request failed.',
      )
    }

    const summaryData =
      await summaryResponse.json()

    const papers = ids.map((pmid: string) => {
      const item =
        summaryData?.result?.[pmid]

      const authors =
        item?.authors
          ?.map(
            (author: {
              name?: string
            }) => author.name,
          )
          .filter(Boolean)
          .join(', ') || null

      return {
        pmid,
        title:
          item?.title ||
          'Untitled paper',
        authors,
        journal:
          item?.fulljournalname ||
          item?.source ||
          null,
        publication_year:
          item?.pubdate
            ? String(item.pubdate).slice(0, 4)
            : null,
        url:
          `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      }
    })

    return res.json({
      count: papers.length,
      papers,
    })
  } catch (error) {
    console.error(
      'PubMed search error:',
      error,
    )

    return res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : 'PubMed search failed.',
    })
  }
})

// --------------------------------------------------
// PUBMED PAPER DETAILS
// --------------------------------------------------

app.get(
  '/api/pubmed/paper/:pmid',
  async (req, res) => {
    try {
      const pmid = String(
        req.params.pmid || '',
      ).trim()

      if (!pmid) {
        return res.status(400).json({
          error: 'PMID is required.',
        })
      }

      const url =
        `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi` +
        `?db=pubmed` +
        `&id=${encodeURIComponent(pmid)}` +
        `&retmode=xml`

      const response = await fetch(url)

      if (!response.ok) {
        throw new Error(
          'PubMed paper request failed.',
        )
      }

      const xml = await response.text()

      const getTag = (
        tag: string,
      ): string | null => {
        const regex = new RegExp(
          `<${tag}[^>]*>([\\s\\S]*?)</${tag}>`,
          'i',
        )

        const match = xml.match(regex)

        if (!match?.[1]) {
          return null
        }

        return match[1]
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      }

      const title =
        getTag('ArticleTitle') ||
        'Untitled paper'

      const abstractMatches = [
        ...xml.matchAll(
          /<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/gi,
        ),
      ]

      const abstract =
        abstractMatches.length > 0
          ? abstractMatches
              .map((match) =>
                match[1]
                  .replace(
                    /<[^>]+>/g,
                    ' ',
                  )
                  .replace(
                    /\s+/g,
                    ' ',
                  )
                  .trim(),
              )
              .join('\n\n')
          : null

      const authorMatches = [
        ...xml.matchAll(
          /<Author\b[^>]*>([\s\S]*?)<\/Author>/gi,
        ),
      ]

      const authors =
        authorMatches.length > 0
          ? authorMatches
              .map((match) => {
                const block =
                  match[1]

                const lastName =
                  block.match(
                    /<LastName>(.*?)<\/LastName>/i,
                  )?.[1]

                const initials =
                  block.match(
                    /<Initials>(.*?)<\/Initials>/i,
                  )?.[1]

                if (!lastName) {
                  return null
                }

                return initials
                  ? `${lastName} ${initials}`
                  : lastName
              })
              .filter(Boolean)
              .join(', ')
          : null

      const journal =
        getTag('Title')

      const publicationDate =
        xml.match(
          /<PubDate[^>]*>([\s\S]*?)<\/PubDate>/i,
        )?.[1]
          ?.replace(
            /<[^>]+>/g,
            ' ',
          )
          .replace(
            /\s+/g,
            ' ',
          )
          .trim() || null

      const publicationYear =
        publicationDate
          ?.match(/\b(19|20)\d{2}\b/)?.[0] ||
        null

      return res.json({
        pmid,
        title,
        abstract,
        authors,
        journal,
        publication_year:
          publicationYear,
        url:
          `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      })
    } catch (error) {
      console.error(
        'PubMed paper error:',
        error,
      )

      return res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Unable to retrieve PubMed paper.',
      })
    }
  },
)

// --------------------------------------------------
// AI PAPER ANALYSIS
// --------------------------------------------------

app.post(
  '/api/ai/analyze-paper',
  async (req, res) => {
    try {
      if (!GEMINI_API_KEY) {
        return res.status(500).json({
          error:
            'GEMINI_API_KEY is missing from the server environment.',
        })
      }

      const {
        title,
        authors,
        journal,
        publication_year,
        abstract,
      } = req.body || {}

      if (!isValidPaperInput(req.body)) {
        return res.status(400).json({ error: 'Paper details are missing or invalid.' })
      }

      const prompt = `
You are BioQuery, a biomedical research analysis assistant.

Analyze the following scientific paper using ONLY the information provided.

Paper title:
${title}

Authors:
${authors || 'Not available'}

Journal:
${journal || 'Not available'}

Publication year:
${publication_year || 'Not available'}

Abstract:
${abstract}

Return a concise but scientifically useful analysis with exactly these sections:

RESEARCH QUESTION
KEY FINDINGS
METHODS
LIMITATIONS
RESEARCH GAP
WHY IT MATTERS
RESEARCH DIRECTIONS

For RESEARCH DIRECTIONS:
- Suggest 2 to 4 concrete possible next-step research directions.
- Base them on findings, limitations, and gaps actually supported by the paper.
- Possible directions can involve experiments, datasets, computational or bioinformatics analyses, or biological questions.
- Do not invent results or claim that a proposed study has already been performed.
- Clearly frame directions as proposed future work.

Use clear scientific language appropriate for a university biomedical/bioinformatics student.
Avoid unnecessary jargon.
Do not use LaTeX formatting.
`

      const response = await fetchGeminiWithFallback({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: prompt,
              },
            ],
          },
        ],
        generationConfig: {
          thinkingConfig: {
            thinkingLevel: 'low',
          },
        },
      })

      const data =
        await response.json()

      if (!response.ok) {
        console.error(
          'Gemini error:',
          data,
        )

        console.error('Gemini analysis failed with HTTP %s.', response.status)
        return res.status(502).json({ error: 'AI analysis is temporarily unavailable.' })
      }

      const analysis =
        data?.candidates?.[0]?.content?.parts
          ?.map(
            (part: {
              text?: string
            }) => part.text,
          )
          .filter(Boolean)
          .join('\n') || ''

      if (!analysis) {
        return res.status(500).json({
          error:
            'Gemini returned an empty analysis.',
        })
      }

      return res.json({
        analysis,
      })
    } catch (error) {
      console.error(
        'AI analysis error:',
        error,
      )

      return res.status(500).json({ error: 'AI analysis failed. Please try again.' })
    }
  },
)

// --------------------------------------------------
// AI RESEARCH PLAN
// --------------------------------------------------

app.post(
  '/api/ai/research-plan',
  async (req, res) => {
    try {
      if (!GEMINI_API_KEY) {
        return res.status(500).json({
          error:
            'GEMINI_API_KEY is missing from the server environment.',
        })
      }

      const {
        title,
        authors,
        journal,
        publication_year,
        abstract,
        direction,
      } = req.body || {}

      if (!isValidPaperInput(req.body) || !isText(direction, 5000, true)) {
        return res.status(400).json({ error: 'Paper details and research direction are missing or invalid.' })
      }

      const prompt = `
You are BioQuery, a biomedical research planning assistant.

The user has read the scientific paper below and wants to explore ONE possible research direction.

IMPORTANT:
Create a realistic proposed research plan.
Do NOT pretend the proposed work has already been performed.
Do NOT invent findings.
Clearly distinguish known information from proposed work.

PAPER

Title:
${title}

Authors:
${authors || 'Not available'}

Journal:
${journal || 'Not available'}

Publication year:
${publication_year || 'Not available'}

Abstract:
${abstract}

SELECTED RESEARCH DIRECTION:
${direction}

Create a concise but useful research plan for a university-level biomedical or bioinformatics researcher.

The plan should explain:
- what question could be investigated
- what hypothesis could be tested
- what the main objectives would be
- what data would be needed
- how the study could be performed
- what computational or bioinformatics analyses could be appropriate
- what outcomes might be measured
- what limitations should be considered
- what the next practical steps would be

Keep proposed methods realistic and directly connected to the paper and selected direction.
`

      const response = await fetchGeminiWithFallback({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: prompt,
              },
            ],
          },
        ],
        generationConfig: {
          thinkingConfig: {
            thinkingLevel: 'low',
          },
          maxOutputTokens: 1800,
          responseMimeType: 'application/json',
          responseJsonSchema: {
            type: 'object',
            properties: {
              research_question: { type: 'string', description: 'The main research question proposed for this study.' },
              hypothesis: { type: 'string', description: 'A testable hypothesis for the proposed study.' },
              objectives: { type: 'array', items: { type: 'string' }, description: 'Two to four concrete research objectives.' },
              data_requirements: { type: 'array', items: { type: 'string' }, description: 'Datasets, samples, clinical information, genomic data, or other information that would be needed.' },
              methodology: { type: 'array', items: { type: 'string' }, description: 'Step-by-step proposed methodology.' },
              bioinformatics_approach: { type: 'array', items: { type: 'string' }, description: 'Relevant computational or bioinformatics analyses.' },
              expected_outcomes: { type: 'array', items: { type: 'string' }, description: 'Potential outcomes or measurements, clearly framed as expected possibilities.' },
              limitations: { type: 'array', items: { type: 'string' }, description: 'Potential limitations, biases, or practical challenges.' },
              next_steps: { type: 'array', items: { type: 'string' }, description: 'Concrete actions the researcher could take next.' },
            },
            required: [
              'research_question',
              'hypothesis',
              'objectives',
              'data_requirements',
              'methodology',
              'bioinformatics_approach',
              'expected_outcomes',
              'limitations',
              'next_steps',
            ],
            additionalProperties: false,
          },
        },
      })

      const data =
        await response.json()

      if (!response.ok) {
        console.error(
          'Gemini research plan error:',
          data,
        )

        console.error('Gemini research plan failed with HTTP %s.', response.status)
        return res.status(502).json({ error: 'Research plan generation is temporarily unavailable.' })
      }

      const rawText =
        data?.candidates?.[0]?.content?.parts
          ?.map(
            (part: {
              text?: string
            }) => part.text,
          )
          .filter(Boolean)
          .join('') || ''

      if (!rawText) {
        return res.status(500).json({
          error:
            'Gemini returned an empty research plan.',
        })
      }

      let researchPlan

      try {
        researchPlan =
          JSON.parse(rawText)
      } catch {
        console.error('Gemini returned invalid research-plan JSON.')

        return res.status(500).json({
          error:
            'Gemini returned an invalid research plan.',
        })
      }

      return res.json({
        researchPlan,
      })
    } catch (error) {
      console.error(
        'Research plan error:',
        error,
      )

      return res.status(500).json({ error: 'Research plan generation failed. Please try again.' })
    }
  },
)

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

app.listen(PORT, () => {
  console.log(
    `BioQuery API running on http://localhost:${PORT}`,
  )
})