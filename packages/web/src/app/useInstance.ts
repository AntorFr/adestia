/**
 * The instance, asked once: what it is, its skin, its plugins, its pages —
 * and the page index kept live after that.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

import type { BlockComponents } from '../editor/Reader.js'
import { browserEnvironment, loadPlugins, type LoadedPlugin, type PluginDescriptor } from '../plugins/loader.js'
import { makePageEditor } from '../plugins/PageEditor.js'
import { wordsFor } from '../plugins/words.js'
import { resolveLocale, translator } from './i18n.js'
import { followChanges } from './live.js'
import { requestJson } from './request.js'
import type { FolderSettingsMap, IndexEntry, StoreInfo } from './sections.js'
import { browserSkinEnvironment, loadSkin, type Skin, type SkinDescriptor, type SkinSlots } from './skin.js'

export interface InstanceInfo {
  /**
   * Which build of Adestia is serving this page. Absent from a checkout —
   * the server sends it only when the image was stamped with a tag.
   */
  readonly version?: string
  readonly driver: { label: string; cliVersion: string; capabilities: readonly string[] }
  readonly auth: { mode: string }
  /** What the operator called this instance. Set only when they called it anything. */
  readonly name?: string
  /** Set only when the operator configured one; the browser decides otherwise. */
  readonly locale?: string
  readonly user: { userId: string; displayName: string } | null
  readonly skin: SkinDescriptor
  readonly plugins: readonly PluginDescriptor[]
  readonly pluginProblems: readonly {
    code?: string
    params?: Record<string, string>
    id: string
    reason: string
    /** Absent means refused — see the server's `DiscoveryProblem`. */
    severity?: 'refused' | 'degraded'
  }[]
  /**
   * The background reach in trouble: servers granted to caller-less turns
   * whose token could not be minted. Absent means healthy — see the
   * server's `BackgroundTrouble` for the codes.
   */
  readonly backgroundTrouble?: {
    code: 'no-rebound' | 'nobody-connected' | 'several-people' | 'mint-failed'
    since: number
    servers: readonly string[]
  }
  readonly turns: { max: number; running: number }
  /** Present when the instance names a signing façade — see `signatures:`. */
  readonly signatures?: { embed: boolean }
}

export interface InstanceOptions {
  readonly fetchImpl: typeof fetch
  /** The change feed's link, for the server-reach layer (AD-27). */
  readonly onLink?: (up: boolean) => void
  readonly openPage: (path: string, store?: string) => void
  /** The chat's channel, read at call time: it mounts after this runs. */
  readonly askRef: { readonly current: ((prompt: string) => void) | undefined }
  readonly composeRef: { readonly current: ((text: string) => void) | undefined }
  /** The blocks the active plugins draw, read at call time for the same reason. */
  readonly blocksRef: { readonly current: BlockComponents }
  /** What the open plugin says about the screen it is showing. */
  readonly onTrail: (id: string, crumbs: readonly { label: string; route?: string }[]) => void
}

export function useInstance({ fetchImpl, onLink, openPage, askRef, composeRef, blocksRef, onTrail }: InstanceOptions) {
  const [instance, setInstance] = useState<InstanceInfo | undefined>()
  const [failures, setFailures] = useState<readonly { id: string; reason: string }[]>([])
  const [fatal, setFatal] = useState<string | undefined>()
  /** The first start failed on the network itself (a thrown fetch), not on an HTTP status. */
  const [offline, setOffline] = useState(false)
  const [needsLogin, setNeedsLogin] = useState<'signin' | 'refused' | undefined>()
  /** Who the refused sign-in was, when the server remembers it (`GET /auth/refused`). */
  const [refusedName, setRefusedName] = useState<string | undefined>()
  const [pages, setPages] = useState<readonly IndexEntry[]>([])
  // A hint for drawing, not a permission: the write stays the verdict.
  const [writableFolders, setWritableFolders] = useState<readonly string[]>([])
  const [folders, setFolders] = useState<readonly string[]>([])
  /** The `.folder.md` of each folder that has one (AD-40): its title, icon, colour and owner. */
  const [folderSettings, setFolderSettings] = useState<FolderSettingsMap>({})
  /**
   * The stores this instance composes — empty when it has only one, which is
   * how the shell knows there is no provenance to draw.
   */
  const [stores, setStores] = useState<readonly StoreInfo[]>([])
  /**
   * The last batch of the change feed, for the open page (AD-21). One stream:
   * the index above and this are read from the same `followChanges`.
   */
  const [pageChanges, setPageChanges] = useState<{ seq: number; paths: readonly string[] }>({ seq: 0, paths: [] })
  const [skin, setSkin] = useState<Skin & SkinSlots>({})
  const [skinScheme, setSkinScheme] = useState<'light' | 'dark' | undefined>(undefined)
  const [loaded, setLoaded] = useState<readonly LoadedPlugin[]>([])
  /**
   * False until the plugins are loaded AND the first index request has answered
   * — answer or failure: a failed index is "ready, empty".
   */
  const [ready, setReady] = useState(false)
  /** True only when the index ANSWERED: a failed one leaves E-3 on its loading row (B-18). */
  const [indexed, setIndexed] = useState(false)
  /** True when the index request was answered with a failure and no index has been read yet (E-synthese-1 shows its error line). */
  const [indexFailed, setIndexFailed] = useState(false)
  /**
   * The same list, readable the instant it exists.
   *
   * The page editor lent to plugins is built BEFORE they load, and a plugin
   * embedding it draws blocks its own manifest declared: the words for those
   * have to be reachable without waiting for a re-render.
   */
  const loadedRef = useRef<readonly LoadedPlugin[]>([])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        // Before the instance answers there is no operator locale: the browser's speaks.
        const say = translator(
          resolveLocale(undefined, typeof navigator === 'undefined' ? undefined : navigator.language),
        )
        const response = await requestJson<InstanceInfo>(fetchImpl, '/api/instance', undefined, say)
        if (response.status === 401) {
          // Not an error to display: it means "sign in", and showing a status
          // code instead leaves the user reading a number with no way forward.
          // Unless this browser was just refused: then the server kept who it was.
          const who = await requestJson<{ displayName?: string }>(fetchImpl, '/auth/refused', undefined, say).catch(
            () => undefined,
          )
          if (cancelled) return
          if (who?.ok && typeof who.data?.displayName === 'string' && who.data.displayName !== '') {
            setRefusedName(who.data.displayName)
            setNeedsLogin('refused')
          } else setNeedsLogin('signin')
          return
        }
        if (response.status === 403) {
          // A different fact entirely: this account will never be let in, and
          // sending them back to the login page would loop them forever.
          if (!cancelled) setNeedsLogin('refused')
          return
        }
        if (!response.ok) {
          // Status 0 is the helper's mark for a failure before any answer: the network.
          if (!cancelled) {
            setOffline(response.status === 0)
            setFatal(response.error)
          }
          return
        }
        const info = response.data
        if (cancelled) return
        setInstance(info)

        // The skin speaks the instance's language, so the locale is resolved
        // before the module is asked for its words.
        const pluginLocale = resolveLocale(
          info.locale,
          typeof navigator === 'undefined' ? undefined : navigator.language,
        )
        const dressed = await loadSkin(info.skin, browserSkinEnvironment(), pluginLocale)
        if (!cancelled) {
          setSkin(dressed.skin)
          setSkinScheme(
            info.skin.scheme === 'light' || info.skin.scheme === 'dark'
              ? info.skin.scheme
              : undefined,
          )
          /*
           * The operator's name for the instance wins over the livery's.
           * Not a cosmetic order: this title is what iOS proposes when
           * somebody adds the page to their home screen, so it must agree
           * with the manifest — where the same precedence already applies.
           *
           * The header BRAND is left to the skin either way: what the OS
           * calls this window and what the body calls itself are two
           * different sentences.
           */
          const named = info.name ?? dressed.skin.title
          if (named) document.title = named
          // Off-contract fields are reported where the plugin problems are,
          // because a silently ignored field is an hour spent wondering why
          // nothing happens.
          const skinProblems = [
            ...(dressed.error ? [{ id: `skin:${info.skin.id}`, reason: dressed.error }] : []),
            ...(dressed.rejected.length > 0
              ? [
                  {
                    id: `skin:${info.skin.id}`,
                    reason: `ignored off-contract field(s): ${dressed.rejected.join(', ')}`,
                  },
                ]
              : []),
          ]
          if (skinProblems.length > 0) setFailures((current) => [...current, ...skinProblems])
        }

        // `ask` is handed to plugins through a ref: the chat owns that channel
        // and mounts after this runs, so a plugin holding the function directly
        // would hold one that is not wired yet.
        // The plugins are loaded once the instance has answered, so this is
        // the resolved locale rather than a guess.
        const environment = browserEnvironment(
          (prompt) => askRef.current?.(prompt),
          (text) => composeRef.current?.(text),
          pluginLocale,
          (id, crumbs) => onTrail(id, crumbs),
          // The shell's own editor, lent to plugins whose screen is made of
          // pages. Built here because only the shell knows the instance's
          // language and how to open a page a wikilink points at.
          makePageEditor({
            locale: pluginLocale,
            t: translator(pluginLocale),
            fetchImpl,
            openPage,
            blocks: () => blocksRef.current,
            say: () => wordsFor(loadedRef.current, translator(pluginLocale)),
          }),
        )
        const result = await loadPlugins(info.plugins, environment)
        if (!cancelled) {
          loadedRef.current = result.loaded
          setLoaded(result.loaded)
          setFailures((current) => [...current, ...result.failures])
        }

        // The INDEX rather than the plain list: sections are dressed by their
        // index page's frontmatter, and only this endpoint carries it.
        const list = await requestJson<{ entries?: IndexEntry[]; stores?: StoreInfo[]; writableFolders?: string[]; folders?: string[]; folderSettings?: FolderSettingsMap }>(
          fetchImpl,
          '/api/pages/index',
        )
        if (list.ok && !cancelled) {
          // Checked rather than trusted: this JSON crosses a process boundary,
          // and a shape the shell did not expect used to reach `sectionsOf`
          // and throw mid-render — blanking the whole app over a payload that
          // merely had no pages in it.
          const body = list.data
          setPages(Array.isArray(body?.entries) ? body.entries : [])
          setStores(Array.isArray(body?.stores) ? body.stores : [])
          setWritableFolders(Array.isArray(body?.writableFolders) ? body.writableFolders : [])
          setFolders(Array.isArray(body?.folders) ? body.folders : [])
          setFolderSettings(body?.folderSettings && typeof body.folderSettings === 'object' ? body.folderSettings : {})
          setIndexed(true)
        } else if (!list.ok && !cancelled) setIndexFailed(true)
        if (!cancelled) setReady(true)
      } catch (error) {
        // A shell that renders an empty page when the API is unreachable makes
        // its user reload forever; naming the failure costs one line.
        if (!cancelled) setFatal((error as Error).message)
      }
    })()
    return () => {
      cancelled = true
    }
    // Every one of these is stable by construction — refs, a useCallback with
    // no dependencies — so the list is honest and the effect still runs once
    // per fetchImpl, as it did when it lived in the component.
  }, [fetchImpl, openPage, askRef, composeRef, blocksRef, onTrail])

  /**
   * The index, kept live.
   *
   * The agent writes pages with its own file tools, so the fetch above is a
   * snapshot the browser has no reason to retake — a page created mid-chat
   * existed everywhere except on the screen of the person who asked for it.
   * The server's change feed says when the set moved; the index is refetched
   * whole rather than patched, because the endpoint is cheap and one source
   * of truth beats a client-side merge.
   *
   * Only the index: the OPEN page is not reloaded from here, since the editor
   * may hold words the person has not saved, and its revision check already
   * arbitrates that conflict on save.
   */
  useEffect(() => {
    if (!instance) return undefined
    const controller = new AbortController()
    void followChanges({
      fetchImpl,
      signal: controller.signal,
      onLink,
      // The live feed ignores what `onChange` returns: the refresh is started, not awaited.
      onChange: (paths) => {
        setPageChanges((current) => ({ seq: current.seq + 1, paths }))
        void (async () => {
          const list = await requestJson<{ entries?: IndexEntry[]; stores?: StoreInfo[]; writableFolders?: string[]; folders?: string[]; folderSettings?: FolderSettingsMap }>(
            fetchImpl,
            '/api/pages/index',
          )
          if (!list.ok || controller.signal.aborted) return
          const body = list.data
          setPages(Array.isArray(body?.entries) ? body.entries : [])
          setStores(Array.isArray(body?.stores) ? body.stores : [])
          setWritableFolders(Array.isArray(body?.writableFolders) ? body.writableFolders : [])
          setFolders(Array.isArray(body?.folders) ? body.folders : [])
          setFolderSettings(body?.folderSettings && typeof body.folderSettings === 'object' ? body.folderSettings : {})
        })()
      },
    })
    return () => controller.abort()
  }, [instance, fetchImpl, onLink])

  /** Re-reads the index now: a folder made here does not wait for the change feed to appear. */
  const refreshIndex = useCallback(async () => {
    setIndexFailed(false)
    const list = await requestJson<{ entries?: IndexEntry[]; stores?: StoreInfo[]; writableFolders?: string[]; folders?: string[]; folderSettings?: FolderSettingsMap }>(
      fetchImpl,
      '/api/pages/index',
    )
    if (!list.ok) {
      setIndexFailed(true)
      return
    }
    const body = list.data
    setIndexed(true)
    setPages(Array.isArray(body?.entries) ? body.entries : [])
    setStores(Array.isArray(body?.stores) ? body.stores : [])
    setWritableFolders(Array.isArray(body?.writableFolders) ? body.writableFolders : [])
    setFolders(Array.isArray(body?.folders) ? body.folders : [])
          setFolderSettings(body?.folderSettings && typeof body.folderSettings === 'object' ? body.folderSettings : {})
  }, [fetchImpl])

  return { instance, failures, fatal, offline, needsLogin, refusedName, pages, stores, writableFolders, folders, folderSettings, refreshIndex, skin, skinScheme, loaded, ready, indexed, indexFailed, pageChanges }
}
