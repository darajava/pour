for (const button of document.querySelectorAll('.order')) {
  button.addEventListener('click', () => alert('Ordering is not implemented yet.'))
}

// Mobile browser bars change the height while scrolling. Only recapture
// the viewport when the layout width changes, for example on rotation.
if (matchMedia('(pointer: coarse), (hover: none)').matches) {
  let width
  function lockHeight() {
    if (width === innerWidth) return
    width = innerWidth
    document.documentElement.style.setProperty('--page-height', `${innerHeight}px`)
  }
  lockHeight()
  addEventListener('resize', lockHeight)
}

const hero = document.querySelector('.hero')
const slides = [...hero.querySelectorAll('.slide')]
const [previous, next] = hero.querySelectorAll('.controls button')
let current = 0

function show(index) {
  current = (index + slides.length) % slides.length
  hero.classList.toggle('dark', slides[current].matches('.closeup, .evening'))
  slides.forEach((slide, i) => {
    slide.classList.toggle('active', i === current)
    slide.setAttribute('aria-hidden', i !== current)
  })
  document.querySelector('#current').textContent = String(current + 1).padStart(2, '0')
}

previous.onclick = () => show(current - 1)
next.onclick = () => show(current + 1)
hero.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') previous.click()
  if (event.key === 'ArrowRight') next.click()
})

let start
hero.addEventListener('touchstart', event => { start = event.touches[0] }, { passive: true })
hero.addEventListener('touchend', event => {
  const end = event.changedTouches[0]
  const dx = end.clientX - start.clientX
  if (Math.abs(dx) > Math.max(50, Math.abs(end.clientY - start.clientY))) {
    show(current + (dx < 0 ? 1 : -1))
  }
}, { passive: true })

const wordmark = hero.querySelector('h1')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// The lettering sits behind the rim and moves independently of the photograph.
let pointerTimer
function pausePointerMotion() {
  clearTimeout(pointerTimer)
  pointerTimer = setTimeout(() => { pointerTimer = null }, 150)
}
addEventListener('scroll', pausePointerMotion, { passive: true })
addEventListener('resize', pausePointerMotion)
hero.addEventListener('pointermove', event => {
  if (pointerTimer || reduced.matches || event.pointerType !== 'mouse') return
  const { left, top, width, height } = hero.getBoundingClientRect()
  wordmark.style.translate = `${-48 - (event.clientX - left) / width * 4}% ${2 - (event.clientY - top) / height * 4}%`
})
hero.addEventListener('pointerleave', () => { wordmark.style.translate = '' })
document.querySelectorAll('a[href="#top"]').forEach(link => {
  link.addEventListener('click', () => show(0))
})

new IntersectionObserver(([entry]) => {
  document.documentElement.classList.toggle('past-hero', !entry.isIntersecting)
}).observe(hero)

const visibleFlames = new Set()
let frame, lastFrame
let time = 0

function animate(now) {
  if (lastFrame == null || now - lastFrame >= 32) {
    if (lastFrame != null) time += (now - lastFrame) * .0008
    lastFrame = now
    for (const draw of visibleFlames) draw(time)
  }
  frame = requestAnimationFrame(animate)
}

function updateAnimation() {
  cancelAnimationFrame(frame)
  lastFrame = null
  if (visibleFlames.size && !document.hidden && !reduced.matches) {
    frame = requestAnimationFrame(animate)
  }
}

document.addEventListener('visibilitychange', updateAnimation)
reduced.addEventListener('change', updateAnimation)

// Make a seamless column of rising air once. Red bends the letters sideways,
// green bends them vertically, and the transparent edges leave them still.
function heatShimmer(flame) {
  const map = document.createElement('canvas')
  map.width = 200
  map.height = 768
  const ctx = map.getContext('2d')
  const tile = ctx.createImageData(200, 384)
  const { sin, cos, PI } = Math
  for (let y = 0; y < 384; y++) {
    const phase = 2 * PI * y / 384
    for (let x = 0; x < 200; x++) {
      const i = 4 * (y * 200 + x)
      const dx = x - 100 - 12 * sin(phase * 2)
      const wave = phase * 6 + 1.6 * sin(phase * 3 + x / 24) + x / 28
      tile.data[i] = 128 + 70 * sin(wave) + 32 * sin(phase * 13 - x / 16)
      tile.data[i + 1] = 128 + 42 * cos(wave + x / 12) + 22 * sin(phase * 9)
      tile.data[i + 3] = 255 * Math.max(0, 1 - (dx / 88) ** 2) ** 2
    }
  }
  ctx.putImageData(tile, 0, 0)
  ctx.putImageData(tile, 0, 384)
  const air = wordmark.querySelector('#plume')
  air.setAttribute('href', map.toDataURL())

  // Let the distortion dissipate as it rises away from the wick.
  map.width = 1
  map.height = 300
  const fade = ctx.createLinearGradient(0, 0, 0, 260)
  fade.addColorStop(0, 'transparent')
  fade.addColorStop(1, 'black')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 1, 300)
  wordmark.querySelector('#falloff').setAttribute('href', map.toDataURL())
  wordmark.querySelector('g').classList.add('shimmer')
  return t => {
    // Keep the column over the wick as the lettering moves behind the rim.
    const logo = wordmark.getBoundingClientRect()
    const fire = flame.getBoundingClientRect()
    const units = 748 / logo.width
    const shift = (logo.bottom - fire.top) * units
    air.setAttribute('x', (fire.left + fire.width / 2 - logo.left) * units - 100)
    air.setAttribute('y', -((t * 60 + shift + 384) % 384))
  }
}

// Replace just the bright part of each photograph. Interpolate between the
// two sides of the flame so the rim and wick stay fixed as the tip moves.
function flameBackground(img, x, y, h, radius) {
  const bg = document.createElement('canvas')
  bg.width = 2 * h
  bg.height = Math.round(1.7 * h)
  const ctx = bg.getContext('2d')
  ctx.drawImage(img, h - x, Math.round(1.3 * h) - y)
  const pixels = ctx.getImageData(0, 0, bg.width, bg.height)
  const data = pixels.data
  // The centre of the photographed flame must be opaque, even on a cold load.
  if (!data[4 * (h * bg.width + h) + 3]) return null
  for (let row = 0; row < bg.height; row++) {
    const z = (Math.round(1.3 * h) - row) / h
    if (z <= 0 || z > 1.08) continue
    const r = Math.round(radius * Math.sqrt(Math.max(0, 1 - z)) + .15 * h)
    const center = 4 * (row * bg.width + h)
    for (let dx = -r; dx <= r; dx++) {
      const blend = Math.min(1, (r - Math.abs(dx)) / (.1 * h), z * 12, (1.08 - z) * 14)
      for (let c = 0; c < 3; c++) {
        const left = data[center - 4 * r + c]
        const right = data[center + 4 * r + c]
        const i = center + 4 * dx + c
        data[i] += (left + (right - left) * (.5 + dx / (2 * r)) - data[i]) * blend
      }
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return bg
}

async function addFlame(img, x, y, h, radius) {
  try {
    await img.decode()
  } catch {
    return
  }
  let bg = flameBackground(img, x, y, h, radius)
  if (!bg) {
    await new Promise(requestAnimationFrame)
    bg = flameBackground(img, x, y, h, radius)
    if (!bg) return // Keep the original photo if the browser still gives us a blank canvas.
  }
  const layer = document.createElement('div')
  layer.className = 'fire'
  layer.setAttribute('aria-hidden', 'true')
  const canvas = document.createElement('canvas')
  canvas.width = bg.width
  canvas.height = bg.height
  const base = Math.round(1.3 * h)
  canvas.style.cssText = `--left:${x - h};--top:${y - base};--width:${bg.width}`
  layer.append(canvas)
  const host = img.closest('.slide, .photo')
  const shimmer = host.matches('.studio') && heatShimmer(canvas)
  host.append(layer)
  const ctx = canvas.getContext('2d')

  // Fade back into the photographed ember at the wick.
  const fade = ctx.createLinearGradient(0, base - .21*h, 0, base)
  fade.addColorStop(0, 'transparent')
  fade.addColorStop(1, 'black')

  function draw(t) {
    if (shimmer) shimmer(t)
    // A passing draught travels up the flame. Its middle responds before its tip.
    const { sin } = Math
    const gust = (.5 + .5 * sin(2.31*t + sin(3.42*t))) ** 3
    const wind = s => (.055 + .13*gust) * sin(5.1*s + sin(3.1*s)) + .03*sin(14.7*s) + .012*sin(31*s)
    const tip = wind(t - .07)
    const belly = wind(t) * .38
    const pulse = .48*sin(10.3*t + sin(6.7*t)) + .31*sin(19.1*t) + .21*sin(38.7*t)
    const height = 1 + .095*pulse + .04*sin(4.2*t) - .55*Math.abs(tip)
    const width = radius / h * (1 - .04*pulse)
    // Transparent pixels in the photo must never retain the previous glow.
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bg, 0, 0)
    ctx.save()
    ctx.translate(h, base)
    ctx.scale(h, -h)
    const glow = ctx.createRadialGradient(belly, .44, .02, belly, .44, .8)
    glow.addColorStop(0, '#ffb444')
    glow.addColorStop(.52, '#ff8b1938')
    glow.addColorStop(1, '#ff912000')
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = .68 + .24*pulse - .14*gust
    ctx.fillStyle = glow
    ctx.fillRect(-1, -.4, 2, 1.7)
    ctx.globalCompositeOperation = 'source-over'
    ctx.scale(1, height)
    const light = ctx.createRadialGradient(0, -.03, 0, 0, -.03, 1.12)
    light.addColorStop(0, '#ff911600')
    light.addColorStop(.12, '#ffb44388')
    light.addColorStop(.31, '#fff3bb')
    light.addColorStop(.45, '#fffef3')
    light.addColorStop(.64, '#fffae0')
    light.addColorStop(.84, '#ffe597')
    light.addColorStop(1, '#ff8c16')
    // Nested contours soften the edges while keeping a bright core.
    for (let i = -6; i < 16; i++) {
      const edge = i < 0 ? .032 - .014*i : .032 - .005*i
      const w = width + edge
      ctx.fillStyle = i < 0 ? '#ff8b16' : light
      ctx.globalAlpha = i < 0 ? .055 : .24
      ctx.beginPath()
      ctx.moveTo(-w, 0)
      ctx.bezierCurveTo(belly - .68*w, .48, tip - .28*w, 1 + edge, tip, 1 + edge)
      ctx.bezierCurveTo(tip + .28*w, 1 + edge, belly + .68*w, .48, w, 0)
      ctx.fill()
    }
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.restore()
  }

  let visible = false
  function update() {
    if (visible && host.matches('.photo, .active')) visibleFlames.add(draw)
    else visibleFlames.delete(draw)
    updateAnimation()
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    update()
  }).observe(canvas)
  if (host.matches('.slide')) new MutationObserver(update).observe(host, { attributeFilter: ['class'] })
}

if (CSS.supports('width', '1cqw')) {
  for (const [file, ...wick] of [['hero', 761, 515, 84, 23], ['macro', 374, 308, 250, 81], ['dusk', 800, 567, 44, 15]]) {
    for (const img of document.querySelectorAll(`img[src^="assets/${file}.webp"]`)) {
      addFlame(img, ...wick)
    }
  }
}
