const scenes = [...document.querySelectorAll('.film section')]
const progress = document.querySelector('.track div')
const clamp = (t) => Math.max(0, Math.min(1, t))
const fade = (t) => 1 - (1 - clamp(t)) ** 3
let total = 0
for (const scene of scenes) {
  scene.start = total
  total += Number(scene.dataset.duration)
  scene.end = total
}
window.duration = total
window.markers = scenes.map((s) => (s.start + s.end) / 2)
window.seek = (time) => {
  const pixels = progress.offsetWidth
  const completed = Math.round(pixels * clamp(time / total))
  progress.style.transform = 'scaleX(' + completed / pixels + ')'
  scenes.forEach((scene, i) => {
    const local = time - scene.start
    const left = scene.end - time
    const dissolve = i === 2 || i === 6
    const active = local >= 0 && left > -0.3
    scene.style.display = active ? 'block' : 'none'
    if (!active) return
    scene.style.opacity = i === 0 ? 1 : clamp(local / (dissolve ? 0.14 : 0.24))
    const heading = scene.querySelector('h1')
    const titleAmount = i === 0 || i === 2 ? 1 : fade(local / 0.58)
    heading.style.transform = 'translateY(' + Math.round(45 * (1 - titleAmount)) + 'px)'
    heading.style.opacity = clamp(titleAmount * 2)
    const window = scene.querySelector('.window')
    if (window) {
      window.style.marginTop = (dissolve ? 0 : Math.round(66 * (1 - fade(local / 0.53)))) + 'px'
    }
    const caption = scene.querySelector('p')
    const amount = fade((local - (dissolve ? 0.1 : 0.23)) / 0.38)
    caption.style.opacity = amount
    caption.style.transform = 'translateY(' + Math.round(24 * (1 - amount)) + 'px)'
    const tap = scene.querySelector('.touch')
    if (tap) {
      const phase = clamp((0.7 - left) / 0.65)
      tap.style.opacity = Math.sin(phase * Math.PI)
      tap.style.transform = 'scale(' + (0.22 + 0.88 * fade(phase)) + ')'
    }
    const corners = scene.querySelector('.corners')
    if (corners) {
      const enter = fade((local - 0.25) / 0.7)
      corners.style.opacity = enter
      corners.style.transform = 'scale(' + (1.12 - 0.12 * enter) + ')'
    }
  })
}
window.seek(0)
