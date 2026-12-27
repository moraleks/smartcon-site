// Blog slider arrows and the pause button of the client strip on service pages.
{
  const track = document.querySelector('.slides')
  if (track) {
    const buttons = [...document.querySelectorAll('[data-slide]')]
    const update = () => {
      const end = track.scrollWidth - track.clientWidth
      buttons[0].disabled = track.scrollLeft < 4
      buttons[1].disabled = track.scrollLeft > end - 4
    }
    for (const button of buttons) button.addEventListener('click', () => {
      const cards = track.children
      const step = cards[1].offsetLeft - cards[0].offsetLeft
      const visible = Math.max(1, Math.floor((track.clientWidth + 30) / step))
      const calm = matchMedia('(prefers-reduced-motion:reduce)').matches
      track.scrollBy({left: button.dataset.slide * step * visible, behavior: calm ? 'auto' : 'smooth'})
    })
    track.addEventListener('scroll', update, {passive: true})
    addEventListener('resize', update)
    update()
  }
  const pause = document.querySelector('.clients-pause')
  pause?.addEventListener('click', () => {
    const paused = pause.closest('.clients').classList.toggle('paused')
    pause.setAttribute('aria-pressed', paused)
  })
}
