import {openChat, closeChat} from './chat.js'
import {coldroomHtml, startColdroom} from './coldroom-detail.js'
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
  credentials:t('ელფოსტა ან პაროლი არასწორია.', 'Incorrect email or password.'),
  invalid: t('შეამოწმეთ შეყვანილი მონაცემები.', 'Check your details.'),
  phone: t('მიუთითეთ მობილურის ნომერი, მაგალითად 5XX XX XX XX.', 'Enter a mobile number, for example 5XX XX XX XX.'),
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
  document.body.classList.remove('calc')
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
    if (['register','passwordLogin','resetPassword','logout'].includes(action)) accountEvents?.postMessage(action)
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
  else home(user)
}
// A phone number is required after registration. An older backend returns no phone field.
function home(user) {
  if (user.phone === '') phoneNumber(user)
  else if (location.hash === '#coldroom') coldroomPage()
  else profile(user)
}
function coldroomPage() {
  let room = {}
  try { room = JSON.parse(sessionStorage.getItem('smartcon-coldroom')) || {} } catch {}
  render(`<a class="text-button" href="#profile">← ${t('ჩემი კაბინეტი','My account')}</a>${coldroomHtml}`)
  document.body.classList.add('calc')
  startColdroom(room)
}
function phoneNumber(user) {
  render(`<h2>${t('ტელეფონის ნომერი','Phone number')}</h2>
    <p>${t('მიუთითეთ თქვენი მობილურის ნომერი. ის საჭიროა დეტალური კალკულატორისთვის და ინჟინერთან დასაკავშირებლად.','Enter your mobile number. It is needed for the detailed calculator and so that an engineer can contact you.')}</p>
    <form><label>${t('მობილური *','Mobile *')}<input id="phone" type="tel" maxlength="24" placeholder="5XX XX XX XX" autocomplete="tel" required></label>
    <button class="btn">${t('შენახვა','Save')}</button></form>
    <button id="leave" class="text-button">${user.phone ? '← '+t('უკან','Back') : t('ანგარიშიდან გასვლა','Sign out')}</button>`)
  $('phone').value = user.phone
  $('leave').onclick = () => user.phone ? profile(user) : request('logout', {}, () => login())
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    request('phone', {phone:$('phone').value, account:user.id}, home)
  }
}
const emailField = `<label>${t('ელფოსტა','Email')}<input id="email" name="email" type="email" placeholder="name@example.com" required maxlength="254" autocomplete="username"></label>`
const codeField = `<label>${t('ექვსნიშნა კოდი','Six-digit code')}
  <input id="otp" type="text" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" maxlength="6" required></label>`
const passwordField = (label, fresh) => `<label>${label}<input id="password" name="password" type="password" autocomplete="${fresh?'new':'current'}-password" maxlength="256" required></label>`
const newPassword = t('პაროლი (მინიმუმ 6 სიმბოლო)','Password (at least 6 characters)')
function weak(password) {
  if (password.trim() && [...password.normalize('NFC')].length >= 6) return false
  message(t('გამოიყენეთ მინიმუმ 6 სიმბოლო.','Use at least 6 characters.'),true)
  return true
}
function login(email = '', register = false) {
  render(`<h2>${register ? t('რეგისტრაცია','Create account') : t('შესვლა','Sign in')}</h2>
    <div class="login-method">
      <button aria-pressed="${!register}" id="to-login">${t('შესვლა','Sign in')}</button>
      <button aria-pressed="${register}" id="to-register">${t('რეგისტრაცია','Register')}</button>
    </div>
    ${location.hash === '#coldroom' ? `<p>${t('დეტალური კალკულატორი ხელმისაწვდომია რეგისტრაციის შემდეგ.','Register to use the detailed calculator.')}</p>` : ''}
    ${register ? `<p>${t('მიუთითეთ ელფოსტა და პაროლი. ანგარიში ელფოსტაზე მიღებული კოდით გააქტიურდება.', 'Enter your email and a password. A code sent to your email activates the account.')}</p>` : ''}
    <form>${emailField}${passwordField(register ? newPassword : t('პაროლი','Password'), register)}
    <button class="btn">${register ? t('რეგისტრაცია','Register') : t('შესვლა','Sign in')}</button></form>
    ${register ? '' : `<button class="text-button" id="forgot">${t('დაგავიწყდათ პაროლი?','Forgot password?')}</button>`}
    <a class="chat-entry" href="#chat">${t('AI კონსულტაცია სტუმრად','Chat with AI as a guest')} →</a>
    <p class="chat-note">${t('შესვლისას ამ ბრაუზერში ბოლო 24 საათის სტუმრის მიმოწერა თქვენს კაბინეტში შეინახება.', 'Signing in saves guest chats from the last 24 hours in this browser to your account.')}</p>`)
  $('email').value = email
  $('to-login').onclick = () => login($('email').value)
  $('to-register').onclick = () => login($('email').value,true)
  if (!register) $('forgot').onclick = () => recovery($('email').value)
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    const address = $('email').value.trim(), password = $('password').value
    if (!register) request('passwordLogin',{email:address,password},signedIn)
    else if (!weak(password)) send(address,{password})
  }
}
function recovery(email,user) {
  render(`<h2>${t('პაროლის აღდგენა','Reset password')}</h2>
    <p>${t('რეგისტრირებულ ელფოსტაზე მიიღებთ პაროლის აღდგენის კოდს.', 'Enter your registered email to receive a reset code.')}</p>
    <form>${emailField}<button class="btn">${t('კოდის მიღება','Send code')}</button></form>
    <button id="back" class="text-button">← ${t('უკან','Back')}</button>`)
  $('email').value = email
  $('email').readOnly = !!user
  $('back').onclick = () => user ? profile(user) : login($('email').value)
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    send($('email').value.trim(),{user})
  }
}
// With a password the code activates a new account, otherwise it resets the password.
function send(email,{password,user} = {}) {
  request(password?'sendRegister':'sendReset', {email,lang:en?'en':'ka'}, () => {
    if (password) activate(email,password)
    else resetPassword(email)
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
    $('change').onclick = () => user ? profile(user) : password ? login(email,true) : recovery(email)
    $('resend').onclick = () => send(email,{password,user})
  })
}
function activate(email,password) {
  render(`<h2>${t('ელფოსტის დადასტურება','Verify your email')}</h2>
    <p>${t('კოდი გავგზავნეთ მისამართზე','We sent a code to')} <b id="address"></b></p>
    <p>${t('კოდი მოქმედებს 10 წუთი.','The code expires in 10 minutes.')}</p>
    <form>${codeField}<button class="btn">${t('ანგარიშის გააქტიურება','Activate account')}</button></form>`)
  $('address').textContent = email
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    request('register',{email,password,code:$('otp').value},signedIn)
  }
}
function resetPassword(email) {
  render(`<h2>${t('ახალი პაროლი','New password')}</h2>
    <p id="address"></p>
    <p>${t('კოდი მოქმედებს 10 წუთი. პაროლის შეცვლისას ყველა მოწყობილობიდან გამოხვალთ.', 'The code expires in 10 minutes. Resetting signs you out on all devices.')}</p>
    <form>
      <input type="hidden" id="username" autocomplete="username">
      ${codeField}${passwordField(newPassword,true)}
      <button class="btn">${t('პაროლის შენახვა','Save password')}</button>
    </form>`)
  $('address').textContent = $('username').value = email
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    const password = $('password').value
    if (!weak(password)) request('resetPassword',{email,code:$('otp').value,password},()=>{
      login(email)
      message(t('პაროლი შეიცვალა. შედით ახალი პაროლით.','Password changed. Sign in with the new password.'))
    })
  }
}
function profile(user) {
  const favorites = services.filter(([id]) => user.services.includes(id))
  render(`<h2>${t('ჩემი პროფილი','My profile')}</h2>
    <p id="address"></p><span class="verified">✓ ${t('ელფოსტა დადასტურებულია','Email verified')}</span>
    <button class="text-button password-edit" id="edit-password">${user.hasPassword?t('პაროლის შეცვლა','Change password'):t('პაროლის დაყენება','Set password')}</button>
    ${user.phone ? `<p id="mobile"></p><button class="text-button" id="edit-phone">${t('ნომრის შეცვლა','Change number')}</button>` : ''}
    <a class="chat-entry coldroom-entry" href="#coldroom">${t('სამაცივრო საკნის კალკულატორი','Cold-room calculator')} →</a>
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
  if (user.phone) {
    $('mobile').textContent = user.phone
    $('edit-phone').onclick = () => phoneNumber(user)
  }
  $('edit-password').onclick = () => recovery(user.email,user)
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
    data.email ? home(data) : login('',location.hash === '#coldroom')
    if (chat) openChat(panel.querySelector('.chat-entry[href="#chat"]') || panel)
  })
}
panel.addEventListener('click', event => {
  const link = event.target.closest('.chat-entry[href="#chat"]')
  if (!link) return
  event.preventDefault()
  openChat(link)
})
window.addEventListener('hashchange', () => busy ? location.reload() : start())
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
window.addEventListener('pagehide', () => render(''))
start()
