// Permit one transposed, missing or mistyped letter. Use it only when nothing matches directly.
export function near(term: string, word: string) {
  // Four letters say less, so the first one and the length have to be right.
  if (term.length === 4 && (term[0] !== word[0] || word.length !== 4)) return false
  if (term.length < 4 || term.length > 32 || Math.abs(term.length - word.length) > 1) return false
  let i = 0
  while (term[i] === word[i] && i < term.length) i++
  if (term.length !== word.length) {
    return term.length > word.length
      ? term.slice(i + 1) === word.slice(i)
      : word.slice(i + 1) === term.slice(i)
  }
  if (term.slice(i + 1) === word.slice(i + 1)) return true
  return term[i] === word[i + 1] && term[i + 1] === word[i] && term.slice(i + 2) === word.slice(i + 2)
}

// Words for clothes, colors and fabrics that are long enough to recognize with a slip in them.
const vocabulary = (
  'dress gown jumpsuit bomber blazer trench overcoat raincoat jacket parka puffer anorak windbreaker ' +
  'shopper clutch handbag purse backpack skirt miniskirt jeans trousers pants chinos shorts joggers ' +
  'leggings boots heels sandals pumps loafers brogues mules sneakers trainers cardigan sweater jumper ' +
  'pullover turtleneck hoodie sweatshirt shirt blouse camisole sunglasses earrings overshirt fleece ' +
  'black white cream green olive brown beige purple burgundy silver charcoal orange lavender ivory khaki ' +
  'maroon camel coral lilac yellow ' +
  'cotton linen leather denim cashmere suede velvet corduroy merino'
).split(' ')

// "Navy blazr" becomes "navy blazer". Short words are left alone, and so is a different
// first letter, since both could just as well be another word.
export function fixTypos(text: string) {
  return text.replace(/[a-z]{5,}/gi, (typed) => {
    const word = typed.toLowerCase()
    if (vocabulary.some((known) => word === known || word === known + 's' || word + 's' === known))
      return typed
    return vocabulary.find((known) => known[0] === word[0] && near(word, known)) ?? typed
  })
}
