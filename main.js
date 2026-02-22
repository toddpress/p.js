// p.js — node-first regex DSL (v0.3, restrained edition)

const freeze = Object.freeze

const isNode = (v) => v && typeof v === 'object' && v.type

const indent = (s, pad = '  ') =>
  s.split('\n').map(l => pad + l).join('\n')

const escapeRegex = (s) =>
  s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const normalize = (v) =>
  isNode(v)
    ? v
    : typeof v === 'string'
      ? text(v)
      : (() => { throw new Error(`Invalid fragment: ${v}`) })()

// -----------------------------
// Core Nodes
// -----------------------------

const seq = (...children) =>
  freeze({ type: 'seq', children: children.map(normalize) })

const pattern = (...nodes) => seq(...nodes)

const text = (value) =>
  freeze({ type: 'text', value })

const start = () => freeze({ type: 'anchor', value: '^' })
const end   = () => freeze({ type: 'anchor', value: '$' })

const optional   = (node) => repeat(node, { min: 0, max: 1 })
const zeroOrMore = (node) => repeat(node, { min: 0 })
const oneOrMore  = (node) => repeat(node, { min: 1 })

const repeat = (node, { min, max }) =>
  freeze({
    type: 'repeat',
    node: normalize(node),
    min,
    max: max ?? null
  })

const either = (...options) =>
  freeze({
    type: 'either',
    options: options.map(normalize)
  })

const capture = (name, node) =>
  freeze({
    type: 'capture',
    name: name || null,
    node: normalize(node)
  })

const chars = (...parts) =>
  freeze({
    type: 'chars',
    parts: parts.map(normalize)
  })

const range = (from, to) =>
  freeze({
    type: 'range',
    from,
    to
  })

// -----------------------------
// Character Presets
// -----------------------------

const letter = () =>
  freeze({ type: 'charPreset', value: 'A-Za-z', label: 'letter' })

const digit = () =>
  freeze({ type: 'charPreset', value: '0-9', label: 'digit' })

const word = () =>
  freeze({ type: 'tokenPreset', value: '\\w', label: 'word character' })

const whitespace = () =>
  freeze({ type: 'tokenPreset', value: '\\s', label: 'whitespace' })

// -----------------------------
// Rendering — Source
// -----------------------------

const source = (n) => {
  switch (n.type) {

    case 'seq':
      return n.children.map(source).join('')

    case 'text':
      return escapeRegex(n.value)

    case 'anchor':
      return n.value

    case 'repeat': {
      const inner = groupIfNeeded(n.node)
      if (n.min === 0 && n.max === 1) return inner + '?'
      if (n.min === 0 && n.max == null) return inner + '*'
      if (n.min === 1 && n.max == null) return inner + '+'
      if (n.max == null) return `${inner}{${n.min},}`
      return `${inner}{${n.min},${n.max}}`
    }

    case 'either':
      return `(?:${n.options.map(source).join('|')})`

    case 'capture':
      return n.name
        ? `(?<${n.name}>${source(n.node)})`
        : `(${source(n.node)})`

    case 'chars':
      return `[${n.parts.map(renderCharPart).join('')}]`

    case 'range':
      return `${n.from}-${n.to}`

    case 'charPreset':
      return `[${n.value}]`

    case 'tokenPreset':
      return n.value
  }
}

const renderCharPart = (p) => {
  if (p.type === 'range') return `${p.from}-${p.to}`
  if (p.type === 'charPreset') return p.value
  if (p.type === 'text') return escapeRegex(p.value)
  throw new Error(`Invalid char part: ${p.type}`)
}

const groupIfNeeded = (n) =>
  (n.type === 'text' ||
   n.type === 'charPreset' ||
   n.type === 'tokenPreset')
    ? source(n)
    : `(?:${source(n)})`

const toRegExp = (node, flags = '') =>
  new RegExp(source(node), flags)

// -----------------------------
// Rendering — Explain
// -----------------------------

const explain = (n) => {
  switch (n.type) {

    case 'seq':
      return n.children.map(explain).join('\n')

    case 'text':
      return `The text "${n.value}"`

    case 'anchor':
      return n.value === '^'
        ? 'Start of string'
        : 'End of string'

    case 'repeat': {
      const inner = explain(n.node)
      if (n.min === 0 && n.max === 1)
        return `Optional:\n${indent(inner)}`
      if (n.min === 0 && n.max == null)
        return `Zero or more of:\n${indent(inner)}`
      if (n.min === 1 && n.max == null)
        return `One or more of:\n${indent(inner)}`
      if (n.max == null)
        return `At least ${n.min} repetitions of:\n${indent(inner)}`
      return `Between ${n.min} and ${n.max} repetitions of:\n${indent(inner)}`
    }

    case 'either':
      return `Either:\n${n.options.map(o => indent(explain(o))).join('\n')}`

    case 'capture':
      return n.name
        ? `Captured as "${n.name}":\n${indent(explain(n.node))}`
        : `Captured group:\n${indent(explain(n.node))}`

    case 'chars':
      return `Any one of:\n${n.parts.map(p => {
        if (p.type === 'range')
          return indent(`Characters from "${p.from}" to "${p.to}"`)
        if (p.label)
          return indent(p.label)
        if (p.type === 'text')
          return indent(`The character "${p.value}"`)
      }).join('\n')}`

    case 'charPreset':
    case 'tokenPreset':
      return n.label
  }
}

// -----------------------------
// Public API
// -----------------------------

const p = freeze({
  pattern,
  start,
  end,
  text,
  either,
  capture,
  chars,
  range,
  optional,
  zeroOrMore,
  oneOrMore,
  repeat,
  letter,
  digit,
  word,
  whitespace,
  source,
  toRegExp,
  explain
})

export { p }
export default p
