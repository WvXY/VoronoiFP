import { createElement, type ReactElement } from 'react'

// Browser-native MathML. Build the fixed expressions once; dragging a site
// only changes the worked example, not the mathematical typesetting.
type Token = string | number | ReactElement
function atom(token: Token): ReactElement {
  if (typeof token === 'number') return createElement('mn', null, token)
  if (typeof token !== 'string') return token
  return createElement(/^\p{L}+$/u.test(token) ? 'mi' : 'mo', null, token)
}
export const group = (tag: string, ...tokens: Token[]) => createElement(tag, null, ...tokens.map(atom))
export const row = (...tokens: Token[]) => group('mrow', ...tokens)
export const sub = (base: Token, index: Token) => group('msub', base, index)
export const power = (base: Token, index: Token) => group('msup', base, index)
export const square = (base: Token) => power(base, 2)
export const frac = (a: Token, b: Token) => group('mfrac', a, b)
export const root = (a: Token) => group('msqrt', a)
export const sum = (lower: Token, upper?: Token) =>
  upper === undefined ? group('munder', '∑', lower) : group('munderover', '∑', lower, upper)
export const parens = (...tokens: Token[]) => row('(', ...tokens, ')')
export const norm = (...tokens: Token[]) => row('‖', ...tokens, '‖')
export const site = (i: string) => sub('p', i)
export const differential = createElement('mi', { mathvariant: 'normal' }, 'd')

export function line(label: string, ...tokens: Token[]) {
  return createElement('math', { display: 'block', 'aria-label': label, key: label }, row(...tokens))
}
export function formula(tag: string, title: string, ...lines: ReactElement[]) {
  return { tag, title, lines }
}
