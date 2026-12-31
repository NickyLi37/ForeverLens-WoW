// Is this Lua file only data? The addon that comes with the program has the same file. Its helper
// functions, conditions and loops are the only code that a newer copy may contain, word for word and
// none of it left out. The rest has to be literals and tables, put into the same places.
// Lua also ends a comment at a carriage return, so none may be hidden in one.
const word = /[ \n]+|--(?!\[=*\[)[^\0-\x1f\x7f]*|("(?:[^"\\\n|]|\\["\\n])*")|(\[=\[[^|]*?\]=\])|(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|(\.\.\.|\.\.|[=~<>]=|[-+*/%#<>=(){}[\];,.])/y
const own = new Set(['function', 'if', 'for', 'while', 'repeat', 'return', 'local', 'then', 'do', 'else', 'elseif',
  'end', 'until', 'break', 'and', 'or', 'not', 'in'])
const values = new Set(['true', 'false', 'nil'])

function split(text) {
  const words = [], kinds = []
  word.lastIndex = 0
  while (word.lastIndex < text.length) {
    const at = word.lastIndex
    const m = word.exec(text)
    if (!m) throw Error('unexpected text at ' + at)
    // 1 string, 2 long string, 3 number, 4 name, 5 sign
    const kind = m[1] ? 1 : m[2] ? 2 : m[3] ? 3 : m[4] ? 4 : m[5] ? 5 : 0
    if (!kind) continue
    // A control character has no place in what the game shows. A line break is written \n.
    if (kind < 3 && /[\0-\x08\x0b-\x1f\x7f]/.test(m[0])) throw Error('control character at ' + at)
    words.push(m[0])
    kinds.push(kind)
  }
  return { words, kinds }
}

/** Reads a whole file and returns its code. With `known` it has to be exactly that code. */
function read(text, known) {
  const { words, kinds } = split(text)
  const code = new Set()
  const helpers = new Set(), locals = new Set()
  let at = 0
  const fail = (what) => {
    throw Error(what + ' at word ' + at + ': ' + words.slice(at, at + 4).join(' ').slice(0, 60))
  }
  const is = (sign) => words[at] === sign && kinds[at] > 3
  const expect = (sign) => (is(sign) ? at++ : fail('expected ' + sign))
  function trust(piece) {
    if (known && !known.has(piece)) fail('unknown code')
    code.add(piece)
  }
  const name = () => (kinds[at] === 4 && !own.has(words[at]) && !values.has(words[at]) ? words[at++] : fail('expected a name'))
  function list(end, deep) {
    while (!is(end)) {
      value(deep)
      if (!is(end)) expect(',')
    }
    at++
  }
  function table(deep) {
    while (!is('}')) {
      if (is('[')) {
        at++
        if (kinds[at] !== 1 && kinds[at] !== 3) fail('expected a key')
        at++
        expect(']')
        expect('=')
      } else if (kinds[at] === 4 && words[at + 1] === '=') {
        name()
        at++
      }
      value(deep)
      if (!is('}')) expect(',')
    }
    at++
  }
  function value(deep = 0) {
    if (deep > 12) fail('too deep')
    if (kinds[at] < 4) at++
    else if (is('{')) {
      at++
      table(deep + 1)
    } else if (is('-') && kinds[at + 1] === 3) at += 2
    else if (kinds[at] === 4 && values.has(words[at])) at++
    else if (helpers.has(words[at]) && words[at + 1] === '(') {
      at += 2
      list(')', deep + 1)
    } else if (words.slice(at, at + 4).join('') === 'F.art..' && kinds[at + 4] === 1) at += 5
    else if (words.slice(at, at + 4).join('') === 'F.locale==' && kinds[at + 4] === 1 && words[at + 5] === 'and') {
      at += 6
      value(deep + 1)
      expect('or')
      value(deep + 1)
    } else fail('no plain value')
  }
  /** The words up to the `end` that closes this block. */
  function block(from) {
    let open = 0
    do {
      if (at >= words.length) fail('no end')
      const w = kinds[at] === 4 ? words[at] : ''
      if (w === 'function' || w === 'if' || w === 'for') open++
      else if (w === 'while' || w === 'repeat') fail('unknown code')
      else if (w === 'end') open--
      at++
    } while (open)
    trust(words.slice(from, at).join(' '))
  }
  /** F.items, B.classes[#] and so on: where the values go. */
  function place() {
    const from = at
    let path = name()
    for (;;) {
      if (is('.')) {
        at++
        path += '.' + name()
      } else if (is('[') && (kinds[at + 1] === 3 || kinds[at + 1] === 1)) {
        at += 2
        expect(']')
        path += '[#]'
      } else break
    }
    if (at === from + 1 && !locals.has(path)) fail('unknown name')
    return path
  }
  function statement() {
    const from = at
    if (is('local')) {
      if (words[at + 1] === 'function') {
        at++
        helpers.add(words[at + 1])
        return block(from)
      }
      at++
      locals.add(name())
      if (!is('=')) return trust(words.slice(from, at).join(' '))
      at++
      // An alias such as `local B = F.bis`.
      if (kinds[at] === 4 && !values.has(words[at]) && !helpers.has(words[at])) {
        name()
        while (is('.')) {
          at++
          name()
        }
        return trust(words.slice(from, at).join(' '))
      }
      trust(words.slice(from, at).join(' '))
      return value()
    }
    if (is('function') || is('for')) return block(from)
    if (is('if')) {
      while (!is('then')) at++ >= words.length && fail('no then')
      at++
      trust(words.slice(from, at).join(' '))
      if (is('return')) {
        at++
        expect('end')
        return trust(words.slice(from, at).join(' '))
      }
      while (!is('end')) statement()
      at++
      return
    }
    if (words[at + 1] === '(' && helpers.has(words[at])) {
      at += 2
      return list(')', 1)
    }
    if (words.slice(at, at + 4).join('') === 'F.teach(') {
      at += 4
      trust('F.teach(')
      return list(')', 1)
    }
    trust(place() + ' =')
    expect('=')
    value()
  }
  while (at < words.length) statement()
  if (known && code.size < known.size) fail('missing code')
  return code
}

/** Why `text` is not just data for this program, whose own copy of the file is `copy`, or nothing. */
function strange(text, copy) {
  const known = read(copy)
  try {
    read(text, known)
  } catch (error) {
    return error.message
  }
}
/** The code of a file. It changes when helper functions change. */
const codeOf = (text) => [...read(text)].sort()
module.exports = { strange, codeOf }
