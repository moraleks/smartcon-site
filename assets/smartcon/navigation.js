// Shared navigation for the home, service and editorial pages.
(() => {
  const byId = id => document.getElementById(id)
  const nav = byId('nav')
  const english = document.documentElement.lang === 'en'
  const account = document.createElement('a')
  account.href = english ? '/en/account' : '/account'
  account.className = 'account-link'
  account.title = english ? 'My account · Sign in or register' : 'პირადი კაბინეტი · შესვლა ან რეგისტრაცია'
  account.setAttribute('aria-label', account.title)
  account.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/></svg>'
  document.querySelector('header .language').after(account)
  const mobileAccount = account.cloneNode(true)
  mobileAccount.className = 'mobile-account'
  mobileAccount.append(english ? 'My account' : 'პირადი კაბინეტი')
  nav.append(mobileAccount)
  const consultant = document.createElement('button')
  consultant.type = 'button'
  consultant.className = 'consultant-link'
  consultant.setAttribute('aria-haspopup','dialog')
  consultant.setAttribute('aria-expanded','false')
  consultant.onclick = async () => {
    const {openChat} = await import('./chat.js')
    openChat(consultant)
  }
  consultant.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4zM7 9h10M7 13h6"/></svg>'
  consultant.append(english ? 'Ask SmartAI' : 'ჰკითხეთ SmartAI-ს')
  // The account pages have their own way into the chat.
  if (!document.body.classList.contains('account-page')) document.body.append(consultant)
  // Some phone browsers draw their toolbar over the bottom of the page. Lift the chat button above it,
  // as the chat popup does. A larger gap is the keyboard, where the button should stay out of the way.
  const view = window.visualViewport
  function lift() {
    const covered = window.innerHeight - view.height - view.offsetTop
    document.documentElement.style.setProperty('--covered', (view.scale === 1 && covered > 0 && covered < 160 ? covered : 0) + 'px')
  }
  if (view) {
    lift()
    for (const type of ['resize','scroll']) view.addEventListener(type, lift)
  }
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
