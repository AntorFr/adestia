/**
 * The settings APP — the half of settings that is content.
 *
 * Three moves got here, and the third is a correction of the second.
 *
 * A dialog first: the credential panel, an Instructions link and the MCP
 * readout stacked in the order they were written, so arming a token pushed
 * everything below it down and the MCP list sat under a dozen rows of status
 * where nobody scrolled to find it.
 *
 * Then a screen of rows, one per subject, each opening its own page — which
 * fixed the stacking and went one step too far. It swept the session-sized
 * switches onto the canvas with the rest: signing out, or checking whether
 * the agent's token is still good, became a NAVIGATION away from whatever you
 * were reading. Those belong behind the cog, answered where you stand, and
 * that is where they now are (`SettingsMenu`).
 *
 * What is left here is what needed the canvas in the first place: the servers
 * this instance reaches, and the prose it was told. Both are things you
 * browse, search and edit — content, not switches — so this screen is what
 * every other body of content in this product is, a mosaic of tiles. The rows
 * went with the switches: a row is a preferences idiom, and it made two
 * domains of this instance look like options in a dialog.
 *
 * Still controlled rather than self-navigating: the URL is the navigation
 * state of this product — all of it — and a screen keeping its own idea of
 * which page is open would be a second one to disagree with the address bar.
 */

import { Delegations, delegChips, useDelegationRows } from './Delegations.js'
import { Instructions } from './Instructions.js'
import { Component } from './library/Component.js'
import { importedLine, updatesLine, waiting as waitingCount, type Overview } from './library/model.js'
import { Configuration } from './Configuration.js'
import { Plugins } from './Plugins.js'
import { McpServers } from './McpServers.js'
import { Icon } from './Icon.js'
import { Tile } from './Tile.js'
import type { McpServerHealth } from './Settings.js'
import { Loading } from './ui/index.js'
import { useRequest } from './useRequest.js'

/** Which settings page is open. `''` is the mosaic itself. */
export type PrefsPage = '' | 'mcp' | 'instructions' | 'components' | 'delegations' | 'config' | 'plugins'

/** The pages that have an address. A closed set: `#/settings/…` is public. */
const PAGES = ['mcp', 'instructions', 'components', 'delegations', 'config', 'plugins'] as const

/**
 * Whether a URL segment names a page.
 *
 * The address bar is user-writable, so `#/settings/whatever` has to resolve to
 * something. Answering here lets the shell send it back to the mosaic rather
 * than render a screen with nothing on it under a title that lies.
 */
export function isPrefsPage(value: string): value is Exclude<PrefsPage, ''> {
  return (PAGES as readonly string[]).includes(value)
}

/**
 * A tile's second line, from what this instance can actually check.
 *
 * The listed servers supply the count; health only supplies their trouble.
 * Counted rather than described: "3 servers" is a fact, and a tile that
 * promised "manage your servers" would say the same thing on an instance with
 * none. The exception is what earns the rest of the sentence — a line that
 * always ended "— all well" is a line nobody reads.
 */
export function mcpLede(
  health: readonly McpServerHealth[],
  t: (key: string) => string,
  listed: readonly { readonly name: string }[] = health,
): string {
  const attention = listed.filter(
    (entry) => health.some((server) =>
      server.name === entry.name && (server.state === 'failed' || server.state === 'needs-auth'),
    ),
  ).length
  const counted = `${listed.length} ${listed.length === 1 ? t('server') : t('servers')}`
  return attention > 0
    ? `${counted} — ${t('%n need attention').replace('%n', String(attention))}`
    : counted
}

/** What the screen is called, for the page now open. */
export function prefsTitle(page: PrefsPage, t: (key: string) => string): string {
  if (page === 'mcp') return t('MCP servers')
  // A component's page is a page of Instructions: what the agent knows, and where it comes from.
  if (page === 'instructions' || page === 'components') return t('Instructions')
  if (page === 'delegations') return t('Delegations')
  if (page === 'config') return t('Configuration')
  if (page === 'plugins') return t('Plugins')
  return t('Settings')
}

/**
 * Read the items behind a tile, so its count and summary share one answer.
 *
 * A failure is silence, never a zero: "0 instructions" on an engine that
 * cannot report them is a lie a tile has no business telling.
 */
function useList<T>(url: string, field: string, fetchImpl: typeof fetch, enabled: boolean) {
  const read = useRequest<Record<string, unknown>>(fetchImpl, url, { enabled })
  const rows = read.status === 'ready' ? read.data?.[field] : undefined
  return {
    list: Array.isArray(rows) ? (rows as readonly T[]) : undefined,
    settled: !enabled || read.status !== 'loading',
  }
}

export interface PreferencesProps {
  readonly page: PrefsPage
  readonly onPage: (page: PrefsPage) => void
  /** What is open INSIDE the page: a server's name, an instruction's path. */
  readonly item?: string | undefined
  readonly onItem: (item: string | undefined) => void
  readonly fetchImpl?: typeof fetch
  readonly t?: (key: string) => string
  readonly locale?: string
  /** The E-32 banner is up: every button that writes is disabled. */
  readonly offline?: boolean
}

export function Preferences({
  page,
  onPage,
  item,
  onItem,
  fetchImpl = fetch,
  t = (key) => key,
  locale,
  offline = false,
}: PreferencesProps) {
  const mosaic = page === ''
  // The four reads behind the tiles. Loading shows until each has answered or failed;
  // a failed one leaves its tile without a figure and says nothing.
  const status = useRequest<{ servers?: readonly McpServerHealth[] }>(fetchImpl, '/api/mcp/status', { enabled: mosaic })
  const health = status.status === 'ready' ? (status.data?.servers ?? []) : undefined
  const { list: servers, settled: serversSettled } = useList<{ readonly name: string }>('/api/mcp/servers', 'servers', fetchImpl, mosaic)
  // The Instructions tile counts what was imported; a failed read leaves it without a figure, never a zero.
  const library = useRequest<Partial<Overview>>(fetchImpl, '/api/library', { enabled: mosaic })
  const updates = library.status === 'ready' && Array.isArray(library.data?.imports) ? waitingCount(library.data.imports) : 0
  const imported = library.status === 'ready' && Array.isArray(library.data?.imports) ? library.data.imports.length : undefined
  const writtenSettled = library.status !== 'loading'
  const { rows: delegated, settled: delegatedSettled } = useDelegationRows(fetchImpl, mosaic)
  // "N active of M": a failed or 404 read leaves the tile without a figure, never a zero.
  const found = useRequest<{ plugins?: readonly { loaded?: boolean }[] }>(fetchImpl, '/api/plugins', { enabled: mosaic })
  const foundRows = found.status === 'ready' ? found.data?.plugins : undefined
  // The count is not waited for: the tile is drawn at once and its figure arrives when the read does.
  const waiting = mosaic && (status.status === 'loading' || !serversSettled || !writtenSettled || !delegatedSettled)

  if (page === 'instructions') {
    return (
      <div
        className="adestia-prefs adestia-prefs__page"
        style={{ '--tile-color': 'var(--adestia-hue-bleu, var(--accent))' } as Record<string, string>}
      >
        <Instructions
          {...(item !== undefined ? { open: item } : {})}
          onOpen={onItem}
          fetchImpl={fetchImpl}
          t={t}
          offline={offline}
          {...(locale ? { locale } : {})}
        />
      </div>
    )
  }

  if (page === 'components') {
    return (
      <div
        className="adestia-prefs adestia-prefs__page"
        style={{ '--tile-color': 'var(--adestia-hue-bleu, var(--accent))' } as Record<string, string>}
      >
        <Component key={item ?? ''} item={item ?? ''} fetchImpl={fetchImpl} t={t} offline={offline} {...(locale ? { locale } : {})} />
      </div>
    )
  }

  if (page === 'mcp') {
    return (
      <div className="adestia-prefs adestia-prefs__page">
        <McpServers
          {...(item !== undefined ? { open: item } : {})}
          onOpen={onItem}
          fetchImpl={fetchImpl}
          t={t}
        />
      </div>
    )
  }

  if (page === 'config') {
    return <Configuration fetchImpl={fetchImpl} t={t} />
  }

  if (page === 'plugins') {
    return <Plugins fetchImpl={fetchImpl} t={t} />
  }

  if (page === 'delegations') {
    return (
      <div
        className="adestia-prefs adestia-prefs__page"
        style={{ '--tile-color': 'var(--adestia-hue-violet, var(--accent))' } as Record<string, string>}
      >
        <Delegations
          {...(item !== undefined ? { open: item } : {})}
          onOpen={onItem}
          fetchImpl={fetchImpl}
          t={t}
          {...(locale ? { locale } : {})}
        />
      </div>
    )
  }

  return (
    <div className="adestia-prefs">
      <header
        className="adestia-chead"
        style={{ '--tile-color': 'var(--adestia-hue-ardoise, var(--accent))' } as Record<string, string>}
      >
        <span className="adestia-chead__icon" aria-hidden="true">
          <Icon name="settings" />
        </span>
        <div>
          <h1 className="adestia-chead__title">{t('Settings')}</h1>
          <p className="adestia-chead__lede">{t('What this instance reaches, and what it was told')}</p>
        </div>
      </header>
      {waiting && <Loading t={t} />}
      <ul className="adestia-tiles">
        <Tile
          iconName="plug"
          hue="indigo"
          label={t('MCP servers')}
          {...(servers !== undefined ? { subtitle: mcpLede(health ?? [], t, servers) } : {})}
          {...(servers !== undefined
            ? { chips: [{ text: `${servers.length} ${servers.length === 1 ? t('server') : t('servers')}` }] }
            : {})}
          onOpen={() => onPage('mcp')}
          t={t}
        />
        <Tile
          iconName="book-open"
          hue="bleu"
          label={t('Instructions')}
          subtitle={t('Read and correct what you told the agent')}
          {...(imported !== undefined
            ? { chips: [{ text: importedLine(imported, t) }, ...(updates > 0 ? [{ text: updatesLine(updates, t) }] : [])] }
            : {})}
          onOpen={() => onPage('instructions')}
          t={t}
        />
        {/* What the instance was told about ITSELF, as opposed to what it
            was told about the world. Changing it meant a text editor, a file
            on the machine and a restart — fine for whoever deployed it,
            impossible from anywhere else. */}
        <Tile
          iconName="sliders-horizontal"
          hue="ardoise"
          label={t('Configuration')}
          subtitle={t('Read and change this instance’s own settings')}
          onOpen={() => onPage('config')}
          t={t}
        />
        {/* What the instance found and which of it is on: the file's lists, as a page. */}
        <Tile
          iconName="plug"
          hue="ardoise"
          label={t('Plugins')}
          subtitle={t('See what this instance found and turn it on or off')}
          {...(Array.isArray(foundRows)
            ? {
                chips: [
                  {
                    text: t('%n active of %m found')
                      .replace('%n', String(foundRows.filter((row) => row.loaded).length))
                      .replace('%m', String(foundRows.length)),
                  },
                ],
              }
            : {})}
          onOpen={() => onPage('plugins')}
          t={t}
        />
        {/* The inbound face of the MCP tile above: that one is the agents
            this instance reaches, this one is the agents that reach it. */}
        <Tile
          iconName="handshake"
          hue="violet"
          label={t('Delegations')}
          subtitle={t('What other agents asked this one to do')}
          {...(delegated !== undefined && delegated.length > 0
            ? { chips: delegChips(delegated, t) }
            : {})}
          onOpen={() => onPage('delegations')}
          t={t}
        />
      </ul>
    </div>
  )
}
