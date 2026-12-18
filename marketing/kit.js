const copy = JSON.parse(document.getElementById('content').textContent)
const element = (id) => document.getElementById(id)
const formats = [...document.querySelectorAll('[data-format]')]
const video = document.querySelector('video')
const reel = element('reel')
const still = element('still')
let format = 'Carousel'
let position = 0
const frames = ['01-find', '02-compare', '03-style', '04-wear']
function shot(i) {
  return format + '/' + frames[i] + '.jpg'
}
function show(n) {
  position = n
  const film = format === 'Film'
  const link = format === 'Link'
  const size = link ? '1200 × 630' : format === 'Carousel' ? '1080 × 1350' : '1080 × 1920'
  const source = film ? 'AskCloset-shopping.mp4' : link ? 'share.jpg' : shot(n)
  const description = film ? copy.description : copy.images[link ? 4 : n]
  if (!film) {
    video.pause()
    still.src = source
    still.alt = description
  }
  element('alt-title').textContent = film ? 'Video description' : 'Image description'
  element('video-info').textContent = description
  still.hidden = film
  video.hidden = !film
  reel.hidden = film || link
  Array.from(reel.children).forEach((button, i) => button.setAttribute('aria-pressed', i === n))
  element('info').textContent = (film ? '24 sec · ' : link ? '' : n + 1 + ' / 4 · ') + size
  const download = element('download')
  download.href = source
  download.firstChild.textContent = film ? 'Save film ' : 'Save image '
}
function select(next) {
  format = next
  element('caption').textContent = copy[format]
  element('status').textContent = ''
  formats.forEach((b) => b.setAttribute('aria-pressed', b.dataset.format === format))
  reel.replaceChildren()
  if (format === 'Carousel' || format === 'Stories') {
    frames.forEach((name, i) => {
      const button = document.createElement('button')
      button.setAttribute('aria-label', i + 1 + ' of 4, ' + name.split('-')[1])
      const image = document.createElement('img')
      image.src = shot(i)
      image.alt = ''
      button.append(image)
      button.addEventListener('click', () => show(i))
      button.addEventListener('keydown', (event) => {
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
        if (!step) return
        event.preventDefault()
        const target = (position + step + frames.length) % frames.length
        show(target)
        reel.children[target].focus()
      })
      reel.append(button)
    })
  }
  show(position)
}
formats.forEach((button) => button.addEventListener('click', () => select(button.dataset.format)))
element('copy').addEventListener('click', async () => {
  const caption = element('caption')
  const status = element('status')
  try {
    await navigator.clipboard.writeText(caption.textContent)
    status.textContent = 'Caption copied'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(caption)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    status.textContent = 'Text selected. Use your device’s Copy command.'
  }
})
select(format)
