// Stores name a product in the language of the page, and a link repeats that name.
// Turn the common words for clothes and colors into the English ones we understand.
// Lithuanian, German, French, Spanish, Italian and Polish, without accents. Endings
// change with gender and number, so most entries leave them open.
const garments: [string, RegExp][] = [
  ['bomber', /\bbomberjacken?\b/],
  // Longer names first: a "marškinėliai" is a T-shirt, "marškiniai" a shirt.
  ['t shirt', /\b(marskinel\w*|koszulk\w*|camisetas?|magliett\w*|tricou)\b/],
  ['shirt', /\b(marskini\w*|\w*hemd(?:en)?|chemises?|camisas?|camici[ae]|koszul[aey]?)\b/],
  ['blouse', /\b(palaidin\w*|\w*blusen?|blusas?|chemisiers?|camicett\w*|bluzk\w*)\b/],
  ['cardigan', /\b(kardigan\w*|\w*strickjacken?|suseg\w* megztin\w*|rebecas?)\b/],
  ['hoodie', /\b(dzemper\w*|kapuzenpullover|sudaderas?|felp[ae]|bluz[ay])\b/],
  ['turtleneck', /\b(golf(?:as|ai|iuk\w*)|rollkragen\w*|dolcevita|cuello alto)\b/],
  ['sweater', /\b(megztin\w*|\w*pullis?|strick\w*pullover|maglion\w*|maglia|sueters?|swetr?\w*)\b/],
  // These words also mean something else in English. Ask before using them.
  ['maybe hoodie', /\bpull\b/],
  ['maybe jumpsuit', /\brobes?\b/],
  ['maybe miniskirt', /\brock\b/],
  ['maybe joggers', /\bhosen?\b/],
  ['jumpsuit', /\b(kombinezon\w*|combinaisons?|jumpsuits?)\b/],
  ['dress', /\b(suknel\w*|\w*kleid(?:er)?|vestidos?|vestit[oi]|abit[oi]|sukien\w*)\b/],
  ['jeans', /\b(dzins\w*|jeans(?:hosen?|y)|dzinsy|vaqueros?)\b/],
  ['shorts', /\b(sortai|sortu|bermudas?|szort\w*|pantaloncini)\b/],
  ['leggings', /\b(tampres|legginsy|mallas)\b/],
  [
    'trousers',
    /\b(kelnes?|kelniu|(?!\w*(?:strumpf|unter)hose)\w{3,}hosen?|pantalon(?:es|i|s)?|spodn\w*)\b/,
  ],
  ['skirt', /\b(sijon\w*|\w+rock|jupes?|faldas?|gonn[ae]|spodnic\w*)\b/],
  // Outfit advice depends on these, so name them before a plain coat or jacket.
  ['winter jacket', /\b(ziemin\w* striuk\w*|winterjacken?|kurtk\w* zimow\w*)\b/],
  ['winter coat', /\b(ziemin\w* palt\w*|wintermantel|plaszcz\w* zimow\w*)\b/],
  ['winter boots', /\b(ziemin\w* (?:bat|aulin)\w*|winterstiefel|winterschuhe?)\b/],
  ['raincoat', /\b(lietpalt\w*|regenmantel|regenjacken?|impermeables?|impermeabil[ei])\b/],
  ['rain boots', /\b(gumin\w* bat\w*|gummistiefel)\b/],
  ['blazer', /\b(svark\w*|sakkos?|marynark\w*|zakiet\w*|americanas?)\b/],
  ['puffer', /\b(pukin\w*|daunenjacken?|doudounes?|piumin[oi]|plumiferos?)\b/],
  [
    'coat',
    /\b(palt(?:as|ai|o|u)|apsiaust\w*|(?!\w*bademantel)\w*mantel|manteaux?|abrigos?|cappott[oi]|plaszcz\w*)\b/,
  ],
  ['vest', /\b(liemene(?!l)\w*|\w*westen?|chalecos?|kamizelk\w*)\b/],
  [
    'jacket',
    /\b(striuk\w*|svarkel\w*|\w*jacken?|vestes?|blousons?|chaquetas?|cazadoras?|giacc\w*|kurtk\w*)\b/,
  ],
  [
    'sneakers',
    /\b(sportbaci\w*|kedai|kedu|turnschuhe?|\w*sneakers?y?|baskets|zapatillas?|scarpe da ginnastica|trampki)\b/,
  ],
  [
    'boots',
    /\b(aulin\w*|ilgaauli\w*|\w*stiefel(?:etten?)?|bottes|bottines?|botas|botin(?:es)?|stival\w*|botki|kozaki)\b/,
  ],
  ['heels', /\b(aukstakuln\w*|escarpins?|tacon(?:es)?|decollete|szpilki)\b/],
  ['sandals', /\b(basut\w*|slepet\w*|sandal(?:en|es|ias?|i|o|y))\b/],
  ['loafers', /\b(mokas\w*|mocas\w*|mocassin\w*)\b/],
  ['flats', /\b(balerin\w*|ballerin\w*|bailarinas?)\b/],
  ['slippers', /\b(hausschuhe?|pantoufles?|chaussons?|pantofole|kapcie)\b/],
  ['shoes', /\b(bat(?:ai|u|eliai)|(?!\w*handschuh)\w*schuhe?|chaussures?|zapatos?|scarp[ae]|buty)\b/],
  ['backpack', /\b(kuprin\w*|sac a dos|mochilas?|zain[oi]|plecak\w*)\b/],
  ['bag', /\b(rankin\w*|kreps(?:ys|iai)|\w*taschen?|sacs?|bolsos?|bors[ae]|toreb\w*)\b/],
  [
    'sunglasses',
    /\b(akiniai nuo saules|saules akiniai|sonnenbrillen?|lunettes de soleil|gafas de sol|occhiali da sole|okulary przeciwsloneczne)\b/,
  ],
  ['earrings', /\b(auskar\w*|ohrringe?|boucles d'? ?oreilles?|pendientes|orecchini|kolczyki)\b/],
  // These have no illustration, but knowing them helps to suggest a photo.
  [
    'scarf',
    /\b(salik\w*|skar(?:a|os|eles?)|schals?|halstuch|echarpes?|foulards?|bufandas?|sciarp[ae]|szalik\w*)\b/,
  ],
  ['belt', /\b(dirz\w*|\w*gurtel|ceintures?|cinturon(?:es)?|cintur[ae]|pasek|paski)\b/],
  ['hat', /\b(kepur\w*|skrybel\w*|mutzen?|bonnets?|casquettes?|gorr[ao]s?|cappell[oi]|czapk\w*)\b/],
  ['gloves', /\b(pirstin\w*|handschuhe?|gants?|guantes?|guanti|rekawiczk\w*)\b/],
  [
    'socks',
    /\b(kojin\w*|pedkeln\w*|socken|strumpf\w*|chaussettes?|collants?|calcetin(?:es)?|calzin[oi]|skarpet\w*|rajstopy)\b/,
  ],
  [
    'swimsuit',
    /\b(maudym\w*|badeanzuge?|badehosen?|maillots? de bain|banadores?|costum[ei] da bagno|stroj kapielowy)\b/,
  ],
  ['pajamas', /\b(pizam\w*|schlafanzuge?|pijamas?|pigiama)\b/],
  [
    'suit',
    /\b(kostiumas|kostiumai|trening(?:as|ai|u)|\w*anzuge?|survetements?|trajes?|chandal(?:es)?|garnitur\w*|dres(?:y|ow\w*)?)\b/,
  ],
  [
    'umbrella',
    /\b(sket(?:is|ys|i)|skeciai|regenschirme?|parapluies?|paraguas|ombrell[oi]|parasolk\w*)\b/,
  ],
  [
    'underwear',
    /\b(liemenel\w*|unterwasche|unterhosen?|soutien ?gorge|sujetador(?:es)?|reggisen[oi]|biustonosz\w*)\b/,
  ],
]
const shades: [string, RegExp][] = [
  [
    'navy',
    /\b(tamsiai melyn\w*|tamsiai zydr\w*|dunkelblau\w*|marineblau\w*|(?:bleu )?marine|azul marino|blu (?:scuro|navy)|granatow\w*|ciemnoniebiesk\w*)\b/,
  ],
  [
    'light blue',
    /\b(sviesiai melyn\w*|zydr\w*|hellblau\w*|bleu clair|bleu ciel|azul claro|celestes?|azzurr[oaie]|blekitn\w*|jasnoniebiesk\w*)\b/,
  ],
  ['black', /\b(juod\w*|schwarz\w*|noire?s?|negr[oa]s?|ner[oaie]|czarn\w*)\b/],
  ['white', /\b(balt(?:a|as|i|os|u)|weiss\w*|blanc(?:he)?s?|blanc[oa]s?|bianc(?:o|a|hi|he)|bial\w*)\b/],
  ['gray', /\b(pilk\w*|grau\w*|gris(?:e|es)?|grigi[oae]?|szar[yaei]\w*)\b/],
  ['burgundy', /\b(bordo|bordine\w*|vysnin\w*|weinrot\w*|burdeos|bordowy|bordowa|bordowe)\b/],
  ['red', /\b(raudon\w*|rot(?:e|er|es|en)?|rouges?|roj[oa]s?|ross[oaie]|czerwon\w*)\b/],
  ['pink', /\b(rozin\w*|ros[ae]|rosad[oa]s?|rozow\w*)\b/],
  ['purple', /\b(violetin\w*|purpurin\w*|lila|violett?[ae]?|morad[oa]s?|viola|fioletow\w*)\b/],
  ['olive', /\b(chaki|samanin\w*|oliv(?:grun)?|oliwkow\w*|verde oliva)\b/],
  ['green', /\b(zali(?:a|as|i|os|u)|gruen\w*|grun\w*|verte?s?|verd[ei]s?|zielon\w*)\b/],
  ['blue', /\b(melyn\w*|blau\w*|bleue?s?|azul(?:es)?|blu|niebiesk\w*)\b/],
  ['brown', /\b(rud(?:a|as|i|os|u)|braun\w*|marron(?:e|es|i)?|brazow\w*)\b/],
  ['yellow', /\b(gelton\w*|gelb\w*|jaunes?|amarill[oa]s?|giall[oaei]|zolt\w*)\b/],
  ['orange', /\b(oranzin\w*|naranja|arancion\w*|pomaranczow\w*)\b/],
  ['cream', /\b(kremin\w*|creme|crema|kremow\w*|ecru)\b/],
  ['beige', /\b(smel(?:io|in\w*)|bezin\w*|bezow\w*)\b/],
  ['gold', /\b(auksin\w*|goldfarben\w*|dorad[oa]s?|dore[es]*|dorat[oaie]|zlot\w*)\b/],
  ['silver', /\b(sidabrin\w*|silberfarben\w*|argente[es]*|platead[oa]s?|argentat[oaie]|srebrn\w*)\b/],
]

// Some of these are also first names, such as "Lana". Leave those out.
const fabrics: [string, RegExp][] = [
  ['suede', /\b(zoms\w*|wildleder\w*|daim|zamsz\w*)\b/],
  ['leather', /\b(odin(?:e|es|is|iai|ai)|leder\w*|cuir|cuero|pelle|skorzan\w*)\b/],
  ['cashmere', /\b(kasmyr\w*|kaschmir\w*|cachemire?a?|kaszmir\w*)\b/],
  ['wool', /\b(viln(?:a|os|on\w*)|woll\w*|laine|welnian\w*)\b/],
  ['cotton', /\b(medviln\w*|baumwoll\w*|coton|algodon|cotone|bawelnian\w*)\b/],
  ['linen', /\b(linin\w*|leinen\w*|lin|lino|lnian\w*)\b/],
  ['silk', /\b(silkin\w*|silko|seiden?\w*|soie|jedwab\w*)\b/],
  ['denim', /\b(dzinsin\w*|jeans(?:jacke|hemd|rock)n?)\b/],
]

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-‐‑–—\s]+/g, ' ')

function translate(text: string, list: [string, RegExp][]) {
  let rest = plain(text)
  const found: { at: number; word: string }[] = []
  for (const [word, pattern] of list)
    // Blank out what is understood, so "tamsiai mėlyna" isn't read as blue as well.
    rest = rest.replace(new RegExp(pattern, 'g'), (match, ...groups) => {
      found.push({ at: groups.find((g): g is number => typeof g === 'number')!, word })
      return ' '.repeat(match.length)
    })
  return { words: found.sort((a, b) => a.at - b.at).map((f) => f.word), rest: rest.trim() }
}

export const garmentsInEnglish = (text: string) => translate(text, garments).words.join(' ')
export const fabricsInEnglish = (text: string) => translate(text, fabrics).words.join(' ')
export const shadesInEnglish = (text: string) => translate(text, shades).words.join(' ')

function parts(text: string) {
  const color = translate(text, shades)
  const fabric = translate(color.rest, fabrics)
  const garment = translate(fabric.rest, garments)
  return { words: [...color.words, ...fabric.words, ...garment.words], garment }
}

// The whole phrase, but only if no word of it is left unexplained.
export function inEnglish(text: string) {
  const { words, garment } = parts(text)
  return garment.rest || garment.words.length !== 1 ? undefined : words.join(' ')
}

// For a search, where other words such as a brand still count.
export function searchInEnglish(text: string) {
  const { words, garment } = parts(text)
  return words.length
    ? [...words, garment.rest]
        .join(' ')
        .replace(/\bmaybe /g, '')
        .trim()
    : undefined
}

// Outfits and comparisons go by the English word in a piece's name. Someone who
// calls it "žieminė striukė" should get the same advice, so add that word.
const known = new Map<string, string>()
export function withEnglishName<T extends { name: string }>(piece: T): T {
  let word = known.get(piece.name)
  if (word === undefined) {
    const { words } = translate(piece.name, garments)
    word = words.length === 1 && !words[0].startsWith('maybe ') ? words[0] : ''
    if (known.size > 2000) known.clear()
    known.set(piece.name, word)
  }
  return !word || piece.name.toLowerCase().includes(word)
    ? piece
    : { ...piece, name: piece.name + ' ' + word }
}
