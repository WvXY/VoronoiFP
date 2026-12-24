import { createElement, type ReactElement, type ReactNode } from 'react'

// Browser-native MathML. Build the fixed expressions once; dragging a site
// only changes the worked example, not the mathematical typesetting.
type Token = string | number | ReactElement
function atom(token: Token): ReactElement {
  if (typeof token === 'number') return createElement('mn', null, token)
  if (typeof token !== 'string') return token
  return createElement(/^\p{L}+$/u.test(token) ? 'mi' : 'mo', null, token)
}
const group = (tag: string, ...tokens: Token[]) => createElement(tag, null, ...tokens.map(atom))
const row = (...tokens: Token[]) => group('mrow', ...tokens)
const sub = (base: Token, index: Token) => group('msub', base, index)
const power = (base: Token, index: Token) => group('msup', base, index)
const square = (base: Token) => power(base, 2)
const frac = (a: Token, b: Token) => group('mfrac', a, b)
const root = (a: Token) => group('msqrt', a)
const sum = (lower: Token, upper?: Token) =>
  upper === undefined ? group('munder', '∑', lower) : group('munderover', '∑', lower, upper)
const parens = (...tokens: Token[]) => row('(', ...tokens, ')')
const norm = (...tokens: Token[]) => row('‖', ...tokens, '‖')
const score = (i: string) => row(sub('s', i), parens('x'))
const site = (i: string) => sub('p', i)
const bisector = row(square(norm('x', '−', site('i'))), '=', square(norm('x', '−', site('j'))))
const differential = createElement('mi', { mathvariant: 'normal' }, 'd')
const oneLess = row('t', '−', 1)
const nextVertex = row('k', '+', 1)

function line(label: string, ...tokens: Token[]) {
  return createElement('math', { display: 'block', 'aria-label': label, key: label }, row(...tokens))
}
function formula(tag: string, title: string, ...lines: ReactElement[]) {
  return { tag, title, lines }
}

const equations = {
  nearest: formula(
    '1',
    'Nearest site',
    line(
      'The score of site i is the squared distance from x to p i',
      score('i'),
      '=',
      square(norm('x', '−', site('i'))),
    ),
    line(
      'The winning index minimizes the score',
      power('i', '∗'),
      '∈',
      group('munder', 'arg min', 'i'),
      score('i'),
    ),
  ),
  cell: formula(
    '1a',
    'Voronoi cell',
    line(
      'A point in the footprint belongs to cell i when its score is no larger than any other site’s score',
      'x',
      '∈',
      sub('C', 'i'),
      '⇔',
      score('i'),
      '≤',
      score('j'),
      ',',
      '∀',
      'j',
    ),
  ),
  rooms: formula(
    '2',
    'Room area',
    line(
      'Room r is the union of its assigned cells',
      sub('R', 'r'),
      '=',
      group('munder', '⋃', row('i', '∈', sub('I', 'r'))),
      sub('C', 'i'),
    ),
    line(
      'Room area is the sum of the assigned cell areas',
      sub('A', 'r'),
      '=',
      sum(row('i', '∈', sub('I', 'r'))),
      '|',
      sub('C', 'i'),
      '|',
    ),
  ),
  polygon: formula(
    '2a',
    'Shoelace formula',
    line(
      'Each pair of successive vertices contributes the signed cross product',
      sub('D', 'k'),
      '=',
      sub('x', 'k'),
      sub('y', nextVertex),
      '−',
      sub('y', 'k'),
      sub('x', nextVertex),
    ),
    line(
      'Cell area is half the absolute value of the sum of these cross products',
      '|',
      sub('C', 'i'),
      '|',
      '=',
      frac(1, 2),
      '|',
      sum(row('k', '=', 1), 'N'),
      sub('D', 'k'),
      '|',
    ),
  ),
  neighbors: formula(
    '3',
    'Shared wall lengths',
    line(
      'The A B length is the greater of zero and h squared minus r squared divided by h',
      sub('ℓ', 'AB'),
      '=',
      'max',
      parens(0, ',', frac(row(square('h'), '−', square('r')), 'h')),
    ),
    line(
      'The C D length is the greater of zero and r squared minus h squared divided by r',
      sub('ℓ', 'CD'),
      '=',
      'max',
      parens(0, ',', frac(row(square('r'), '−', square('h')), 'r')),
    ),
  ),
  methods: formula(
    '4',
    'Two ways to define a wall',
    line(
      'The explicit segment length is the distance between its junctions',
      'ℓ',
      '=',
      norm(sub('v', 2), '−', sub('v', 1)),
    ),
    line('The implicit bisector is equidistant from sites i and j', bisector),
  ),
  objective: formula(
    '5',
    'Weighted objective',
    line('Sum the weighted penalties', 'E', '=', sum('k'), sub('w', 'k'), sub('E', 'k')),
    line(
      'With fixed weights the gradient is the sum of the weighted penalty gradients',
      '∇',
      'E',
      '=',
      sum('k'),
      sub('w', 'k'),
      '∇',
      sub('E', 'k'),
    ),
  ),
  area: formula(
    '5a',
    'Room area penalty',
    line(
      'Number of rooms times the sum of squared errors in area shares',
      sub('E', 'A'),
      '=',
      'm',
      sum(row('r', '=', 1), 'm'),
      square(parens(frac(sub('A', 'r'), 'S'), '−', frac(sub('T', 'r'), 'T'))),
    ),
  ),
  wall: formula(
    '5b',
    'Interior wall penalty',
    line(
      'Wall loss is 0.05 times the sum of smoothed lengths divided by the square root of floor area',
      sub('E', 'W'),
      '=',
      frac(0.05, root('S')),
      sum(row('e', '∈', 'W')),
      sub('L', 'e'),
    ),
    line(
      'Each length sums the smoothed horizontal and vertical changes',
      sub('L', 'e'),
      '=',
      'h',
      parens('Δ', sub('x', 'e')),
      '+',
      'h',
      parens('Δ', sub('y', 'e')),
    ),
  ),
  smoothing: formula(
    '5b′',
    'Smoothed absolute value',
    line(
      'h of t is the square root of t squared plus epsilon squared, minus epsilon',
      'h',
      parens('t'),
      '=',
      root(row(square('t'), '+', square('ε'))),
      '−',
      'ε',
    ),
    line('Epsilon is 0.0008 times the square root of floor area', 'ε', '=', 0.0008, root('S')),
  ),
  topology: formula(
    '5c',
    'Connectivity penalty',
    line(
      'Sum the squared distances between attracted pairs and divide by floor area',
      sub('E', 'C'),
      '=',
      frac(1, 'S'),
      sum(row(parens('i', ',', 'j'), '∈', 'P')),
      square(norm(site('i'), '−', site('j'))),
    ),
  ),
  lloyd: formula(
    '5d',
    'Site spacing penalty',
    line(
      'Sum the integral of squared distance to each site over its cell, then multiply by n over S squared',
      sub('E', 'L'),
      '=',
      frac('n', square('S')),
      sum(row('i', '=', 1), 'n'),
      sub('∫', sub('C', 'i')),
      square(norm('x', '−', site('i'))),
      differential,
      'x',
    ),
  ),
  gradient: formula(
    '6',
    'Area loss and slope',
    line('Room A has area three times the sum of x and eight', 'A', parens('x'), '=', 3, parens('x', '+', 8)),
    line(
      'Loss is four times the square of the ratio of the area error to sixty',
      'E',
      parens('x'),
      '=',
      4,
      square(parens(frac(row('A', parens('x'), '−', 36), 60))),
    ),
    line(
      'The derivative is the difference between x and four, divided by fifty',
      frac(row(differential, 'E'), row(differential, 'x')),
      '=',
      frac(row('x', '−', 4), 50),
    ),
  ),
  difference: formula(
    '6a',
    'Central difference',
    line(
      'Estimate the derivative by subtracting the losses at x plus h and x minus h and dividing by twice h',
      sub('g', 'h'),
      '=',
      frac(row('E', parens('x', '+', 'h'), '−', 'E', parens('x', '−', 'h')), row(2, 'h')),
    ),
  ),
  descent: formula(
    '6b',
    'Downhill step',
    line(
      'Subtract twenty-five times the slope from x',
      sub('x', 'next'),
      '=',
      'x',
      '−',
      25,
      frac(row(differential, 'E'), row(differential, 'x')),
    ),
  ),
  adam: formula(
    '7',
    'Adam update',
    line(
      'The trial change in a coordinate uses the first moment divided by the square root of the second moment plus ten to the minus ten',
      'Δ',
      sub('q', 't'),
      '=',
      '−',
      sub('α', 't'),
      frac(sub('m', 't'), row(root(sub('v', 't')), '+', power(10, row('−', 10)))),
    ),
    line(
      'Alpha is the base step size corrected for moment bias',
      sub('α', 't'),
      '=',
      sub('η', 't'),
      frac(root(row(1, '−', power(0.999, 't'))), row(1, '−', power(0.9, 't'))),
    ),
  ),
  moments: formula(
    '7a',
    'Running moments',
    line(
      'First moment: 0.9 times the previous moment plus 0.1 times the gradient',
      sub('m', 't'),
      '=',
      0.9,
      sub('m', oneLess),
      '+',
      0.1,
      sub('g', 't'),
    ),
    line(
      'Second moment: 0.999 times the previous moment plus 0.001 times the squared gradient',
      sub('v', 't'),
      '=',
      0.999,
      sub('v', oneLess),
      '+',
      0.001,
      group('msubsup', 'g', 't', 2),
    ),
  ),
  junction: formula(
    'A',
    'Moving a junction',
    line('The squared distances from a wall point to its two sites are equal', bisector),
    line(
      'The vertex Jacobian times the derivative of the vertex with respect to a site coordinate equals minus the constraint derivative',
      sub('J', 'x'),
      frac(row(differential, 'x'), row(differential, 'q')),
      '=',
      '−',
      frac(row('∂', 'F'), row('∂', 'q')),
    ),
  ),
}

export const weightedLoss = createElement(
  'math',
  { display: 'inline', 'aria-label': 'Total loss equals the sum of each weight times its penalty' },
  row('E', '=', sub('∑', 'k'), sub('w', 'k'), sub('E', 'k')),
)

export function Formula({
  name,
  result,
  children,
}: {
  name: keyof typeof equations
  result?: ReactNode
  children?: ReactNode
}) {
  const { title, tag, lines } = equations[name]
  return (
    <figure className="equation">
      <figcaption>
        {title}
        <span>({tag})</span>
      </figcaption>
      <div className="equation-lines">{lines}</div>
      {children && <p>{children}</p>}
      {result && <div className="equation-result">{result}</div>}
    </figure>
  )
}
