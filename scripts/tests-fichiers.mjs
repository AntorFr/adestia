// tests.fichiers (AD-fichiers-1, AD-fichiers-2): test names in, `name<TAB>file` out.
//   node scripts/tests-fichiers.mjs <name>…
// A name is as resultats.xml carries it (`<classname> > <name>`) or bare. For each name that comes down to
// test files the suite plays (fichiersJoues() of niveaux.mjs), one line per file, sorted by path; nothing for
// a name that comes down to none (`etape > vitest`). Exit 0 whatever was found. Needs no node_modules and
// no git history: only node: modules and scripts/niveaux.mjs, and it loads no test file.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fichiersJoues, tokens } from './niveaux.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ESC = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' }

// The value of a template literal (raw text with its backticks) as JavaScript decodes it, in fixed parts;
// more than one part means substitutions.
function parties(raw) {
  const parts = ['']
  const s = raw.slice(1, -1)
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === '\\') {
      const d = s[++i]
      if (d === 'x') { parts[parts.length - 1] += String.fromCharCode(parseInt(s.slice(i + 1, i + 3), 16)); i += 2 }
      else if (d === 'u' && s[i + 1] === '{') { const e = s.indexOf('}', i); parts[parts.length - 1] += String.fromCodePoint(parseInt(s.slice(i + 2, e), 16)); i = e }
      else if (d === 'u') { parts[parts.length - 1] += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16)); i += 4 }
      else if (d === '\n') { /* line continuation */ }
      else parts[parts.length - 1] += ESC[d] ?? d
    } else if (c === '$' && s[i + 1] === '{') {
      let depth = 1
      i += 2
      while (i < s.length && depth) {
        const e = s[i]
        if (e === '{') depth++
        else if (e === '}') depth--
        else if (e === "`") i = skipTpl(s, i)
        else if (e === '"' || e === "'") { i++; while (i < s.length && s[i] !== e) i += s[i] === '\\' ? 2 : 1 }
        i++
      }
      i--
      parts.push('')
    } else parts[parts.length - 1] += c
  }
  return parts
}
function skipTpl(s, i) { // i on an opening backtick: returns the index of its closing one
  i++
  while (i < s.length && s[i] !== '`') {
    if (s[i] === '\\') i += 2
    else if (s[i] === '$' && s[i + 1] === '{') { let d = 1; i += 2; while (i < s.length && d) { if (s[i] === '{') d++; else if (s[i] === '}') d--; else if (s[i] === '`') i = skipTpl(s, i); i++ } }
    else i++
  }
  return i
}

const lus = new Map()
function titres(rel) {
  if (lus.has(rel)) return lus.get(rel)
  const out = { chaines: new Set(), gabarits: [] }
  const toks = tokens(readFileSync(join(root, rel), 'utf8'))
  // A template with substitutions counts only as a title: it follows `test(`, `it(`, `describe(`, `test.skip(`,
  // `it.each(rows)(` … — otherwise any `${a}: ${b}` of the file would match every title.
  const titre = (k) => toks[k - 1]?.v === '(' && (toks[k - 2]?.v === ')' || (toks[k - 2]?.t === 'id' && /^(test|it|describe|suite|skip|only|todo|concurrent)$/.test(toks[k - 2].v)))
  for (const [k, t] of toks.entries()) {
    if (t.t !== 'str') continue
    if (t.v !== null) out.chaines.add(t.v)
    else if (t.x?.startsWith('`')) {
      const p = parties(t.x)
      if (p.length === 1) out.chaines.add(p[0])
      else if (titre(k) && p.some((x) => x !== "")) out.gabarits.push(p)
    }
  }
  lus.set(rel, out)
  return out
}

// Fixed parts in order, each `${…}` standing for one or more characters.
function correspond(parts, titre) {
  const [tete, ...reste] = parts
  const queue = reste.pop()
  if (!titre.startsWith(tete)) return false
  let pos = tete.length
  const fin = titre.length - queue.length
  if (fin < pos || !titre.endsWith(queue)) return false
  for (const mid of reste) {
    pos++ // at least one character for the substitution before
    const k = mid === '' ? pos : titre.indexOf(mid, pos)
    if (k < 0 || k + mid.length > fin) return false
    pos = k + mid.length
  }
  return pos + 1 <= fin
}

const tient = (rel, titre) => {
  const t = titres(rel)
  return t.chaines.has(titre) || t.gabarits.some((p) => correspond(p, titre))
}

function fichiers(arg, joues) {
  const nom = arg.trim().replace(/^(['"])([\s\S]*)\1$/, '$2')
  const m = /^(\S+\.(?:test\.)?(?:tsx?|m?js)|etape|test) > ([\s\S]+)$/.exec(nom)
  const cls = m?.[1] ?? null
  if (cls === 'etape') return []
  if (cls && cls !== 'test') return joues.includes(cls) ? [cls] : []
  const titre = (m ? m[2] : nom).split(' > ').pop()
  const candidats = cls === 'test' ? joues.filter((f) => /\.m?js$/.test(f)) : joues
  return candidats.filter((f) => tient(f, titre)).sort()
}

const joues = fichiersJoues()
const lignes = []
for (const arg of process.argv.slice(2)) {
  const nom = arg.trim().replace(/^(['"])([\s\S]*)\1$/, '$2')
  for (const f of fichiers(arg, joues)) lignes.push(`${nom}\t${f}`)
}
if (lignes.length) console.log(lignes.join('\n'))
