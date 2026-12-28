import {openChat, closeChat, dockChat} from './chat.js'
import {pricesPage, forgetPrices} from './prices.js'
import {talksPage} from './talks.js'
import {knowledgePage, forgetKnowledge} from './knowledge.js'
import {api as staffApi, documentsPage, customerFilesPage, forgetDocuments} from './documents.js'
import {forgetResults, setMember, takeReopened} from './results.js'
import {teamPage} from './team.js'
import {workPage, workSections, forgetWork} from './work.js'
import {coldroomHtml, startColdroom} from './coldroom-detail.js'
import {solarHtml, startSolar} from './solar-detail.js'
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const services = [
  ['kondicireba','heating-air-conditioning','გათბობა და კონდიცირება','Heating and air conditioning'],
  ['ventilacia','ventilation','ვენტილაცია','Ventilation'],
  ['samacivro','commercial-refrigeration','სამაცივრე სისტემები','Refrigeration systems'],
  ['eleqtroba','electrical-bms','ელექტროობა','Electrical systems'],
  ['saxandzro-qselebi','fire-alarms-networks','სახანძრო სიგნალიზაცია და ქსელები','Fire alarms and networks'],
  ['videokamerebi','cctv-security','ვიდეომეთვალყურეობა და უსაფრთხოება','CCTV and security'],
  ['mzis-sadgurebi','solar-power','მზის ელექტროსადგურები','Solar power systems'],
  ['chkviani-shenobebi','smart-buildings','ჭკვიანი შენობები','Smart buildings']
]
// The employees' address staff.smartcon.ge shows /work, every other address /account.
const workSite = document.body.classList.contains('work-page')
const $ = id => document.getElementById(id)
const panel = $('panel')
const accountEvents = typeof BroadcastChannel === 'function' ? new BroadcastChannel('smartcon-account') : null
if (accountEvents) accountEvents.onmessage = () => location.reload()
const errors = {
  credentials:t('ელფოსტა ან პაროლი არასწორია.', 'Incorrect email or password.'),
  invalid: t('შეამოწმეთ შეყვანილი მონაცემები.', 'Check your details.'),
  phone: t('მიუთითეთ მობილურის ნომერი, მაგალითად 5XX XX XX XX.', 'Enter a mobile number, for example 5XX XX XX XX.'),
  confirm: t('დაადასტურეთ მოწყობილობა ელფოსტაზე მიღებული კოდით.', 'Confirm this device with the code sent to your email.'),
  code: t('კოდი არასწორია ან ვადა გაუვიდა.', 'The code is incorrect or has expired.'),
  limit: t('გთხოვთ, ცოტა ხანში სცადოთ ხელახლა.', 'Please wait before trying again.'),
  session: t('სესია დასრულდა. შედით ხელახლა.', 'Your session has ended. Sign in again.'),
  stale: t('მონაცემები სხვა ფანჯარაში შეიცვალა. განაახლეთ გვერდი და სცადეთ ხელახლა.', 'This was changed in another window. Reload the page and try again.'),
  full: t('ადგილი აღარ არის. წაშალეთ ძველი ჩანაწერები.', 'There is no space left. Delete old entries.'),
  unavailable: t('სერვისი დროებით მიუწვდომელია. სცადეთ მოგვიანებით.', 'Service temporarily unavailable. Try again later.')
}
let timer, busy = false, member = null

function message(text = '', error = false) {
  $('status').classList.toggle('error', error)
  $('status').textContent = text
}
function render(html) {
  if (!member) leaveCabinet()
  clearInterval(timer)
  message()
  panel.innerHTML = html
}
async function request(action, payload, done, failed) {
  if (busy) return failed?.()
  busy = true
  message(t('დაელოდეთ…', 'Please wait…'))
  const buttons = panel.querySelectorAll('button:enabled')
  buttons.forEach(b => b.disabled = true)
  let data
  try {
    const response = await fetch('/api/account', {
      method:'POST', headers:{'Content-Type':'application/json'}, cache:'no-store',
      body:JSON.stringify({ action, ...payload })
    })
    data = await response.json()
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
      failed?.()
      return
    }
    message()
    if (['register','passwordLogin','resetPassword','logout'].includes(action)) accountEvents?.postMessage(action)
  } catch {
    message(errors.unavailable, true)
    failed?.()
    return
  } finally {
    busy = false
    buttons.forEach(b => b.disabled = false)
  }
  // The next page may send its own request, so finish this one first.
  done(data)
}
function signedIn(user) {
  if (['#signin','#register'].includes(location.hash)) history.replaceState(null,'',workSite ? '#work' : '#chat')
  home(user)
}
const icon = path => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`
const icons = {
  chat:'M10 2c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8ZM19 14v7m-3.5-3.5h7M19 2v4m-2-2h4',
  overview:'M4 4h6v7H4zM14 4h6v4h-6zM14 12h6v8h-6zM4 15h6v5H4z',
  coldroom:'M5 3h14v18H5zM8 7h8M8 12h1m3 0h1m3 0h0M8 16h1m3 0h1m3 0h0',
  solar:'M4 5h16l2 11H2ZM12 5v11M3 10.5h18M12 16v4M8 20h8',
  documents:'M3 6h7l2 3h9v11H3zM12 12v5m-2.5-2.5L12 12l2.5 2.5',
  files:'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7',
  profile:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
  services:'M4 7h16v13H4zM9 7V4h6v3M4 12h16',
  prices:'M4 4h9l7 7-9 9-7-7ZM8 8h0',
  knowledge:'M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2ZM12 6v14',
  talks:'M3 4h13v10H9l-4 3v-3H3zM19 9h2v9h-2v3l-4-3h-4M7 9h5',
  work:'M4 7h16v13H4zM9 7V4h6v3M8 13l3 3 5-5',
  people:'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a5 5 0 0 1 3.5 4.5v1',
  docs:'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7',
  projects:'M3 21h18M5 21V8l7-5 7 5v13M9 21v-5h6v5M9 11h1m4 0h1',
  payroll:'M4 5h16v14H4zM4 9h16M8 13h3M8 16h5M16 12v5',
  buying:'M3 4h3l2 11h10l2-8H7M9 20h0M17 20h0',
  crew:'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 8v5M5 17v-4h14v4M5 22a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM19 22a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  titles:'M4 5h16v14H4zM8.5 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5.5 16.5a3 3 0 0 1 6 0M14 10h4M14 14h4',
  attendance:'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21ZM9 9.5l2.2 2.2L15 8',
  tasks:'M5 4h14v17H5zM9 4V2h6v2M8.5 13l2.5 2.5 4.5-5',
  calendar:'M4 5h16v16H4zM4 10h16M8 2v5M16 2v5',
  materials:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  pay:'M3 6h18v13H3zM3 10h18M7 15h4',
  team:'M4 4h16v12H11l-5 4v-4H4zM8 9h8M8 12h5',
  logout:'M10 4H4v16h6M9 12h12m-4-4 4 4-4 4'
}
// Add a section here and in home() when it is ready. The menu lists only what works.
const sections = [
  ['overview',t('მიმოხილვა','Overview')],
  ['coldroom',t('სამაცივრო საკნის კალკულატორი','Cold-room calculator')],
  ['solar',t('მზის სადგურის კალკულატორი','Solar calculator')],
  ['documents',t('ჩემი დოკუმენტები','My documents')],
  ['profile',t('ჩემი პროფილი','My profile')]
]
const adminSections = [['people',t('თანამშრომლები','Employees')],['prices',t('ფასები','Prices')],['knowledge',t('ცოდნის ბაზა','Knowledge base')],['talks',t('SmartAI საუბრები','SmartAI conversations')],['files',t('კლიენტების დოკუმენტები','Customer documents')]]
// The open work section. The profile page with the password is there too.
function workHash() {
  const all = workSections(member).map(([id]) => id), id = location.hash.slice(6)
  return all.includes(id) ? id : all[0]
}
function fillMenu() {
  const link = (id, label, name = id) => `<a href="#${id}">${icon(icons[name])}<span>${label}</span><b class="badge" hidden></b></a>`
  const links = workSite ? workSections(member).map(([id,label]) => link('work-'+id,label,id === 'chat' ? 'team' : id)).join('')
    : [...sections,...member.admin ? adminSections : []].map(([id,label]) => link(id,label)).join('')
  // The badges stay while the menu is the same.
  if ($('menu').dataset.links === links) return
  $('menu').dataset.links = links
  $('menu').querySelectorAll('a').forEach(old => old.remove())
  $('ask').insertAdjacentHTML(workSite ? 'beforebegin' : 'afterend',links)
}
function enterCabinet() {
  if (!$('menu')) {
    document.body.classList.add('cabinet')
    document.querySelector('main > section').insertAdjacentHTML('beforebegin',`<h1 id="greeting"></h1>
      ${workSite ? `<button id="menu-toggle" aria-controls="menu" aria-expanded="false"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span></span><b class="badge" hidden></b></button>` : ''}
      <nav id="menu" aria-label="${t('კაბინეტის მენიუ','Account menu')}">
      <button id="ask" aria-expanded="false">${icon(icons.chat)}SmartAI</button></nav>`)
    if (workSite) {
      $('menu-toggle').onclick = () => showMenu(!document.body.classList.contains('menu-open'))
      $('menu').addEventListener('click',() => showMenu(false))
    }
    document.querySelector('header :is(.account-link,.site-link)').insertAdjacentHTML('afterend',`<div id="account">
      <button class="account-link" id="account-toggle" aria-controls="account-menu" aria-expanded="false" aria-label="${t('ჩემი ანგარიში','My account')}">${icon(icons.profile)}</button>
      <div id="account-menu" hidden>${member.staff || member.admin ? workSite ? `<a href="https://smartcon.ge${en ? '/en' : ''}/account">${icon(icons.overview)}${t('მომხმარებლის კაბინეტი','Customer account')}</a>`
      : `<a href="https://staff.smartcon.ge${en ? '/en' : ''}/work">${icon(icons.work)}${t('თანამშრომლის კაბინეტი','Employee account')}</a>` : ''}<a href="#profile">${icon(icons.profile)}${t('ჩემი პროფილი','My profile')}</a>
      <button id="logout">${icon(icons.logout)}${t('გასვლა','Sign out')}</button></div></div>`)
    $('account-toggle').onclick = () => accountMenu($('account-menu').hidden)
    $('account-menu').onclick = () => accountMenu(false)
    document.querySelector('main > section').insertAdjacentHTML('afterend','<div id="dock"></div>')
    document.body.insertAdjacentHTML('beforeend',`<button id="fab" class="consultant-link" aria-expanded="false">${icon(icons.chat)}${t('ჰკითხეთ SmartAI-ს','Ask SmartAI')}</button>`)
    for (const id of ['ask','fab']) $(id).onclick = () => openChat($(id))
    closeChat() // a guest chat may still be open from before sign-in
    $('logout').onclick = () => request('logout', {}, () => login())
    dockChat($('dock'),$('ask'),open => document.body.classList.toggle('chat-open',open))
  }
  $('greeting').textContent = t('მოგესალმებით','Welcome') + (member.name ? ', '+member.name : '')
}
// On phones the work menu is folded into one button with the name of the open section.
function showMenu(open) {
  document.body.classList.toggle('menu-open',open)
  $('menu-toggle').setAttribute('aria-expanded',String(open))
}
function accountMenu(open) {
  if (!$('account')) return
  $('account-menu').hidden = !open
  $('account-toggle').setAttribute('aria-expanded', String(open))
}
function leaveCabinet() {
  forgetPrices()
  forgetKnowledge()
  forgetDocuments()
  forgetResults()
  forgetWork()
  closeChat()
  document.body.classList.remove('cabinet','chat-open','menu-open')
  for (const id of ['greeting','menu-toggle','menu','account','dock','fab']) $(id)?.remove()
}
function current(id) {
  if (workSite) $('menu-toggle').querySelector('span').textContent = $('menu').querySelector(`a[href="#${id}"] span`)?.textContent.trim() || t('მენიუ','Menu')
  for (const link of $('menu').querySelectorAll('a')) {
    if (link.hash === '#'+id) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
}
// A phone number is required after registration. An older backend returns no phone field.
function home(user) {
  if (workSite && !user.staff && !user.admin) return applicant(user)
  if (workSite) {
    member = user
    if (['#signin','#register'].includes(location.hash)) history.replaceState(null,'','#work')
    enterCabinet()
    fillMenu()
    if (location.hash === '#profile') {
      accountSettings(user)
      return current('profile')
    }
    const work = workHash()
    workPage(render, request, message, start, user, work)
    return current('work-'+work)
  }
  member = user.phone === '' ? null : user
  if (!member) return phoneNumber(user)
  setMember(member.id)
  enterCabinet()
  fillMenu()
  if (location.hash === '#coldroom') coldroomPage()
  else if (location.hash === '#solar') solarPage()
  else if (location.hash === '#profile') profile(user)
  else if (location.hash === '#prices' && user.admin) {
    pricesPage(render, request, message)
    current('prices')
  }
  else if (location.hash === '#knowledge' && user.admin) {
    knowledgePage(render, request, message)
    current('knowledge')
  }
  else if (location.hash === '#talks' && user.admin) {
    talksPage(render, request, message)
    current('talks')
  }
  else if (location.hash === '#documents') {
    documentsPage(render, message, start)
    current('documents')
  }
  else if (location.hash === '#files' && user.admin) {
    customerFilesPage(render, message, start)
    current('files')
  }
  else if (location.hash === '#people' && user.admin) {
    teamPage(render, message, start)
    current('people')
  }
  else overview(user)
  if (location.hash === '#chat') openChat($('ask'))
}
// Signed in on the employees' address without access: the registration form, or the answer to it.
function applicant(user) {
  member = null
  const waiting = user.application === 'pending'
  render(`<h2>${waiting ? t('რეგისტრაცია ელოდება დადასტურებას','Waiting for approval') : t('თანამშრომლის რეგისტრაცია','Employee registration')}</h2>
    <p>${waiting ? t('თქვენი მონაცემები ადმინისტრატორს გადაეცა. დადასტურების შემდეგ კაბინეტი გაიხსნება და წერილს ელფოსტაზე მიიღებთ.','Your details were sent to an administrator. When they approve, your account opens and you get an email.')
      : user.application === 'declined' ? t('ადმინისტრატორმა რეგისტრაცია არ დაადასტურა. შეამოწმეთ მონაცემები და გაგზავნეთ თავიდან.','An administrator did not approve the registration. Check your details and send them again.')
      : t('ანგარიში უკვე გაქვთ. შეავსეთ მონაცემები და გაუგზავნეთ ადმინისტრატორს დასადასტურებლად.','You already have an account. Fill in your details and send them to an administrator for approval.')}</p>
    ${waiting ? `<button class="btn" id="again">${t('სტატუსის შემოწმება','Check again')}</button>` : `<form>${staffFields}<button class="btn">${t('გაგზავნა დასადასტურებლად','Send for approval')}</button></form>`}
    <p class="chat-note">${t('შესული ხართ მისამართით','Signed in as')} <b id="address"></b></p>
    <button class="text-button" id="leave">${t('ანგარიშიდან გასვლა','Sign out')}</button>`)
  $('address').textContent = user.email
  $('leave').onclick = () => request('logout', {}, () => login())
  if (waiting) $('again').onclick = start
  else panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    apply(user,staffData())
  }
}
const staffFields = `<label>${t('სახელი და გვარი *','Full name *')}<input id="staff-name" maxlength="80" autocomplete="name" required></label>
  <label>${t('მობილური *','Mobile *')}<input id="staff-phone" type="tel" maxlength="24" placeholder="5XX XX XX XX" autocomplete="tel" required></label>
  <label>${t('ხელშეკრულების ნომერი *','Contract number *')}<input id="staff-contract" maxlength="40" autocomplete="off" required></label>
  <label>${t('საცხოვრებელი მისამართი *','Home address *')}<input id="staff-home" maxlength="200" autocomplete="street-address" required></label>
  <p class="chat-note">${t('ამ მონაცემებს მხოლოდ კომპანიის ადმინისტრატორი ნახავს. ისინი საჭიროა იმის დასადასტურებლად, რომ კომპანიაში მუშაობთ.','Only the company\'s administrators see these details. They are needed to confirm that you work here.')}</p>`
const staffData = () => Object.fromEntries(['name','phone','contract','home'].map(id => [id,$('staff-'+id).value]))
async function apply(user, data) {
  message(t('დაელოდეთ…', 'Please wait…'))
  // A second press must not send the used code again.
  busy = true
  let error
  try {
    await staffApi({action:'staffApply',account:user.id,data})
  } catch (failure) { error = failure.message }
  busy = false
  if (!error) return applicant({...user,application:'pending'})
  if (error === 'exists' || error === 'session') return start() // approved or signed out meanwhile
  applicant(user)
  for (const id in data) if ($('staff-'+id)) $('staff-'+id).value = data[id]
  message(errors[error] || errors.unavailable,true)
}
function accountSettings(user) {
  render(`<h2>${t('ანგარიშის პარამეტრები','Account settings')}</h2><div class="ready"><p id="address"></p>
    <span class="verified">✓ ${t('ელფოსტა დადასტურებულია','Email verified')}</span>
    <div class="ready-actions"><button class="btn soft" id="edit-password">${t('პაროლის შეცვლა','Change password')}</button></div></div>`)
  $('address').textContent = user.email
  $('edit-password').onclick = () => recovery(user.email,user)
}
function overview(user) {
  const chosen = services.filter(([id]) => user.services.includes(id))
  const card = (href,name,title,text) => `<a class="tile" href="${href}">${icon(icons[name])}<h3>${title}</h3><p>${text}</p></a>`
  render(`<h2>${t('მიმოხილვა','Overview')}</h2>
    <div class="ready"><span class="verified">✓ ${t('ელფოსტა დადასტურებულია','Email verified')}</span>
      <h3>${t('თქვენი პირადი კაბინეტი მზადაა','Your account is ready')}</h3>
      <p>${t('ჰკითხეთ SmartAI-ს რჩევა ან გამოთვალეთ სამაცივრო საკნის სიმძლავრე.','Ask SmartAI for advice or calculate cold-room capacity.')}</p>
      <div class="ready-actions"><button class="btn" id="start-chat">${t('ჰკითხეთ SmartAI-ს','Ask SmartAI')}</button>
      <a class="btn soft" href="#coldroom">${t('კალკულატორის გახსნა','Open the calculator')}</a></div></div>
    <div class="tiles">
      ${card('#coldroom','coldroom',t('სამაცივრო საკნის კალკულატორი','Cold-room calculator'),t('სიმძლავრე, სითბოს წყაროები და საჭირო მასალების სია.','Capacity, heat sources and a list of what you need.'))}
      ${card('#solar','solar',t('მზის სადგურის კალკულატორი','Solar calculator'),t('სიმძლავრე, გამომუშავება თვეების მიხედვით, დანაზოგი და უკუგება.','Size, monthly output, savings and payback.'))}
      ${card('#documents','documents',t('ჩემი დოკუმენტები','My documents'),t('ნახაზები, ფოტოები და დოკუმენტები თქვენი პროექტების მიხედვით.','Drawings, photos and documents, grouped by project.'))}
      ${card('#profile','profile',t('ჩემი პროფილი','My profile'),t('სახელი, ტელეფონი, პაროლი და თქვენთვის საინტერესო მომსახურებები.','Name, phone, password and the services you are interested in.'))}
    </div>
    <div class="ready chosen"><h3>${t('ჩემი მომსახურებები','My services')}</h3>
      ${chosen.length ? `<div class="shortcuts">${chosen.map(([id, slug, ka, english]) =>
        `<a href="${en ? '/en/services/'+slug : '/services/'+id}">${t(ka, english)} →</a>`).join('')}</div>`
      : `<p>${t('ჯერ არაფერი აგირჩევიათ.','Nothing selected yet.')} <a class="text-button" href="#profile">${t('არჩევა პროფილში','Choose in your profile')} →</a></p>`}</div>`)
  current('overview')
  $('start-chat').onclick = () => openChat($('ask'))
}
function coldroomPage() {
  let room = {}
  try { room = JSON.parse(sessionStorage.getItem('smartcon-coldroom')) || {} } catch {}
  render(coldroomHtml)
  current('coldroom')
  startColdroom(room, (entered, done) => request('estimate', {room:entered, account:member.id}, done), start, takeReopened('coldroom'))
}
function solarPage() {
  render(solarHtml)
  current('solar')
  startSolar((entered, done) => request('estimate', {calculator:'solar', room:entered, account:member.id}, done), start, takeReopened('solar'))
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
    request('phone', {phone:$('phone').value, account:user.id}, updated => {
      if (user.phone) history.replaceState(null,'','#profile')
      home(updated)
    })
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
let entered = null // the employee's details, sent when the emailed code is confirmed
function login(email = '', register = false) {
  member = null
  render(`<h2>${register ? t('რეგისტრაცია','Create account') : t('შესვლა','Sign in')}</h2>
    <div class="login-method">
      <button aria-pressed="${!register}" id="to-login">${t('შესვლა','Sign in')}</button>
      <button aria-pressed="${register}" id="to-register">${t('რეგისტრაცია','Register')}</button>
    </div>
    ${['#coldroom','#solar'].includes(location.hash) ? `<p>${t('დეტალური კალკულატორი ხელმისაწვდომია რეგისტრაციის შემდეგ.','Register to use the detailed calculator.')}</p>` : ''}
    ${register ? workSite ? `<p>${t('შეავსეთ ყველა ველი. ელფოსტას კოდით დაადასტურებთ, შემდეგ კი რეგისტრაციას ადმინისტრატორი დაადასტურებს.','Fill in every field. You confirm your email with a code, then an administrator approves the registration.')}</p>` : `<p>${t('მიუთითეთ ელფოსტა და პაროლი. ანგარიში ელფოსტაზე მიღებული კოდით გააქტიურდება.', 'Enter your email and a password. A code sent to your email activates the account.')}</p>` : ''}
    <form>${emailField}${register && workSite ? staffFields : ''}${passwordField(register ? newPassword : t('პაროლი','Password'), register)}
    <button class="btn">${register ? t('რეგისტრაცია','Register') : t('შესვლა','Sign in')}</button></form>
    ${register ? '' : `<button class="text-button" id="forgot">${t('დაგავიწყდათ პაროლი?','Forgot password?')}</button>`}
    ${workSite ? '' : `<a class="chat-entry" href="#chat">${t('ჰკითხეთ SmartAI-ს სტუმრად','Ask SmartAI as a guest')} →</a>
    <p class="chat-note">${t('შესვლისას ამ ბრაუზერში ბოლო 24 საათის სტუმრის მიმოწერა თქვენს კაბინეტში შეინახება.', 'Signing in saves guest chats from the last 24 hours in this browser to your account.')}</p>`}`)
  $('email').value = email
  if (register && entered) for (const id in entered) $('staff-'+id).value = entered[id]
  $('to-login').onclick = () => login($('email').value)
  $('to-register').onclick = () => login($('email').value,true)
  if (!register) $('forgot').onclick = () => recovery($('email').value)
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    const address = $('email').value.trim(), password = $('password').value
    if (!register) request('passwordLogin',{email:address,password},signedIn)
    else {
      if (weak(password)) return
      entered = workSite ? staffData() : null
      send(address,{password})
    }
  }
}
function recovery(email,user) {
  render(`<h2>${t('პაროლის აღდგენა','Reset password')}</h2>
    <p>${t('რეგისტრირებულ ელფოსტაზე მიიღებთ პაროლის აღდგენის კოდს.', 'Enter your registered email to receive a reset code.')}</p>
    <form>${emailField}<button class="btn">${t('კოდის მიღება','Send code')}</button></form>
    <button id="back" class="text-button">← ${t('უკან','Back')}</button>`)
  $('email').value = email
  $('email').readOnly = !!user
  $('back').onclick = () => user ? home(user) : login($('email').value)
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
    $('change').onclick = () => user ? home(user) : password ? login(email,true) : recovery(email)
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
    request('register',{email,password,code:$('otp').value}, user => {
      if (!workSite || user.staff || user.admin || user.application) return signedIn(user)
      member = null
      apply(user,entered)
    })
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
  render(`<h2>${t('ჩემი პროფილი','My profile')}</h2>
    <p id="address"></p><span class="verified">✓ ${t('ელფოსტა დადასტურებულია','Email verified')}</span>
    <button class="text-button password-edit" id="edit-password">${user.hasPassword?t('პაროლის შეცვლა','Change password'):t('პაროლის დაყენება','Set password')}</button>
    ${user.phone ? `<p id="mobile"></p><button class="text-button" id="edit-phone">${t('ნომრის შეცვლა','Change number')}</button>` : ''}
    <form><label>${t('სახელი (სურვილისამებრ)','Name (optional)')}<input id="name" maxlength="80" autocomplete="name"></label>
    <fieldset><legend>${t('ჩემი მომსახურებები','My services')}</legend>
    ${services.map(([id,,ka,english]) => `<label class="choice"><input name="services" value="${id}" type="checkbox" ${user.services.includes(id)?'checked':''}>${t(ka,english)}</label>`).join('')}</fieldset>
    <button class="btn">${t('შენახვა','Save changes')}</button></form>`)
  current('profile')
  $('address').textContent = user.email
  $('name').value = user.name
  if (user.phone) {
    $('mobile').textContent = user.phone
    $('edit-phone').onclick = () => phoneNumber(user)
  }
  $('edit-password').onclick = () => recovery(user.email,user)
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault()
    const selected = new FormData(event.target).getAll('services')
    request('save', {name:$('name').value, services:selected, account:user.id}, updated => {
      member = updated
      enterCabinet()
      profile(updated)
      message(t('ცვლილებები შენახულია.', 'Changes saved.'))
    })
  }
}
function start() {
  const chat = location.hash === '#chat'
  member = null
  document.querySelector('.language').hash = location.hash
  render('')
  request('current', {}, data => {
    data.email ? home(data) : login('',['#coldroom','#solar','#register'].includes(location.hash))
    if (chat && !data.email) openChat(panel.querySelector('.chat-entry[href="#chat"]') || panel)
  })
}
panel.addEventListener('click', event => {
  const link = event.target.closest('.chat-entry[href="#chat"]')
  if (!link) return
  event.preventDefault()
  openChat(link)
})
for (const type of ['click','focusin']) document.addEventListener(type, event => {
  if (!$('account')?.contains(event.target)) accountMenu(false)
})
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !$('account') || $('account-menu').hidden) return
  accountMenu(false)
  $('account-toggle').focus()
})
window.addEventListener('hashchange', () => {
  if (busy) return location.reload()
  if (!member) return start()
  document.querySelector('.language').hash = location.hash
  home(member)
  if (location.hash !== '#chat') scrollTo(0,0)
})
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
window.addEventListener('pagehide', () => { member = null; render('') })
start()
