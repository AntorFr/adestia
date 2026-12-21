/**
 * What a component brings that RUNS: its programs and its hooks (AD-programmes-3).
 *
 * E-41 asks before the import (« Avant d'importer »), E-40 holds the standing answer
 * (« Accès »). The server decides; these only say what it would do, and what it did.
 * A hook is only ever said: Adestia installs none.
 */

import { useState, type ReactNode } from 'react'

import { Icon } from '../Icon.js'
import { jsonInit, requestJson } from '../request.js'
import { Button, Disclosure, Notice, SettingRow, Sheet } from '../ui/index.js'
import { commandLine, componentUrl, type ComponentDetail, type Hook, type Program } from './model.js'

type T = (key: string) => string

/** « Le plugin l'apporte… » — the one wording, by what brings it. */
function aboutText(kind: string, t: T): string {
  return t(
    kind === 'skill'
      ? 'The skill brings it so the agent can use it as a tool. It would run on this machine, with your rights. Without your agreement it is not started and the rest of the skill is imported without it.'
      : kind === 'agent'
        ? 'The agent brings it so the agent can use it as a tool. It would run on this machine, with your rights. Without your agreement it is not started and the rest of the agent is imported without it.'
        : 'The plugin brings it so the agent can use it as a tool. It would run on this machine, with your rights. Without your agreement it is not started and the rest of the plugin is imported without it.',
  )
}

/** « Voir la commande »: the command and its arguments, or the address, wrapping on every width. */
export function ProgramCommand({ program, t }: { readonly program: Program; readonly t: T }) {
  const [open, setOpen] = useState(false)
  return (
    <Disclosure summary={t('See the command')} open={open} onToggle={() => setOpen(!open)}>
      <pre className="adestia-command">{commandLine(program)}</pre>
    </Disclosure>
  )
}

/** The text of an unreadable declaration, as the line both screens share. */
export const invalidLine = (program: Program, t: T): string =>
  t('Unreadable declaration: %m. This program cannot be authorised.').replace('%m', program.invalid ?? '')

/** One line per hook: said, never installed. */
export function HookLines({ hooks, t }: { readonly hooks: readonly Hook[]; readonly t: T }) {
  if (hooks.length === 0) return null
  return (
    <ul className="adestia-hooks">
      {hooks.map((hook, index) => (
        <li key={`${hook.event}/${hook.matcher ?? ''}/${index}`} className="adestia-hooks__line">
          {t('Hook %e%m — not installed: Adestia does not run a component’s hooks.')
            .replace('%e', hook.event)
            .replace('%m', hook.matcher !== undefined && hook.matcher !== '' ? ` (${hook.matcher})` : '')}
        </li>
      ))}
    </ul>
  )
}

/** The inline failure line of every write here (the shared `.adestia-field__error`). */
function Failed({ text }: { readonly text: string }) {
  return (
    <p className="adestia-field__error adestia-programs__failed" role="alert">
      <Icon name="circle-alert" />
      {text}
    </p>
  )
}

export interface BeforeImportProps {
  /** The kind of the component that brings them. */
  readonly kind: string
  readonly programs: readonly Program[]
  readonly hooks: readonly Hook[]
  /** The servers whose switch is on. */
  readonly chosen: ReadonlySet<string>
  readonly onChoose: (server: string, on: boolean) => void
  readonly disabled: boolean
  /** The import's notices (blocked, name taken), shown first under the same heading. */
  readonly notices?: ReactNode
  readonly t: T
}

/** E-41 « Avant d'importer »: a card per program with its switch (off), a line per hook. */
export function BeforeImport({ kind, programs, hooks, chosen, onChoose, disabled, notices, t }: BeforeImportProps) {
  if (notices == null && programs.length === 0 && hooks.length === 0) return null
  return (
    <section className="adestia-import__section" aria-labelledby="before-import">
      <h4 id="before-import" className="adestia-igroup__title">{t('Before importing')}</h4>
      {notices}
      {programs.map((program) =>
        program.invalid !== undefined ? (
          <div key={program.server} className="adestia-programs__card">
            <Notice text={invalidLine(program, t)} />
          </div>
        ) : (
          <SettingRow
            key={program.server}
            boxed
            label={t('Run the program %s?').replace('%s', program.server)}
            help={aboutText(kind, t)}
            extra={<ProgramCommand program={program} t={t} />}
          >
            {({ helpId }) => (
              <input
                type="checkbox"
                role="switch"
                className="adestia-toggle"
                aria-label={t('Authorise %s').replace('%s', program.server)}
                {...(helpId ? { 'aria-describedby': helpId } : {})}
                checked={chosen.has(program.server)}
                disabled={disabled}
                onChange={(event) => onChoose(program.server, event.target.checked)}
              />
            )}
          </SettingRow>
        ),
      )}
      <HookLines hooks={hooks} t={t} />
    </section>
  )
}

/** What the server said when it refused to authorise: the words, never the code. */
function refusalText(status: number, error: string, server: string, t: T): string {
  if (status === 409 && error === 'server-name-taken') {
    return t('A server named %s already exists among your MCP servers. Rename or remove it on the MCP servers page.').replace('%s', server)
  }
  if (status === 401 || status === 403) return t('You do not have access to this action: %m.').replace('%m', error)
  return t('Authorisation failed: %r.').replace('%r', status === 0 ? t('The server is not responding') : error)
}

export interface AccessProps {
  readonly detail: ComponentDetail
  /** Where each program stands now (the page keeps it: the removal sheet reads it too). */
  readonly programs: readonly Program[]
  readonly onPrograms: (programs: readonly Program[]) => void
  readonly fetchImpl: typeof fetch
  readonly offline: boolean
  readonly t: T
}

/** E-40 « Accès »: where each program stands, **Autoriser** and **Retirer l'autorisation**. */
export function Access({ detail, programs, onPrograms, fetchImpl, offline, t }: AccessProps) {
  const hooks = detail.hooks ?? []
  const [asking, setAsking] = useState<Program | undefined>()
  const [busy, setBusy] = useState<{ server: string; action: 'authorise' | 'withdraw' } | undefined>()
  const [failure, setFailure] = useState<{ server: string; text: string; taken: boolean; scope: 'sheet' | 'row' } | undefined>()

  if (programs.length === 0 && hooks.length === 0) return null
  const url = `${componentUrl(detail.catalogue, detail.kind, detail.name)}/programs`

  async function set(program: Program, authorised: boolean) {
    setBusy({ server: program.server, action: authorised ? 'authorise' : 'withdraw' })
    setFailure(undefined)
    const result = await requestJson<{ programs?: readonly Program[] }>(
      fetchImpl,
      url,
      jsonInit('PUT', { server: program.server, authorised }),
      t,
    )
    setBusy(undefined)
    if (result.ok) {
      if (result.data.programs) onPrograms(result.data.programs)
      setAsking(undefined)
      return
    }
    const taken = result.status === 409 && result.error === 'server-name-taken'
    const text = authorised
      ? refusalText(result.status, result.error, program.server, t)
      : result.status === 401 || result.status === 403
        ? t('You do not have access to this action: %m.').replace('%m', result.error)
        : t('Withdrawing the authorisation failed: %r.').replace('%r', result.status === 0 ? t('The server is not responding') : result.error)
    setFailure({ server: program.server, text, taken, scope: authorised ? 'sheet' : 'row' })
  }

  const working = busy !== undefined
  return (
    <section className="adestia-component__section" aria-labelledby="component-access">
      <h2 id="component-access" className="adestia-igroup__title">{t('Access')}</h2>
      {programs.map((program) => {
        const invalid = program.invalid !== undefined
        const on = program.authorised === true
        const mine = failure?.server === program.server && failure.scope === 'row' ? failure : undefined
        return (
          <div key={program.server} className="adestia-programs__row">
            <SettingRow
              label={t('Program %s').replace('%s', program.server)}
              help={
                invalid
                  ? invalidLine(program, t)
                  : t(on
                      ? 'Authorised: it runs on this machine and the agent uses it as a tool.'
                      : 'Not authorised: it is not started, the plugin is there without it.')
              }
              extra={invalid ? undefined : <ProgramCommand program={program} t={t} />}
            >
              {() =>
                invalid ? null : on ? (
                  <Button
                    busy={busy?.server === program.server && busy.action === 'withdraw'}
                    disabled={offline || working}
                    onClick={() => void set(program, false)}
                  >
                    {t('Withdraw authorisation')}
                  </Button>
                ) : (
                  <Button
                    variant="accent"
                    disabled={offline || working}
                    onClick={() => { setFailure(undefined); setAsking(program) }}
                  >
                    {t('Authorise')}
                  </Button>
                )
              }
            </SettingRow>
            {mine && <Failed text={mine.text} />}
          </div>
        )
      })}
      <HookLines hooks={hooks} t={t} />

      <Sheet
        open={asking !== undefined}
        title={t('Run the program %s?').replace('%s', asking?.server ?? '')}
        onClose={() => { if (!working) setAsking(undefined) }}
        className="adestia-confirm"
        footer={
          <div className="adestia-confirm__foot">
            <Button data-autofocus disabled={working} onClick={() => setAsking(undefined)}>{t('Not now')}</Button>
            <Button
              variant="accent"
              busy={working}
              disabled={working || offline}
              onClick={() => asking && void set(asking, true)}
            >
              {t('Authorise')}
            </Button>
          </div>
        }
        t={t}
      >
        {asking && (
          <>
            <p className="adestia-confirm__body">{aboutText(detail.kind, t)}</p>
            <ProgramCommand program={asking} t={t} />
            {failure?.scope === 'sheet' && (
              <>
                <Failed text={failure.text} />
                {failure.taken && <a className="adestia-programs__link" href="#/settings/mcp">{t('MCP servers')}</a>}
              </>
            )}
          </>
        )}
      </Sheet>
    </section>
  )
}
