/** הלוגו של ביפון כציור וקטורי, לפי השלט. תחום הציור: 54..1373 על 15..928 */
const ring = (r1, r2) => {
  const s = 0.636, c = 0.772 // ±39.5°
  const p = (r, k) => `${274.5 + k * r * s} ${225 - r * c}`
  return r1 ? `M${p(r2, -1)}A${r2} ${r2} 0 0 1 ${p(r2, 1)}L${p(r1, 1)}A${r1} ${r1} 0 0 0 ${p(r1, -1)}Z` : `M${p(r2, -1)}A${r2} ${r2} 0 0 1 ${p(r2, 1)}L274.5 225Z`
}
export const LOGO_BOX = { x: 54, y: 15, w: 1319, h: 913 }
export const logo = ({ white = '#fff', teal = '#35a3ae', orange = '#ff8a1f' } = {}) => `
  <path fill="${white}" d="M54 200H184V928H54Z"/>
  <path fill="${white}" d="M216 200L274.5 249L333 200V778H216Z"/>
  <path fill="${orange}" d="${ring(56, 90)}${ring(108, 145)}${ring(163, 206)}"/>
  <path fill="${teal}" d="${ring(0, 40)}"/>
  <path fill="${white}" d="M378 200H620A220 289 0 0 1 620 778H378V637H602C672 637 715 575 715 484S672 322 602 322H490V430H544A28 28 0 0 1 572 458V543H378Z"/>
  <path fill="${white}" d="M873 779V768L1006 634H1172A43 43 0 0 0 1172 548V532L1290 471A165 165 0 0 1 1208 779Z"/>
  <path fill="${teal}" fill-rule="evenodd" d="M908 202H1171A174 174 0 0 1 1171 550H1005V634L873 770V237A35 35 0 0 1 908 202ZM1005 326V428H1161A51 51 0 0 0 1161 326Z"/>`
