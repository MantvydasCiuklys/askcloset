// These combinations come from the same shopping example as the in-app check.
// The page uses only public sample art and never reads a visitor's wardrobe.
const looks = [
  {
    ids: ['jeans', 'sneakers', 'blackbag', 'glasses'],
    description: 'relaxed jeans, court sneakers, a black bag and sunglasses',
  },
  {
    ids: ['pants', 'loafers', 'tote', 'hoops'],
    description: 'tailored trousers, loafers, a suede tote and gold hoops',
  },
  {
    ids: ['satin', 'heels', 'redbag', 'hoops'],
    description: 'a satin midi skirt, slingback heels, a burgundy bag and gold hoops',
  },
]
const check = document.querySelector('.chapter .textlink')
const board = document.querySelector('.board')
const collage = board.querySelector('.arrange')
const picker = board.querySelector('.options')
const occasions = Array.from(picker.querySelectorAll('button'))
const swap = board.querySelector('.swap')
const note = board.querySelector('[role="status"]')
let sweater = false
let current = 0

function changeLook() {
  const { ids, description } = looks[current]
  const caption = sweater ? 'From the closet · Red sweater' : 'In the shop · Red cardigan'
  check.href = '/?example=cherry&occasion=' + encodeURIComponent(occasions[current].textContent.trim())
  note.textContent = caption
  swap.querySelector('span').textContent = sweater ? 'Try the cardigan' : 'Try the sweater'
  collage.dataset.occasion = String(current)
  collage.setAttribute('aria-label', caption + ' with ' + description)
  occasions.forEach((button, i) => button.setAttribute('aria-pressed', String(i === current)))
  const sources = {
    top: sweater ? 'knit' : 'cherry',
    bottom: ids[0],
    shoes: ids[1],
    bag: ids[2],
    extra: ids[3],
  }
  for (const [role, id] of Object.entries(sources)) {
    const image = collage.querySelector('.' + role)
    const url = '/catalog/' + id + '.webp'
    if (image.getAttribute('src') === url) continue
    image.src = url
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      image.animate?.([{ opacity: 0.35 }, { opacity: 1 }], { duration: 210, easing: 'ease-out' })
    }
  }
}

occasions.forEach((button, index) => {
  button.addEventListener('click', () => {
    current = index
    changeLook()
  })
})
swap.addEventListener('click', () => {
  sweater = !sweater
  changeLook()
})
picker.hidden = false
swap.hidden = false
