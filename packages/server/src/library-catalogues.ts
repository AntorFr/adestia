/**
 * Declaring, setting and removing a catalogue — the one place the rules live, so
 * the routes and the agent's tools (AD-55, AD-56) can only answer the same way.
 *
 * Each function answers `{status, body}`: a route sends it, a tool reads it.
 * The token is reported (`hasToken`), never returned.
 */

import type { LibraryCatalogue, LibraryView } from '@antorfr/adestia-schemas'

import type { LibraryStore } from './library-store.js'

export interface Answer {
  readonly status: number
  readonly body?: unknown
}

export const answer = (status: number, body?: unknown): Answer => (body === undefined ? { status } : { status, body })

/** A catalogue as the browser sees it: the token is reported, never returned. */
export function publicCatalogue(catalogue: LibraryCatalogue): LibraryView {
  return {
    id: catalogue.id,
    repo: catalogue.repo,
    ref: catalogue.ref,
    hasToken: catalogue.token !== undefined,
    autoUpdate: catalogue.autoUpdate,
  }
}

/** A folder name derived from the address: `https://host/org/name.git` → `name`. */
function idFromRepo(repo: string): string {
  const last = repo.replace(/[/\\]+$/, '').split(/[/\\:]/).pop() ?? ''
  const cleaned = last
    .replace(/\.git$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^[-.]+|-+$/g, '')
  return cleaned === '' ? 'catalogue' : cleaned
}

const VALID_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/

export async function addCatalogue(
  store: LibraryStore,
  body: { repo?: unknown; ref?: unknown; token?: unknown; id?: unknown; autoUpdate?: unknown } | undefined,
): Promise<Answer> {
  const { repo, ref, token, id: requested, autoUpdate } = body ?? {}
  if (typeof repo !== 'string' || repo.trim() === '') return answer(400, { error: 'repo is required' })
  // No default, for the reason a plugin source has none: what is fetched
  // is chosen, not whatever the default branch happens to be today.
  if (typeof ref !== 'string' || ref.trim() === '') return answer(400, { error: 'ref is required' })
  // Git would take either as an option (`--upload-pack=<cmd>` runs one).
  if (repo.trim().startsWith('-')) return answer(400, { error: 'repo must not begin with "-"' })
  if (ref.trim().startsWith('-')) return answer(400, { error: 'ref must not begin with "-"' })
  if (token !== undefined && (typeof token !== 'string' || token === '')) {
    return answer(400, { error: 'token must be a non-empty string' })
  }
  if (requested !== undefined && (typeof requested !== 'string' || !VALID_ID.test(requested))) {
    return answer(400, { error: 'id must be a plain name' })
  }
  if (autoUpdate !== undefined && typeof autoUpdate !== 'boolean') {
    return answer(400, { error: 'autoUpdate must be true or false' })
  }
  const id = (requested as string | undefined) ?? idFromRepo(repo.trim())

  const created = await store.update((current) => {
    if (current.catalogues.some((candidate) => candidate.id === id)) {
      return { store: current, result: undefined }
    }
    const catalogue: LibraryCatalogue = {
      id,
      repo: repo.trim(),
      ref: ref.trim(),
      ...(typeof token === 'string' ? { token } : {}),
      autoUpdate: autoUpdate === true,
    }
    return { store: { ...current, catalogues: [...current.catalogues, catalogue] }, result: catalogue }
  })
  if (!created) return answer(409, { error: `a catalogue "${id}" is already declared` })
  return answer(201, publicCatalogue(created))
}

/** Stored only: what `autoUpdate` does belongs to the tranche of the updates. */
export async function setCatalogue(
  store: LibraryStore,
  id: string,
  body: { autoUpdate?: unknown } | undefined,
): Promise<Answer> {
  const autoUpdate = body?.autoUpdate
  if (typeof autoUpdate !== 'boolean') return answer(400, { error: 'autoUpdate must be true or false' })
  const changed = await store.update((current) => {
    const catalogue = current.catalogues.find((candidate) => candidate.id === id)
    if (!catalogue) return { store: current, result: undefined }
    const next: LibraryCatalogue = { ...catalogue, autoUpdate }
    return {
      store: { ...current, catalogues: current.catalogues.map((entry) => (entry.id === id ? next : entry)) },
      result: next,
    }
  })
  if (!changed) return answer(404, { error: 'no such catalogue' })
  return answer(200, publicCatalogue(changed))
}

/** Refused while a component imported from it is still there: its files could never be withdrawn again. */
export async function removeCatalogue(store: LibraryStore, id: string): Promise<Answer> {
  const outcome = await store.update<{ missing?: true; components?: { kind: string; name: string }[] }>((current) => {
    const catalogue = current.catalogues.find((candidate) => candidate.id === id)
    if (!catalogue) return { store: current, result: { missing: true } }
    const using = current.imports.filter((entry) => entry.catalogue === id)
    if (using.length > 0) {
      return {
        store: current,
        result: { components: using.map((entry) => ({ kind: entry.kind, name: entry.name })) },
      }
    }
    return {
      store: { ...current, catalogues: current.catalogues.filter((candidate) => candidate.id !== id) },
      result: {},
    }
  })
  if (outcome.missing) return answer(404, { error: 'no such catalogue' })
  if (outcome.components) return answer(409, { error: 'in-use', components: outcome.components })
  return answer(204)
}
