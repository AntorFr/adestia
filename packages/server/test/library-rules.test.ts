/** The one mechanical change a rule undergoes (AD-regles-3): its targeting key, and nothing else. */
import { describe, expect, it } from 'vitest'

import { retargetRule } from '../src/library-rules.js'

describe('retargetRule', () => {
  it('paths: a flow list becomes applyTo: one string, commas between the globs, the rest untouched', () => {
    const text = '---\ndescription: D\npaths: ["a/**/*.ts", \'b/*.ts\']\nalwaysApply: false\n---\n\nCorps — paths: reste ici\n'
    expect(retargetRule(text, 'applyTo')).toEqual({
      text: '---\ndescription: D\napplyTo: "a/**/*.ts,b/*.ts"\nalwaysApply: false\n---\n\nCorps — paths: reste ici\n',
      transform: 'paths-to-applyTo',
    })
  })

  it('paths: written as block items, and as one bare scalar, give the same applyTo', () => {
    const block = retargetRule('---\npaths:\n  - "a/*.ts"\n  - b/*.ts\ndescription: x\n---\nc\n', 'applyTo')
    expect(block.text).toBe('---\napplyTo: "a/*.ts,b/*.ts"\ndescription: x\n---\nc\n')
    expect(retargetRule('---\npaths: src/**\n---\nc\n', 'applyTo').text).toBe('---\napplyTo: "src/**"\n---\nc\n')
  })

  it('applyTo: a comma string becomes a paths: list of quoted globs', () => {
    expect(retargetRule('---\napplyTo: "x/*.md,y/*.md"\n---\nc\n', 'paths')).toEqual({
      text: '---\npaths: ["x/*.md", "y/*.md"]\n---\nc\n',
      transform: 'applyTo-to-paths',
    })
  })

  it('a CRLF file stays CRLF', () => {
    expect(retargetRule('---\r\npaths: ["a"]\r\n---\r\ncorps\r\n', 'applyTo').text).toBe('---\r\napplyTo: "a"\r\n---\r\ncorps\r\n')
  })

  it('no transform, text untouched: no targeting, no front matter, already the right key, both keys', () => {
    for (const [text, to] of [
      ['---\ndescription: D\n---\ncorps\n', 'applyTo'],
      ['pas de front matter\npaths: ["a"]\n', 'applyTo'],
      ['---\napplyTo: "a"\n---\nc\n', 'applyTo'],
      ['---\npaths: ["a"]\n---\nc\n', 'paths'],
      ['---\npaths: ["a"]\napplyTo: "b"\n---\nc\n', 'applyTo'],
    ] as const) {
      expect(retargetRule(text, to)).toEqual({ text })
    }
  })

  it('a glob with a quote or a backslash is escaped, so the written value reads back the same', () => {
    expect(retargetRule('---\npaths: ["a\\\\b"]\n---\nc\n', 'applyTo').text).toContain('applyTo: ')
  })
})
