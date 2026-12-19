// Shared navigation for the home, service and editorial pages.
(() => {
  const byId = id => document.getElementById(id)
  const nav = byId('nav')
  const toggle = byId('toggle')
  const menus = [byId('serviceMenu'), byId('mediaMenu')]
  const panel = button => byId(button.getAttribute('aria-controls'))
  function expand(active) {
    for (const button of menus) {
      button.setAttribute('aria-expanded', String(button === active))
      panel(button).hidden = button !== active
    }
  }
  function mobile(open) {
    nav.classList.toggle('open', open)
    toggle.setAttribute('aria-expanded', String(open))
    toggle.querySelector('use').setAttribute('href', open ? '#iX' : '#iMenu')
    if (!open) expand(null)
  }
  toggle.onclick = () => mobile(!nav.classList.contains('open'))
  for (const button of menus) {
    button.onclick = () => expand(panel(button).hidden ? button : null)
  }
  document.addEventListener('click', e => {
    if (![toggle, ...menus].some(button => button.contains(e.target))) mobile(false)
  })
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return
    const active = menus.find(button => !panel(button).hidden)
    if (active) {
      expand(null)
      active.focus()
    } else if (nav.classList.contains('open')) {
      mobile(false)
      toggle.focus()
    }
  })
  document.addEventListener('focusin', e => {
    if (!nav.contains(e.target) && !toggle.contains(e.target)) mobile(false)
  })
})()
