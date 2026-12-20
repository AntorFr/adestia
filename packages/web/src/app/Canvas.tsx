/**
 * What fills the canvas, in the one order the address decides it.
 *
 * `docs/ecrans.md`, Navigation gives the order: an open app, then settings,
 * then a page, then a page that would not load, then a section, then the home.
 * It is one function so the order is read in one place rather than inferred
 * from a ternary three screens long.
 */

import type { RefObject } from 'react'

import type { FieldContributions } from '../editor/pageform.js'
import { Editor, type PageDocument } from '../editor/Editor.js'
import type { BlockComponents, LayoutComponents } from '../editor/Reader.js'
import { PluginBoundary } from '../plugins/Boundary.js'
import type { LoadedPlugin } from '../plugins/loader.js'
import type { wordsFor } from '../plugins/words.js'
import { CollectionShell } from './Collection.js'
import { BackButton } from './BackButton.js'
import { EmptyState } from './ui/EmptyState.js'
import { Home } from './Home.js'
import { MissingPage } from './MissingPage.js'
import { Preferences, prefsTitle, type PrefsPage } from './Preferences.js'
import { NewFromTemplate } from './NewFromTemplate.js'
import { CreateEntry } from './CreateEntry.js'
import { FolderSettings } from './FolderSettings.js'
import { canRename, RenameFolder, RenameNotice } from './RenameFolder.js'
import { creationsFor, pluginCreations } from './creations.js'
import { Section } from './Section.js'
import { templateSources } from './templates.js'
import { Loading } from './ui/Loading.js'
import { SkinSlot } from './SkinSlot.js'
import { encodePath, ownerOf } from './owners.js'
import { sectionAt, type FolderSettingsMap, type IndexEntry, type StoreInfo } from './sections.js'
import { skinUser, type Skin, type SkinSlots } from './skin.js'
import type { InstanceInfo } from './useInstance.js'
import type { EditorMount, Incoming } from './usePage.js'

/** The three ways into the chat the shell lends out, behind refs. */
export interface ChatChannel {
  readonly ask: RefObject<((prompt: string) => void) | undefined>
  readonly compose: RefObject<((text: string) => void) | undefined>
  readonly attach: RefObject<((files: readonly File[]) => Promise<void>) | undefined>
}

export interface CanvasProps {
  readonly ready?: boolean
  /** The index answered; a section waits for this, not for `ready`. */
  readonly indexed?: boolean
  readonly indexFailed?: boolean
  readonly instance: InstanceInfo
  readonly skin: Skin & SkinSlots
  readonly loaded: readonly LoadedPlugin[]
  readonly pages: readonly IndexEntry[]
  readonly stores: readonly StoreInfo[]
  /** Folders where a page can be written, as the index last said (a hint). */
  readonly writableFolders?: readonly string[]
  /** Every folder the stores hold, empty ones included (AD-38). */
  readonly folders?: readonly string[]
  /** The `.folder.md` of each folder (AD-40): title, icon, colour and owner of a folder. */
  readonly folderSettings?: FolderSettingsMap
  /** The server does not answer: a sheet that writes keeps its entries and waits. */
  readonly offline?: boolean
  /** Re-reads the index now (after a creation). */
  readonly refreshIndex?: () => Promise<void>
  readonly openApp: string | undefined
  readonly settings: { page: PrefsPage; item?: string } | undefined
  readonly settingsPage: PrefsPage | undefined
  readonly page: PageDocument | undefined
  /** The path of a page just created to be written: it opens in editing. */
  readonly freshPage?: string | undefined
  readonly pageProblem: { path: string; status: number } | undefined
  /** The address asks for a page that has not answered yet. */
  readonly pageLoading?: boolean
  readonly retryPage?: () => void
  /** The page editor opened or closed (AD-21: the feed never replaces what is being typed). */
  readonly onEditing?: (editing: boolean) => void
  /** The page as the disk now has it, read aside while editing. */
  readonly incoming?: Incoming | undefined
  readonly reloadPage?: () => void
  readonly mount: EditorMount | undefined
  readonly section: string | undefined
  readonly channel: ChatChannel
  readonly openPage: (path: string, store?: string, editing?: boolean) => void
  readonly openSection: (path: string) => void
  readonly openPlugin: (plugin: LoadedPlugin) => void
  readonly closeApp: () => void
  readonly blocks: BlockComponents
  readonly layouts: LayoutComponents
  readonly fieldContributions: FieldContributions
  readonly featureOrder: readonly string[]
  readonly say: ReturnType<typeof wordsFor>
  readonly fetchImpl: typeof fetch
  readonly locale: string
  readonly t: (key: string) => string
}

export function Canvas(props: CanvasProps) {
  const { openApp, settingsPage, page, pageProblem, section, t } = props
  const { loaded, pages, stores, channel, openPage, openSection, closeApp } = props

  if (openApp) {
    const plugin = loaded.find((entry) => entry.id === openApp)
    if (!plugin?.view) {
      // A route whose plugin is gone resolves to nothing rather than to
      // a blank canvas: a bookmark outliving a config change must say
      // so instead of looking broken.
      return (
        <EmptyState icon="plug" text={t('That app is not active on this instance.')} action={<BackButton label={t('Home')} onClick={closeApp} />} />
      )
    }
    const View = plugin.view.component
    return (
      <>
        <BackButton label={t('Home')} onClick={closeApp} />
        {/* Rendered inside a boundary: a plugin that throws mid-render
            takes its own panel down, never the shell around it. */}
        <PluginBoundary id={plugin.id}>
          {/* The index the shell already holds and keeps live. An app
              that fetched it itself paid a round trip and a
              server-side re-read of every file before its first
              line — and then held a snapshot nobody refreshed. */}
          <View pages={pages} stores={stores} />
        </PluginBoundary>
      </>
    )
  }

  if (settingsPage !== undefined) return <SettingsScreen {...props} settingsPage={settingsPage} />

  if (page) {
    return (
      <CollectionShell.Provider
        value={{ entries: pages, ask: (prompt) => channel.ask.current?.(prompt), t, indexed: props.indexed, indexFailed: props.indexFailed === true, locale: props.locale, fetchImpl: props.fetchImpl, offline: props.offline === true, writableFolders: props.writableFolders ?? [], refreshIndex: props.refreshIndex }}
      >
        <Editor
          page={page}
          fetchImpl={props.fetchImpl}
          {...(props.freshPage === page.path ? { startEditing: true } : {})}
          {...(props.onEditing ? { onEditing: props.onEditing } : {})}
          {...(props.incoming ? { incoming: props.incoming } : {})}
          {...(props.reloadPage ? { onReload: props.reloadPage } : {})}
          openPage={openPage}
          locale={props.locale}
          // Dropping a file on a page hands it to the chat and writes the
          // filing request: the agent is still the one who moves it.
          attach={(dropped) => channel.attach.current?.(dropped)}
          compose={(text) => channel.compose.current?.(text)}
          blocks={props.blocks}
          galleryPlugins={loaded}
          // Who owns this page's domain, and the features on — what the
          // reader's `from=` resolution walks. Owner from the page's FOLDER:
          // ownership is a claim on folders, and the deepest claim wins.
          vocabulary={{
            ...(ownerOf(loaded, page.path.slice(0, Math.max(page.path.lastIndexOf('/'), 0)), props.folderSettings)?.id
              ? { owner: ownerOf(loaded, page.path.slice(0, Math.max(page.path.lastIndexOf('/'), 0)), props.folderSettings)!.id }
              : {}),
            features: props.featureOrder,
          }}
          layouts={props.layouts}
          fieldContributions={props.fieldContributions}
          say={props.say}
          // The shell already holds the index and keeps it live; the reader
          // needs it to tell a reference that MOVED from one that is gone.
          pages={pages}
          stores={stores}
          t={t}
          {...(props.mount ? { mount: props.mount } : {})}
        />
      </CollectionShell.Provider>
    )
  }

  if (pageProblem) {
    return (
      <MissingPage
        path={pageProblem.path}
        status={pageProblem.status}
        t={t}
        {...(props.retryPage ? { onRetry: props.retryPage } : {})}
      />
    )
  }

  // Nothing held and a page asked for: the wait, not the section or the home.
  if (props.pageLoading) return <Loading t={t} />

  if (section) {
    // E-3's button: drawn only once the index has answered, for a folder it lists as writable,
    // and only when some active plugin (or the core) ships a seed. Never a disabled one.
    const sources = templateSources(loaded)
    const created = async (path: string) => {
      await props.refreshIndex?.()
      openSection(path)
    }
    const folders = props.folders ?? []
    const creatable =
      props.indexed !== false && creationsFor({ at: 'folder', folder: section }, props.writableFolders ?? [], pluginCreations(loaded, props.locale)).length > 0
    const create = (variant: 'plus' | 'buttons') =>
      !creatable ? null : (
        <CreateEntry
          place={{ at: 'folder', folder: section }}
          writableFolders={props.writableFolders ?? []}
          variant={variant}
          fetchImpl={props.fetchImpl}
          onCreated={created}
          plugins={loaded}
          pages={pages}
          stores={stores}
          locale={props.locale}
          openPage={openPage}
          t={t}
        />
      )
    const renamable =
      props.indexed !== false && canRename(section, props.writableFolders ?? [], folders, ownerOf(loaded, section, props.folderSettings) !== undefined)
    const renamed = async (path: string) => {
      await props.refreshIndex?.()
      openSection(path)
    }
    const settable = props.indexed !== false && (props.writableFolders ?? []).includes(section)
    const offer =
      props.indexed !== false && (props.writableFolders ?? []).includes(section) && sources.length > 0
    return (
      <Section
        path={section}
        title={sectionAt(pages, section, folders, props.folderSettings)?.title ?? section}
        {...(sectionAt(pages, section, folders, props.folderSettings) ? { tile: sectionAt(pages, section, folders, props.folderSettings)! } : {})}
        entries={pages}
        folders={folders}
        {...(props.folderSettings ? { folderSettings: props.folderSettings } : {})}
        {...(creatable ? { emptyAction: create('buttons') } : {})}
        stores={stores}
        fetchImpl={props.fetchImpl}
        locale={props.locale}
        openSection={openSection}
        openPage={openPage}
        {...(props.ready === undefined ? {} : { ready: props.ready && props.indexed !== false })}
        t={t}
        notice={<RenameNotice section={section} pages={pages} fetchImpl={props.fetchImpl} t={t} />}
        {...(creatable || offer || renamable || settable
          ? { headerAction: (
          <>
            {settable ? (
              <FolderSettings
                section={section}
                {...(props.folderSettings?.[section] ? { entry: props.folderSettings[section]! } : {})}
                pages={pages}
                {...(props.folderSettings?.[section]?.app ? { appName: props.folderSettings[section]!.app! } : {})}
                offline={props.offline === true}
                fetchImpl={props.fetchImpl}
                {...(props.refreshIndex ? { refreshIndex: props.refreshIndex } : {})}
                t={t}
              />
            ) : null}
            {offer ? (
                <NewFromTemplate
                  folder={section}
                  sources={sources}
                  pages={pages}
                  stores={stores}
                  fetchImpl={props.fetchImpl}
                  locale={props.locale === 'fr' ? 'fr' : 'en'}
                  openPage={openPage}
                  t={t}
                />
            ) : null}
            {create('plus')}
            {renamable ? <RenameFolder section={section} fetchImpl={props.fetchImpl} onRenamed={renamed} t={t} /> : null}
          </>
        ) }
          : {})}
      />
    )
  }

  return <LandingScreen {...props} />
}

/** Settings: one step up from wherever the reader is, never a jump to the top. */
function SettingsScreen({
  settings,
  settingsPage,
  fetchImpl,
  locale,
  offline,
  t,
}: CanvasProps & { readonly settingsPage: PrefsPage }) {
  // A component's page climbs to Instructions; its member's file page, to the component.
  const parts = settings?.item?.split('/') ?? []
  const upFromComponent = parts.length > 3 ? `/settings/components/${parts.slice(0, 3).map(encodeURIComponent).join('/')}` : '/settings/instructions'
  return (
    <>
      {/* ONE step up, never a jump to the top. Two back controls
          appeared on screen the day the pages grew items of their own
          — the shell's, which went to the mosaic, and the screen's,
          which went to its own list — stacked one above the other and
          reading as a bug. This is the survivor, so it has to be right
          at every depth. */}
      <BackButton
        label={
          settingsPage === 'components'
            ? parts.length > 3
              ? (parts[2] ?? '')
              : t('Instructions')
            : settings?.item !== undefined
              ? prefsTitle(settingsPage, t)
              : settingsPage === ''
                ? t('Home')
                : t('Settings')
        }
        onClick={() => {
          location.hash =
            settingsPage === 'components'
              ? upFromComponent
              : settings?.item !== undefined
              ? `/settings/${settingsPage}`
              : settingsPage === ''
                ? ''
                : '/settings'
        }}
      />
      <Preferences
        page={settingsPage}
        onPage={(next) => {
          location.hash = next === '' ? '/settings' : `/settings/${next}`
        }}
        {...(settings?.item !== undefined ? { item: settings.item } : {})}
        onItem={(next) => {
          location.hash =
            next === undefined
              ? `/settings/${settingsPage}`
              : `/settings/${settingsPage}/${encodePath(next)}`
        }}
        fetchImpl={fetchImpl}
        t={t}
        offline={offline === true}
        {...(locale ? { locale } : {})}
      />
    </>
  )
}

/** The landing canvas, with the livery's head when it draws one. */
function LandingScreen({
  ready,
  instance,
  skin,
  loaded,
  pages,
  stores,
  channel,
  openPage,
  openSection,
  openPlugin,
  fetchImpl,
  locale,
  writableFolders,
  folders,
  folderSettings,
  refreshIndex,
  indexed,
  t,
}: CanvasProps) {
  const slotUser = skinUser(instance)
  return (
    <Home
      {...(ready === undefined ? {} : { ready })}
      skin={skin}
      {...(skin.hero
        ? {
            // The livery draws the head of the landing — the greeting,
            // the mascot, the way in — and the shell keeps the mosaics
            // under it. Built here rather than in `Home` because the
            // slot's context is the shell's to hand out, and this is
            // the same one the console band gets.
            hero: (
              <SkinSlot
                render={skin.hero}
                className="adestia-home-host"
                context={{
                  ask: (prompt) => channel.ask.current?.(prompt),
                  compose: (text) => channel.compose.current?.(text),
                  focusComposer: () => channel.compose.current?.(''),
                  instance,
                  ...slotUser,
                }}
              />
            ),
          }
        : {})}
      plugins={loaded}
      entries={pages}
      stores={stores}
      {...(folders ? { folders } : {})}
      {...(folderSettings ? { folderSettings } : {})}
      {...(indexed === false || !writableFolders
        ? {}
        : {
            writableFolders,
            onFolderCreated: async (path: string) => {
              await refreshIndex?.()
              openSection(path)
            },
          })}
      openPlugin={openPlugin}
      openSection={openSection}
      openPage={openPage}
      focusComposer={() => channel.compose.current?.('')}
      t={t}
      locale={locale}
      ask={(prompt) => channel.ask.current?.(prompt)}
      fetchImpl={fetchImpl}
    />
  )
}
