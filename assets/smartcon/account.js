import {openChat, closeChat} from './chat.js'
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
  credentials:t('ელფოსტა ან პაროლი არასწორია. შეგიძლიათ კოდითაც შეხვიდეთ.', 'Incorrect email or password. You can also sign in by email code.'),
  reverify:t('ხელახლა დაადასტურეთ ელფოსტა პაროლის აღდგენით.', 'Use password recovery to verify your email again.'),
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
  closeChat()
  clearInterval(timer)
  message()
  panel.innerHTML = html
}
async function request(action, payload, done) {
  if (busy) return
  busy = true
  message(t('დაელოდეთ…', 'Please wait…'))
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
        login()
      }
      message(errors[data.error] || errors.unavailable, true)
      return
    }
    message()
    if (['verify','passwordLogin','resetPassword','logout'].includes(action)) accountEvents?.postMessage(action)
    done(data)
  } catch {
    message(errors.unavailable, true)
  } finally {
    busy = false
    buttons.forEach(b => b.disabled = false)
  }
}
function signedIn(user) {
  if (location.hash === '#signin') location.replace('#chat')
  else profile(user)
}
const emailField = `<label>${t('ელფოსტა','Email')}<input id="email" name="email" type="email" placeholder="name@example.com" required maxlength="254" autocomplete="username"></label>`
const codeField = `<label>${t('ექვსნიშნა კოდი','Six-digit code')}
  <input id="otp" type="text" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" maxlength="6" required></label>`
function login(email = '', password = false) {
  render(`<h2>${t('შესვლა ან რეგისტრაცია','Sign in or register')}</h2>
    <div class="login-method">
      <button aria-pressed="${!password}" id="by-code">${t('ელფოსტის კოდით','Email code')}</button>
      <button aria-pressed="${password}" id="by-password">${t('პაროლით','Password')}</button>
    </div>
    <p>${password ? t('შეიყვანეთ კაბინეტში დაყენებული პაროლი.', 'Use the password you set in your account.') : t('მიუთითეთ ელფოსტა და გამოგიგზავნით ერთჯერად კოდს. პირველი დადასტურებისას თქვენი კაბინეტი შეიქმნება.', 'We’ll email you a one-time code. Your first successful sign-in creates your account.')}</p>
    <form>${emailField}
    ${password ? `<label>${t('პაროლი','Password')}<input id="password" name="password" type="password" autocomplete="current-password" maxlength="256" required></label>` : ''}
    <button class="btn">${password ? t('შესვლა','Sign in') : t('კოდის მიღება','Send code')}</button></form>
    <button class="text-button" id="forgot">${t('დაგავიწყდათ პაროლი?','Forgot password?')}</button>
    <a class="chat-entry" href="#chat">${t('AI კონსულტაცია სტუმრად','Chat with AI as a guest')} →</a>
    <p class="chat-note">${t('შესვლისას ამ ბრაუზერში ბოლო 24 საათის სტუმრის მიმოწერა თქვენს კაბინეტში შეინახება.', 'Signing in saves guest chats from the last 24 hours in this browser to your account.')}</p>`)
  $('email').value = email
  $('by-code').onclick = () => login($('email').value)
  $('by-password').onclick = () => login($('email').value,true)
  $('forgot').onclick = () => recovery($('email').value)
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    const address = $('email').value.trim()
    if (password) request('passwordLogin',{email:address,password:$('password').value},signedIn)
    else send(address)
  }
}
function recovery(email,user) {
  render(`<h2>${t('პაროლის აღდგენა','Reset password')}</h2>
    <p>${t('რეგისტრირებულ ელფოსტაზე მიიღებთ პაროლის აღდგენის კოდს.', 'Enter your registered email to receive a reset code.')}</p>
    <form>${emailField}<button class="btn">${t('კოდის მიღება','Send code')}</button></form>
    <button id="back" class="text-button">← ${t('უკან','Back')}</button>`)
  $('email').value = email
  $('email').readOnly = !!user
  $('back').onclick = () => user ? profile(user) : login($('email').value,true)
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    send($('email').value.trim(),true,user)
  }
}
function send(email,reset=false,user) {
  request(reset?'sendReset':'send', {email,lang:en?'en':'ka'}, () => {
    if (reset) editPassword(email,true,user)
    else {
      render(`<h2>${t('ელფოსტის დადასტურება','Verify your email')}</h2>
        <p>${t('კოდი გავგზავნეთ მისამართზე','We sent a code to')} <b id="address"></b></p>
        <p>${t('კოდი მოქმედებს 10 წუთი.','The code expires in 10 minutes.')}</p>
        <form>${codeField}<button class="btn">${t('დადასტურება','Verify')}</button></form>`)
      $('address').textContent = email
      panel.querySelector('form').onsubmit = event => {
        event.preventDefault()
        request('verify',{email, code:$('otp').value},signedIn)
      }
    }
    panel.insertAdjacentHTML('beforeend',`<div class="account-actions"><button id="change" class="text-button">${user?t('უკან','Back'):t('ელფოსტის შეცვლა','Change email')}</button>
      <button id="resend" class="text-button" disabled></button></div>`)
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
    $('change').onclick = () => user ? profile(user) : reset ? recovery(email) : login(email)
    $('resend').onclick = () => send(email,reset,user)
  })
}
function editPassword(email,reset,user) {
  render(`<h2>${reset?t('ახალი პაროლი','New password'):t('პაროლის დაყენება','Set password')}</h2>
    <p id="address"></p>
    ${reset?`<p>${t('კოდი მოქმედებს 10 წუთი. პაროლის შეცვლისას ყველა მოწყობილობიდან გამოხვალთ.', 'The code expires in 10 minutes. Resetting signs you out on all devices.')}</p>`:''}
    <form>
      <input type="hidden" id="username" autocomplete="username">
      ${reset?codeField:''}
      <label>${t('ახალი პაროლი (მინიმუმ 15 სიმბოლო)','New password (at least 15 characters)')}<input id="password" type="password" autocomplete="new-password" maxlength="256" required></label>
      <label>${t('გაიმეორეთ პაროლი','Confirm password')}<input id="confirm" type="password" autocomplete="new-password" maxlength="256" required></label>
      <button class="btn">${t('პაროლის შენახვა','Save password')}</button>
    </form>${reset?'':`<button class="text-button" id="back">← ${t('უკან','Back')}</button>`}`)
  $('address').textContent = $('username').value = email
  if (!reset) $('back').onclick = () => profile(user)
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    const password = $('password').value
    if (!password.trim() || [...password.normalize('NFC')].length < 15) return message(t('გამოიყენეთ მინიმუმ 15 სიმბოლო.','Use at least 15 characters.'),true)
    if (password !== $('confirm').value) return message(t('პაროლები არ ემთხვევა.','Passwords do not match.'),true)
    if (reset) request('resetPassword',{email,code:$('otp').value,password},()=>{
      login(email,true)
      message(t('პაროლი შეიცვალა. შედით ახალი პაროლით.','Password changed. Sign in with the new password.'))
    })
    else request('createPassword',{password},updated=>{
      profile(updated)
      message(t('პაროლი შენახულია.','Password saved.'))
    })
  }
}
function profile(user) {
  const favorites = services.filter(([id]) => user.services.includes(id))
  render(`<h2>${t('ჩემი პროფილი','My profile')}</h2>
    <p id="address"></p><span class="verified">✓ ${t('ელფოსტა დადასტურებულია','Email verified')}</span>
    <button class="text-button password-edit" id="edit-password">${user.hasPassword?t('პაროლის შეცვლა','Change password'):t('პაროლის დაყენება','Set password')}</button>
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
  $('edit-password').onclick = () => user.canCreatePassword ? editPassword(user.email,false,user) : recovery(user.email,user)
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
  request('current', {}, data => {
    data.email ? profile(data) : login()
    if (chat) openChat(panel.querySelector('.chat-entry'))
  })
}
panel.addEventListener('click', event => {
  const link = event.target.closest('.chat-entry')
  if (!link) return
  event.preventDefault()
  openChat(link)
})
window.addEventListener('hashchange', () => busy ? location.reload() : start())
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
window.addEventListener('pagehide', () => render(''))
start()
