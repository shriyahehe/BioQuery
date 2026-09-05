import { supabase } from './supabase'

export type SavePaperData = {
  pmid: string
  title: string
  authors: string | null
  journal: string | null
  publicationYear: string | null
  url: string
}

export async function savePaper(
  paper: SavePaperData,
) {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError) {
    throw new Error(userError.message)
  }

  if (!user) {
    throw new Error(
      'Please sign in before saving papers.',
    )
  }

  const { data, error } = await supabase
    .from('saved_papers')
    .insert({
      user_id: user.id,
      title: paper.title,
      authors: paper.authors,
      journal: paper.journal,
      publication_year: paper.publicationYear
        ? Number(paper.publicationYear)
        : null,
      pmid: paper.pmid,
      url: paper.url,
    })
    .select()
    .single()

  if (error) {
    throw new Error(
      `Unable to save paper: ${error.message}`,
    )
  }

  return data
}

export async function getSavedPaperIds(): Promise<
  string[]
> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return []
  }

  const { data, error } = await supabase
    .from('saved_papers')
    .select('pmid')
    .eq('user_id', user.id)

  if (error) {
    throw new Error(
      `Unable to load saved papers: ${error.message}`,
    )
  }

  return (
    data
      ?.map((paper) => paper.pmid)
      .filter(
        (pmid): pmid is string =>
          typeof pmid === 'string',
      ) ?? []
  )
}

export async function deleteSavedPaper(
  pmid: string,
) {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error(
      'Please sign in to manage saved papers.',
    )
  }

  const { error } = await supabase
    .from('saved_papers')
    .delete()
    .eq('user_id', user.id)
    .eq('pmid', pmid)

  if (error) {
    throw new Error(
      `Unable to remove paper: ${error.message}`,
    )
  }
}