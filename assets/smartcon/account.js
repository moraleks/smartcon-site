import {showChat} from './chat.js'
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const services = [
  ['kondicireba','heating-air-conditioning','გათბობა და კონდიცირება','Heating and air conditioning'],
  ['ventilacia','ventilation','ვენტილაცია','Ventilation'],
  ['samacivro','commercial-refrigeration','სამაცივრე სისტემები','Refrigeration systems'],
  ['eleqtroba','electrical-bms','ელექტროობა და BMS','Electrical systems and BMS'],
  ['saxandzro','fire-alarms','სახანძრო სიგნალიზაცია','Fire alarms'],
  ['qselebi','structured-cabling','კაბელირება და ქსელები','Cabling and networks'],
  ['videokamerebi','cctv-security','ვიდეომეთვალყურეობა და უსაფრთხოება','CCTV and security'],
  ['mzis-sadgurebi','solar-power','მზის ელექტროსადგურები','Solar power systems']
]
const $ = id => document.getElementById(id)
const panel = $('panel')
const accountEvents = typeof BroadcastChannel === 'function' ? new BroadcastChannel('smartcon-account') : null
if (accountEvents) accountEvents.onmessage = () => location.reload()
const errors = {
  full:t('საუბარი დასრულებულია. დაიწყეთ ახალი ჩატი.', 'This conversation is full. Start a new chat.'),
  budget:t('ამ თვის AI ლიმიტი ამოიწურა. მოგვწერეთ info@smartcon.ge-ზე.', 'Monthly AI limit reached. Contact info@smartcon.ge.'),
  busy:t('პასუხი მზადდება. ცოტა ხანში განაახლეთ გვერდი.', 'A reply is in progress. Refresh in a moment.'),
  missing:t('საუბარი ვერ მოიძებნა. განაახლეთ გვერდი.', 'Conversation unavailable. Refresh the page.'),
  invalid: t('შეამოწმეთ შეყვანილი მონაცემები.', 'Check your details.'),
  code: t('კოდი არასწორია ან ვადა გაუვიდა.', 'The code is incorrect or has expired.'),
  limit: t('გთხოვთ, ცოტა ხანში სცადოთ ხელახლა.', 'Please wait before trying again.'),
  session: t('სესია დასრულდა. შედით ხელახლა.', 'Your session has ended. Sign in again.'),
  unavailable: t('სერვისი დროებით მიუწვდომელია. სცადეთ მოგვიანებით.', 'Service temporarily unavailable. Try again later.')
}
let timer, busy = false

function message(text = '', error = false) {
  $('status').classList.toggle('error', error)
  $('status').textContent = text
}
function render(html) {
  document.querySelector('main').classList.remove('consulting')
  clearInterval(timer)
  message()
  panel.innerHTML = html
}
async function request(action, payload, done) {
  if (busy) return
  busy = true
  message(action === 'ask' ? t('კონსულტანტი პასუხობს…','Preparing your reply…') : t('დაელოდეთ…', 'Please wait…'))
  const buttons = panel.querySelectorAll('button:enabled')
  buttons.forEach(b => b.disabled = true)
  try {
    const response = await fetch('/api/account', {
      method:'POST', headers:{'Content-Type':'application/json'}, cache:'no-store',
      body:JSON.stringify({ action, ...payload })
    })
    const data = await response.json()
    if (!response.ok) {
      if (data.error === 'session' && action === 'logout') {
        accountEvents?.postMessage('logout')
        login()
        return
      }
      if (data.error === 'session') {
        if (action === 'ask' || action === 'chat') return location.reload()
        login()
      }
      message(errors[data.error] || errors.unavailable, true)
      return
    }
    message()
    if (action === 'verify' || action === 'logout') accountEvents?.postMessage(action)
    done(data)
  } catch {
    message(errors.unavailable, true)
  } finally {
    busy = false
    buttons.forEach(b => b.disabled = false)
  }
}
function login(email = '') {
  render(`<h2>${t('შესვლა ან რეგისტრაცია','Sign in or register')}</h2>
    <p>${t('მიუთითეთ ელფოსტა და გამოგიგზავნით ერთჯერად კოდს. პირველი დადასტურებისას თქვენი კაბინეტი შეიქმნება.', 'We’ll email you a one-time code. Your first successful sign-in creates your account.')}</p>
    <form><label>${t('ელფოსტა','Email')}<input id="email" type="email" placeholder="name@example.com" required maxlength="254" autocomplete="email"></label>
    <button class="btn">${t('კოდის მიღება','Send code')}</button></form>
    <a class="chat-entry" href="#chat">${t('AI კონსულტაცია სტუმრად','Chat with AI as a guest')} →</a>
    <p class="chat-note">${t('შესვლისას ამ ბრაუზერში ბოლო 24 საათის სტუმრის მიმოწერა თქვენს კაბინეტში შეინახება.', 'Signing in saves guest chats from the last 24 hours in this browser to your account.')}</p>`)
  $('email').value = email
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    send($('email').value.trim())
  }
}
function send(email) {
  request('send', {email, lang:en?'en':'ka'}, () => verify(email))
}
function verify(email) {
  render(`<h2>${t('ელფოსტის დადასტურება','Verify your email')}</h2>
    <p>${t('კოდი გავგზავნეთ მისამართზე','We sent a code to')} <b id="address"></b></p>
    <p>${t('კოდი მოქმედებს 10 წუთი.','The code expires in 10 minutes.')}</p>
    <form><label>${t('ექვსნიშნა კოდი','Six-digit code')}
      <input id="otp" type="text" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" maxlength="6" required></label>
    <button class="btn">${t('დადასტურება','Verify')}</button></form>
    <div class="account-actions"><button id="change" class="text-button">${t('ელფოსტის შეცვლა','Change email')}</button>
      <button id="resend" class="text-button" disabled></button></div>`)
  $('address').textContent = email
  $('otp').focus()
  const until = Date.now() + 60000
  function countdown() {
    const seconds = Math.ceil((until - Date.now()) / 1000)
    $('resend').textContent = t('ხელახლა გაგზავნა','Resend code') + (seconds > 0 ? ` (${seconds})` : '')
    if (seconds <= 0) {
      clearInterval(timer)
      $('resend').disabled = false
    }
  }
  countdown()
  timer = setInterval(countdown, 1000)
  $('change').onclick = () => login(email)
  $('resend').onclick = () => send(email)
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    request('verify', {email, code:$('otp').value}, user => {
      if (location.hash === '#signin') location.replace('#chat')
      else profile(user)
    })
  }
}
function profile(user) {
  const favorites = services.filter(([id]) => user.services.includes(id))
  render(`<h2>${t('ჩემი პროფილი','My profile')}</h2>
    <p id="address"></p><span class="verified">✓ ${t('ელფოსტა დადასტურებულია','Email verified')}</span>
    <a class="chat-entry" href="#chat">${t('ჩემი საუბრები და AI კონსულტაცია','My chats and AI consultant')} →</a>
    <div class="shortcuts">${favorites.map(([id, slug, ka, english]) =>
      `<a href="${en ? '/en/services/'+slug : '/services/'+id}">${t(ka, english)} →</a>`).join('')}</div>
    <form><label>${t('სახელი (სურვილისამებრ)','Name (optional)')}<input id="name" maxlength="80" autocomplete="name"></label>
    <fieldset><legend>${t('ჩემი მომსახურებები','My services')}</legend>
    ${services.map(([id,,ka,english]) => `<label class="choice"><input name="services" value="${id}" type="checkbox" ${user.services.includes(id)?'checked':''}>${t(ka,english)}</label>`).join('')}</fieldset>
    <button class="btn">${t('შენახვა','Save changes')}</button></form>
    <button id="logout" class="text-button">${t('ანგარიშიდან გასვლა','Sign out')}</button>`)
  $('address').textContent = user.email
  $('name').value = user.name
  $('logout').onclick = () => request('logout', {}, () => login())
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    const selected = new FormData(event.target).getAll('services')
    request('save', {name:$('name').value, services:selected, account:user.id}, updated => {
      profile(updated)
      message(t('ცვლილებები შენახულია.', 'Changes saved.'))
    })
  }
}
function start() {
  const chat = location.hash === '#chat'
  document.querySelector('.language').hash = location.hash
  render(`<button class="text-button" id="retry">${t('ხელახლა ცდა','Retry')}</button>`)
  $('retry').onclick = start
  if (chat) {
    const display = data => showChat({data,render,t,en,panel,request,display})
    request('chat',{},display)
  } else request('current', {}, data => data.email ? profile(data) : login())
}
window.addEventListener('hashchange', () => busy ? location.reload() : start())
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
window.addEventListener('pagehide', () => render(''))
start()
