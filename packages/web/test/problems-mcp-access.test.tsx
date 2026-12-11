// @vitest-environment jsdom
/**
 * The two degraded problems of a plugin's `mcpAccess` declaration, said in the
 * reader's language with the server's name (the code and `name` come from the
 * server; the sentence is the shell's).
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Problems } from '../src/app/Problems.js'
import { translator } from '../src/app/i18n.js'

const band = (code: string, locale: 'en' | 'fr') =>
  render(
    <Problems
      instance={{ pluginProblems: [{ id: 'agenda', reason: 'raw server reason', severity: 'degraded', code, params: { name: 'srv-x' } }] } as never}
      failures={[]}
      loaded={[]}
      folderSettings={{}}
      t={translator(locale)}
      locale={locale}
    />,
  ).container.textContent ?? ''

afterEach(cleanup)

describe('mcpAccess problems', () => {
  it('en: missing server', () => {
    expect(band('missing-mcp-server', 'en')).toContain('uses the MCP server srv-x, which this instance does not have')
  })
  it('en: not oauth', () => {
    expect(band('mcp-server-not-oauth', 'en')).toContain('uses the MCP server srv-x, which has no OAuth sign-in to act as the caller')
  })
  it('fr: missing server', () => {
    const text = band('missing-mcp-server', 'fr')
    expect(text).toContain('utilise le serveur MCP srv-x, que cette instance n’a pas')
    expect(text).not.toContain('uses the MCP server')
  })
  it('fr: not oauth', () => {
    const text = band('mcp-server-not-oauth', 'fr')
    expect(text).toContain('utilise le serveur MCP srv-x, qui n’a pas de connexion OAuth pour agir au nom de l’appelant')
    expect(text).not.toContain('uses the MCP server')
  })
})
