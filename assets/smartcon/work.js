// The company workspace: employees see their own work, administrators run everything from the same sections.
// The server checks the role and the confirmed device on every request.
import {api, escape} from './documents.js'
import {t, date, problems, paperRow, paperForm, paperBox, sendPaper, sendFile, wrongFile, fileField, peoplePage, connect, sure, forgetStaff} from './staff.js'
import {attendancePage, forgetAttendance, keepDays, dueMarks} from './attendance.js'
const en = document.documentElement.lang === 'en'

const titles = {
  people:t('თანამშრომლები','Employees'), attendance:t('დასწრება','Attendance'), docs:t('კომპანიის დოკუმენტები','Company documents'), projects:t('პროექტები','Projects'),
  tasks:t('დავალებები','Tasks'), calendar:t('კალენდარი','Calendar'), materials:t('მასალები','Materials'),
  pay:t('ფინანსები','Finances'), payroll:t('ხელფასები და თანხები','Payroll'), buying:t('საყიდელი მასალები','Materials to buy'), crew:t('ჩემი თანამშრომლები','My staff'), titles:t('თანამდებობები','Positions'), profile:t('პირადი პროფილი','My profile'), chat:t('შიდა ჩატი','Team chat')
}
// The menu depends on the role: the accountant also enters everybody's pay, the supplier buys for all projects,
// a manager gives tasks to the people under them, and somebody trusted with it sets positions.
export function workSections({admin, role}) {
  if (admin && !viewed) return ['people','attendance','docs','projects','tasks','calendar','materials','pay','chat'].map(id => [id,id === 'materials' ? titles.buying : titles[id]])
  const extra = ((viewed ? viewed.role : role) || '').split(' ').map(word => ({accountant:'payroll',supplier:'buying',manager:'crew',titles:'titles'})[word]).filter(Boolean)
  return [...extra,'attendance','docs','projects','tasks','calendar','materials','pay','profile',...viewed ? [] : ['chat']].map(id => [id,id === 'projects' ? t('ჩემი პროექტები','My projects') : titles[id]])
}

// An administrator may look at an employee's pages. Then everything is read-only and the chat is left out.
let viewed = null
let data = null, loaded = 0, dirty = false, messages = [], since = 0, channel = 'all', month = '', generation = 0
export function forgetWork() {
  generation++
  viewed = null
  data = null
  loaded = 0
  dirty = false
  messages = []
  since = 0
  channel = 'all'
  month = ''
  forgetStaff()
  forgetAttendance()
}

const states = {
  new:t('ახალი','New'), accepted:t('მიღებულია','Accepted'), declined:t('უარყოფილია','Declined'), reported:t('შესამოწმებელია','Waiting for review'),
  returned:t('შესასწორებელია','To be corrected'), approved:t('დამტკიცებულია','Approved'), cancelled:t('გაუქმებულია','Cancelled'),
  requested:t('მოთხოვნილია','Requested'), ordered:t('შეკვეთილია','Ordered'), received:t('მიღებულია','Received'), expected:t('მოსალოდნელი','Expected'), paid:t('გაცემულია','Paid')
}
const payKinds = {salary:t('ხელფასი','Salary'), bonus:t('ბონუსი','Bonus'), fine:t('ჯარიმა','Fine'), travel:t('სამივლინებო','Travel'), other:t('სხვა','Other'), task:t('დავალება','Task')}
const worth = p => (p.kind === 'fine' ? -1 : 1) * Number(p.amount) // a fine is taken off
const week = en ? ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] : ['ორშ','სამ','ოთხ','ხუთ','პარ','შაბ','კვი']
// Coordinates as "lat,lng" from two numbers or a Google Maps link. null when neither is there.
const spot = text => {
  if (!text.trim()) return ''
  let plain = text.trim()
  try { plain = decodeURIComponent(plain) } catch {}
  const found = plain.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || plain.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || plain.match(/[?&](?:q|query|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || plain.match(/^\(?(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)\)?$/)
  return found && Math.abs(found[1]) <= 90 && Math.abs(found[2]) <= 180 ? `${Number(Number(found[1]).toFixed(6))},${Number(Number(found[2]).toFixed(6))}` : null
}
const today = () => new Date().toLocaleDateString('sv')
const lari = amount => Number(amount).toLocaleString('en-US',{minimumFractionDigits:Number(amount) % 1 ? 2 : 0,maximumFractionDigits:2}).replaceAll(',','\u00a0').replace('-','−')+' ₾'
// 1234.5 and not 1234.500
const round = number => Math.round(number * 1000) / 1000
const daysBefore = (day, days) => day ? new Date(Date.parse(day) - Number(days) * 86400000).toISOString().slice(0,10) : ''
const sum = list => list.reduce((total,item) => total + Math.round(worth(item)*100),0)/100
const state = (item, label) => `<small class="state ${item.status}">${label || states[item.status]}</small>`
const lines = text => text ? `<p class="lines">${escape(text)}</p>` : ''
const facts = rows => `<dl class="staff-facts">${rows.filter(([,value]) => value).map(([name,value]) => `<dt>${name}</dt><dd>${escape(value)}</dd>`).join('')}</dl>`
const range = (from, to) => [from,to].filter(Boolean).map(date).join(' – ')
const field = (label, name, {type = 'text',value = '',max = 120,rows,options,hint = ''} = {}) => `<label>${label}${
  options ? `<select name="${name}">${options.map(([id,text]) => `<option value="${escape(id)}" ${id === value ? 'selected' : ''}>${escape(text)}</option>`).join('')}</select>`
  : rows ? `<textarea name="${name}" rows="${rows}" maxlength="${max}">${escape(value)}</textarea>`
  : `<input name="${name}" type="${type}" ${type === 'date' ? '' : `maxlength="${max}"`} value="${escape(value)}" placeholder="${hint}" autocomplete="off">`}</label>`
const values = form => Object.fromEntries([...form.elements].filter(e => e.name).map(e => [e.name,e.value]))
const button = (label, attribute, soft) => `<button type="button" class="${soft ? 'text-button' : 'btn'}" ${attribute}>${label}</button>`
const nothing = text => `<div class="ready"><p>${text}</p></div>`

export function workPage(render, request, show, signedOut, user, section) {
  // Good news leaves by itself, so that it does not cover the page.
  let shown
  const message = (text = '', error = false) => {
    clearTimeout(shown)
    show(text,error)
    if (text && !error) shown = setTimeout(() => { if (root.isConnected && document.getElementById('status').textContent === text) show() },6000)
  }
  const admin = user.admin && !viewed, mine = generation
  const ctx = {user,message,signedOut}
  ctx.change = connect(ctx)
  render(`<h2>${workSections(user).find(([id]) => id === section)[1]}</h2>${viewed ? `<div class="viewing"><p>${t('ათვალიერებთ თანამშრომლის გვერდს','You are looking at the pages of')}: <b>${escape(viewed.name)}</b><small>${t('მხოლოდ ნახვა. პირადი მიმოწერა აქ არ ჩანს.','View only. Private messages are not shown.')}</small></p><button class="btn" id="view-end">${t('დასრულება','Close')}</button></div>` : ''}<div id="staff"></div>`)
  const root = document.getElementById('staff')
  const open = (person, hash) => {
    viewed = person
    data = null
    forgetAttendance()
    loaded = 0
    location.hash = hash
  }
  ctx.view = person => open(person,'#work-docs')
  if (viewed) document.getElementById('view-end').onclick = () => open(null,'#work-people')
  const live = () => mine === generation && root.isConnected
  root.addEventListener('input',event => {
    if (event.target.type !== 'file') dirty = true
    event.target.removeAttribute('aria-invalid')
  })
  const person = id => id === 'office' ? t('ადმინისტრაცია','Management') : people().find(p => p.id === id)?.name || t('წაშლილი თანამშრომელი','Deleted employee')
  const people = () => admin ? data.employees : data.people
  const project = id => [...data.projects,...data.crew?.projects || []].find(p => p.id === id)?.name || ''
  const files = task => (admin ? data.employees.find(e => e.id === task.staff)?.documents || [] : [...data.employee.documents,...data.crew?.files || []]).filter(paper => paper.task === task.id)

  function draw() {
    ctx.data = data
    dirty = false
    root.innerHTML = ''
    root.onclick = root.onsubmit = null
    ;({people:() => peoplePage(root,ctx),attendance,docs,projects,tasks,calendar,materials:admin ? buying : materials,pay:admin ? payroll : pay,payroll,buying,crew:tasks,titles:positions,profile,chat})[section]()
    // What an employee would send is not for the administrator to send.
    if (viewed) for (const part of root.querySelectorAll('form, .editor, .ready-actions, .drop, .hint, button:not([data-day], [data-step], [data-photo])')) part.remove()
    badges()
  }
  function badges() {
    const set = (id, count) => {
      const badge = document.querySelector(`#menu a[href="#work-${id}"] .badge`)
      if (!badge) return
      badge.hidden = !count
      badge.textContent = count
    }
    const count = (list, ...wanted) => data[list].filter(item => wanted.includes(item.status)).length
    // A manager reviews the work they gave out, so it does not wait for the administrator.
    const given = data.crew?.tasks.filter(task => task.by === data.employee.id && ['declined','reported'].includes(task.status))
    if (given) set('crew',given.length)
    set('tasks',admin ? data.tasks.filter(task => task.status === 'reported' && ['','office'].includes(task.by)).length : count('tasks','new','returned'))
    if (!admin && data.employee) set('attendance',dueMarks(data.projects,data.employee))
    if (admin) set('people',data.employees.filter(e => e.application).length)
    set('materials',admin ? count('materials','requested') : count('materials','approved'))
    if (data.buying) set('buying',data.buying.materials.filter(m => m.status === 'requested').length)
    set('chat',messages.filter(unread).length)
    // The folded menu on phones shows the sum.
    const total = [...document.querySelectorAll('#menu .badge:not([hidden])')].reduce((all,badge) => all + Number(badge.textContent),0)
    const folded = document.querySelector('#menu-toggle .badge')
    folded.hidden = !total
    folded.textContent = total
  }
  // Puts the server's version of an entry into the list and draws the section again.
  const keep = (list, text) => ({item, items = [item]}) => {
    const rows = typeof list === 'string' ? data[list] : list
    for (const item of items) {
      const at = rows.findIndex(old => old.id === item.id)
      if (item.status === 'deleted') rows.splice(at,1)
      else if (at < 0) rows.push(item)
      else rows[at] = item
    }
    const open = new Set([...root.querySelectorAll('details[open][data-id]')].map(row => row.dataset.id))
    draw()
    for (const row of root.querySelectorAll('details[data-id]')) row.open = open.has(row.dataset.id)
    message(text)
  }
  const update = (item, more) => ({id:item.id,updated:item.updated,data:more})
  const missing = (form, ...names) => {
    const empty = names.map(name => form.elements[name]).filter(input => !input.value.trim())
    empty.forEach(input => input.setAttribute('aria-invalid','true'))
    if (empty.length) {
      empty[0].focus()
      message(t('შეავსეთ მონიშნული ველები.','Fill in the marked fields.'),true)
    }
    return empty.length > 0
  }

  function load() {
    api({action:admin ? 'staffAll' : 'staffMe',...viewed ? {staff:viewed.id} : {}}).then(async fresh => {
      if (mine !== generation) return
      const first = !data
      // What is open on the page keeps working with the lists it was drawn from.
      const inUse = !first && live() && section !== 'chat' && (dirty || root.querySelector('details[open]'))
      if (!inUse) {
        data = fresh
        keepDays(data.days)
        loaded = Date.now()
      }
      if (!live()) return
      if (first) message()
      if (first || !inUse && section !== 'chat') draw()
      if (section !== 'chat' && !viewed) await readMessages().then(() => live() && badges(),() => {})
    }, error => {
      if (!live()) return
      if (error.message === 'session') return signedOut()
      if (error.message !== 'confirm') return message(problems[error.message] || problems.unavailable,true)
      message()
      confirmDevice()
    })
  }
  function confirmDevice() {
    root.innerHTML = `<div class="ready"><h3>${t('დაადასტურეთ მოწყობილობა','Confirm this device')}</h3>
      <p>${t('აქ პირადი დოკუმენტები ინახება, ამიტომ ახალ მოწყობილობაზე ერთხელ კოდს გთხოვთ. კოდს გავგზავნით მისამართზე','Personal documents are kept here, so each new device needs a code once. We will send it to')} <b>${escape(user.email)}</b></p>
      <button class="btn" id="staff-code">${t('კოდის მიღება','Send code')}</button></div>`
    document.getElementById('staff-code').onclick = () => request('staffCode',{email:user.email,lang:en ? 'en' : 'ka'}, () => {
      if (!live()) return
      root.innerHTML = `<div class="ready"><h3>${t('შეიყვანეთ კოდი','Enter the code')}</h3>
        <p>${t('კოდი გავგზავნეთ მისამართზე','We sent a code to')} <b>${escape(user.email)}</b>. ${t('ის 10 წუთი მოქმედებს.','It expires in 10 minutes.')}</p>
        <form><label>${t('ექვსნიშნა კოდი','Six-digit code')}<input id="otp" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" maxlength="6" required></label>
        <button class="btn">${t('დადასტურება','Confirm')}</button></form>
        <button class="text-button" id="staff-again">${t('სხვა კოდის მიღება','Get another code')}</button></div>`
      document.getElementById('otp').focus()
      document.getElementById('staff-again').onclick = confirmDevice
      root.querySelector('form').onsubmit = event => {
        event.preventDefault()
        request('staffVerify',{email:user.email,code:document.getElementById('otp').value}, () => {
          message(t('დაელოდეთ…','Please wait…'))
          load()
        })
      }
    })
  }

  function attendance() {
    attendancePage(root,Object.assign(ctx,{admin,viewed,person,live,redraw() {
      const open = new Set([...root.querySelectorAll('details[open][data-id]')].map(row => row.dataset.id))
      draw()
      for (const row of root.querySelectorAll('details[data-id]')) row.open = open.has(row.dataset.id)
    }}))
  }

  function docs() {
    if (admin) {
      root.innerHTML = `<div class="ready papers"><p>${t('აქ ატვირთული დოკუმენტი ყველა თანამშრომელს გამოუჩნდება. პირადი ხელშეკრულება თანამშრომლის ბარათში ატვირთეთ.','Every employee sees the documents uploaded here. Upload a personal contract to the employee\'s card.')}</p>${paperForm}</div>`
      return paperBox(root,ctx,data.company,{staff:'company'})
    }
    const list = papers => papers.length ? `<ul class="docs">${papers.slice().reverse().map(paper => paperRow(paper)).join('')}</ul>` : `<p>${t('დოკუმენტები ჯერ არ არის.','There are no documents yet.')}</p>`
    root.innerHTML = `<div class="ready papers"><h3>${t('ჩემი დოკუმენტები','My documents')}</h3>${list(data.employee.documents.filter(paper => paper.kind !== 'report'))}</div>
      <div class="ready papers"><h3>${t('ყველასთვის','For everyone')}</h3>${list(data.company)}</div>`
  }

  // One card that opens. Rows keep their entry's id, so the click handlers can find it.
  const card = (item, title, under, right, body) => `<details class="project" data-id="${item.id}"><summary><span>${escape(title)}
    <small class="contact">${under}</small></span>${right}</summary>${body}</details>`
  const editor = (label, form) => `<details class="project editor"><summary><span>+ ${label}</span></summary>${form}</details>`
  const actions = html => `<div class="note-actions">${html}</div>`
  const staffOptions = current => people().filter(p => p.status === 'active' || p.id === current).map(p => [p.id,p.name])

  function projects() {
    const stageRow = (stage = {name:'',until:'',done:false}) => `<div class="stage"><input type="checkbox" ${stage.done ? 'checked' : ''} aria-label="${t('დასრულებულია','Done')}">
      <input value="${escape(stage.name)}" maxlength="120" aria-label="${t('ეტაპი','Stage')}" placeholder="${t('ეტაპის სახელი','Stage name')}">
      <input type="date" value="${stage.until}" aria-label="${t('ეტაპის ვადა','Stage deadline')}"></div>`
    const planRow = (line = {id:crypto.randomUUID(),name:'',amount:'',unit:'',date:''}) => `<div class="plan-line" data-line="${line.id}">
      <input value="${escape(line.name)}" maxlength="100" aria-label="${t('მასალა','Material')}" placeholder="${t('მასალა','Material')}">
      <input value="${escape(line.amount)}" maxlength="11" inputmode="decimal" aria-label="${t('რაოდენობა','Quantity')}" placeholder="100">
      <input value="${escape(line.unit)}" maxlength="20" aria-label="${t('ერთეული','Unit')}" placeholder="${t('მეტრი','metres')}">
      <input type="date" value="${line.date}" aria-label="${t('მონტაჟის დღე','Installation day')}" title="${t('მონტაჟის დღე','Installation day')}"></div>`
    const form = (p = {name:'',text:'',address:'',start:'',end:'',status:'active',stages:[],members:[],lead:'2',plan:[],head:'',place:'',from:'',to:'',days:'12345'}) => `<form class="work-form" data-project="${p.id || ''}" novalidate>
      ${field(t('პროექტის სახელი *','Project name *'),'name',{value:p.name})}
      ${field(t('აღწერილობა','Description'),'text',{value:p.text,max:3000,rows:4})}
      <div class="fields">${field(t('მისამართი','Address'),'address',{value:p.address,max:200})}
      ${field(t('სტატუსი','Status'),'status',{value:p.status,options:[['active',t('მიმდინარე','In progress')],['done',t('დასრულებული','Finished')]]})}
      ${field(t('დაწყება','Start'),'start',{type:'date',value:p.start})}${field(t('დასრულების ვადა','Deadline'),'end',{type:'date',value:p.end})}</div>
      <fieldset><legend>${t('ეტაპები','Stages')}</legend><div class="stages">${[...p.stages,undefined].map(stage => stageRow(stage)).join('')}</div>
      ${button('+ '+t('კიდევ ერთი ეტაპი','Another stage'),'data-stage',true)}</fieldset>
      <fieldset><legend>${t('დაგეგმილი მასალები: დასახელება, რაოდენობა, ერთეული, მონტაჟის დღე','Planned materials: name, quantity, unit, installation day')}</legend>
      <div class="plan">${[...p.plan,undefined].map(line => planRow(line)).join('')}</div>${button('+ '+t('კიდევ ერთი მასალა','Another material'),'data-plan',true)}
      ${field(t('მონტაჟამდე რამდენი დღით ადრე უნდა შეიკვეთოს მასალა','How many days before installation to order materials'),'lead',{value:p.lead,max:2})}</fieldset>
      <fieldset><legend>${t('დასწრების აღრიცხვა. ჩაირთვება, როცა სამუშაო საათებს მიუთითებთ','Attendance. It turns on when you enter the working hours')}</legend><div class="fields">
      ${field(t('სამუშაოს დაწყება','Work starts'),'from',{type:'time',value:p.from})}${field(t('სამუშაოს დასრულება','Work ends'),'to',{type:'time',value:p.to})}
      ${field(t('ობიექტის უფროსი','Site lead'),'head',{value:p.head,options:[['',t('არ არის არჩეული','Not chosen')],...staffOptions(p.head)]})}
      ${field(t('კოორდინატები','Coordinates'),'place',{value:p.place,max:600,hint:'41.7151, 44.8271'})}</div>
      <div class="week">${week.map((name,i) => `<label class="choice"><input type="checkbox" name="" data-weekday="${i + 1}" ${p.days.includes(i + 1) ? 'checked' : ''}>${name}</label>`).join('')}</div>
      ${button(t('ახლა ობიექტზე ვარ, ჩაწერე ეს ადგილი','I am at the site now, use this place'),'data-here',true)}
      <p class="hint">${t('კომპიუტერიდან: Google Maps-ში ობიექტს მარჯვენა ღილაკით დააჭირეთ, ციფრებს დააწკაპუნეთ და აქ ჩასვით. გრძელი ბმულის ჩასმაც შეიძლება.','On a computer: right-click the site in Google Maps, click the numbers and paste them here. A long link works too.')}</p></fieldset>
      <fieldset><legend>${t('გუნდი','Team')}</legend>${staffOptions().map(([id,name]) => `<label class="choice"><input type="checkbox" value="${id}" ${p.members.includes(id) ? 'checked' : ''}>${escape(name)}</label>`).join('')
        || `<p>${t('ჯერ დაამატეთ თანამშრომლები.','Add employees first.')}</p>`}</fieldset>
      ${actions(`<button class="btn">${t('შენახვა','Save')}</button>`)}</form>`
    const view = p => `${lines(p.text)}${facts([[t('მისამართი','Address'),p.address],[t('ვადები','Dates'),range(p.start,p.end)],[t('გუნდი','Team'),p.members.map(person).join(', ')]])}
      ${p.stages.length ? `<h3>${t('ეტაპები','Stages')}</h3><ul class="docs steps">${p.stages.map(s => `<li class="${s.done ? 'done' : ''}"><span class="doc-name">${s.done ? '✓ ' : ''}${escape(s.name)}</span>
        <small class="${!s.done && s.until && s.until < today() ? 'late' : ''}">${date(s.until)}</small></li>`).join('')}</ul>` : ''}
      ${p.plan.length ? `<h3>${t('დაგეგმილი მასალები','Planned materials')}</h3><ul class="docs">${p.plan.map(line => `<li><span class="doc-name">${escape(line.name)}</span><small>${escape(line.amount)} ${escape(line.unit)}</small></li>`).join('')}</ul>` : ''}`
    const order = data.projects.slice().sort((a,b) => (a.status === 'done') - (b.status === 'done') || (a.end || '9').localeCompare(b.end || '9'))
    root.innerHTML = (admin ? editor(t('ახალი პროექტი','New project'),form()) : '') + (order.map(p => card(p,p.name,range(p.start,p.end),
      `<small>${p.status === 'done' ? t('დასრულებული','Finished') : p.stages.length ? t('ეტაპები','Stages')+' '+p.stages.filter(s => s.done).length+'/'+p.stages.length : t('მიმდინარე','In progress')}</small>`,
      admin ? form(p) : `<div class="work-view">${view(p)}</div>`)).join('')
      || nothing(admin ? t('პროექტები ჯერ არ არის.','There are no projects yet.') : t('თქვენთან დაკავშირებული პროექტი ჯერ არ არის.','You are not on any project yet.')))
    root.onclick = ({target}) => {
      if ('plan' in target.dataset) target.previousElementSibling.insertAdjacentHTML('beforeend',planRow())
      if ('here' in target.dataset) {
        message(t('ვეძებ მდებარეობას…','Finding your location…'))
        navigator.geolocation.getCurrentPosition(({coords}) => {
          target.closest('form').elements.place.value = `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`
          dirty = true
          message(`${t('ადგილი ჩაიწერა, სიზუსტე','Place entered, accuracy')} ${Math.round(coords.accuracy)} ${t('მ','m')}. ${t('შეინახეთ პროექტი.','Save the project.')}`)
        },() => message(t('მდებარეობა ვერ მოიძებნა. ნება მიეცით ბრაუზერის პარამეტრებში.','Your location was not found. Allow it in the browser settings.'),true),{enableHighAccuracy:true,timeout:20000})
      }
      if ('stage' in target.dataset) target.previousElementSibling.insertAdjacentHTML('beforeend',stageRow())
    }
    root.onsubmit = event => {
      event.preventDefault()
      const sent = event.target, item = data.projects.find(p => p.id === sent.dataset.project)
      if (missing(sent,'name','lead')) return
      const typed = sent.elements.place, place = spot(typed.value), {from,to,head} = values(sent)
      const days = [...sent.querySelectorAll('[data-weekday]:checked')].map(box => box.dataset.weekday).join('')
      const refuse = (input, text) => {
        input.setAttribute('aria-invalid','true')
        input.focus()
        message(text,true)
      }
      if (place === null) return refuse(typed,t('კოორდინატები ასე ჩაწერეთ: 41.7151, 44.8271. მოკლე ბმული არ გამოდგება.','Enter coordinates like 41.7151, 44.8271. A short link does not work.'))
      if (!from !== !to || (from && from >= to)) return refuse(sent.elements[from ? 'to' : 'from'],t('მიუთითეთ დაწყებისა და დასრულების დრო.','Enter when work starts and ends.'))
      if (from && !days) return refuse(sent.querySelector('[data-weekday]'),t('აირჩიეთ სამუშაო დღეები.','Choose the working days.'))
      const stages = [...sent.querySelectorAll('.stage')].map(row => { const [done,name,until] = row.querySelectorAll('input'); return {name:name.value,until:until.value,done:done.checked} }).filter(s => s.name.trim())
      const plan = []
      for (const row of sent.querySelectorAll('.plan-line')) {
        const [name,amount,unit,day] = row.querySelectorAll('input')
        if (![name,amount,unit].some(input => input.value.trim())) continue
        const wrong = [name,unit].find(input => !input.value.trim()) || (Number(amount.value.replace(',','.')) > 0 ? null : amount)
        if (wrong) {
          wrong.setAttribute('aria-invalid','true')
          wrong.focus()
          return message(t('მასალას მიუთითეთ სახელი, რაოდენობა და ერთეული.','Give the material a name, quantity and unit.'),true)
        }
        plan.push({id:row.dataset.line,name:name.value,amount:amount.value,unit:unit.value,date:day.value})
      }
      // Members who left the company are not listed in the form but stay on the project.
      const listed = new Set(staffOptions().map(([id]) => id))
      const members = [...(item?.members || []).filter(id => !listed.has(id) && data.employees.some(e => e.id === id)),...[...sent.querySelectorAll('.choice input:checked:not([data-weekday])')].map(box => box.value)]
      if (head && !members.includes(head)) members.push(head) // the lead belongs to the team
      ctx.change(event.submitter,{action:'staffProject',...update(item || {},{...values(sent),stages,members,plan,place,days})},keep('projects',t('პროექტი შენახულია.','Project saved.')))
    }
  }

  // The employee's own tasks, or the ones that an administrator or a manager gives to others.
  function tasks() {
    const lead = section === 'crew', gives = admin || lead
    if (lead && !data.crew) return void (root.innerHTML = nothing(t('ეს უფლება აღარ გაქვთ.','You no longer have this right.')))
    const all = lead ? data.crew.tasks : data.tasks
    const places = lead ? data.crew.projects.filter(p => p.open) : data.projects.filter(p => p.status === 'active')
    const hands = current => staffOptions(current).filter(([id]) => !lead || data.crew.people.includes(id))
    const manages = task => admin || lead && task.by === data.employee.id
    const rank = gives ? ['reported','declined','new','returned','accepted','approved','cancelled'] : ['new','returned','accepted','reported','approved','declined','cancelled']
    const order = all.slice().sort((a,b) => rank.indexOf(a.status) - rank.indexOf(b.status) || a.due.localeCompare(b.due))
    // Drawings and documents that go with the task. For a new one they wait here until it is saved.
    let picked = []
    const open = task => ['new','accepted','declined','returned'].includes(task.status)
    const briefField = fileField(t('ნახაზის ან დოკუმენტის დამატება','Add drawings or documents'),t('ერთად რამდენიმეც შეგიძლიათ აირჩიოთ. თითო 50 მბ-მდე.','You can choose several at once. Up to 50 MB each.'),true)
    const briefRow = (paper, editable) => paperRow(paper,editable ? button(t('წაშლა','Delete'),`data-file="${paper.id}"`,true) : '')
    const briefs = task => {
      const list = data.attached.filter(paper => paper.task === task.id), editable = gives && manages(task) && open(task)
      return list.length || editable ? `<div class="briefs"><h3>${t('ნახაზები და დოკუმენტები','Drawings and documents')}</h3><ul class="docs">${list.map(paper => briefRow(paper,editable)).join('')}</ul>${editable ? briefField : ''}</div>` : ''
    }
    const showPicked = () => {
      root.querySelector('.editor .docs').innerHTML = picked.map((file,i) => `<li><span class="doc-name">${escape(file.name)}</span>${button(t('მოხსნა','Remove'),`data-picked="${i}"`,true)}</li>`).join('')
    }
    // Sends the files one after another. The ones that fail can be added again from the open task.
    async function sendBriefs(id, chosen) {
      const list = () => [...root.querySelectorAll('details[data-id]')].find(row => row.dataset.id === id)?.querySelector('.briefs .docs')
      const failed = []
      for (const file of chosen) {
        if (!list()) break
        const paper = await sendFile(file,list(),ctx,{staff:'tasks',kind:'brief',task:id})
        if (!live()) return
        if (!paper) failed.push(file.name)
        else {
          data.attached.push(paper)
          list()?.insertAdjacentHTML('beforeend',briefRow(paper,true))
        }
      }
      if (failed.length) message(t('ეს ფაილები ვერ აიტვირთა, სცადეთ თავიდან','These files were not uploaded, try again')+': '+failed.join(', '),true)
    }
    const form = (task = {project:'',staff:'',title:'',text:'',start:'',due:'',pay:''}) => `<form class="work-form" data-do="save" novalidate>
      ${field(t('დავალება *','Task *'),'title',{value:task.title})}${field(t('რა უნდა გაკეთდეს','What has to be done'),'text',{value:task.text,max:3000,rows:4})}
      <div class="fields">${field(t('პროექტი *','Project *'),'project',{value:task.project,options:[...places,...task.project && !places.some(p => p.id === task.project) ? [{id:task.project,name:project(task.project)}] : []].map(p => [p.id,p.name])})}
      ${field(t('შემსრულებელი *','Employee *'),'staff',{value:task.staff,options:hands(task.staff)})}
      ${field(t('დაწყება','Start'),'start',{type:'date',value:task.start})}${field(t('ვადა *','Deadline *'),'due',{type:'date',value:task.due})}
      ${lead ? '' : field(t('ანაზღაურება ლარში, თუ აქვს','Pay in lari, if any'),'pay',{value:task.pay,max:10,hint:'150'})}</div>
      ${task.id ? '' : `<ul class="docs"></ul>${briefField}`}
      ${actions(`<button class="btn">${task.id ? t('შეცვლა','Change') : t('დავალების გაგზავნა','Send task')}</button>${task.id ? button(t('დავალების გაუქმება','Cancel the task'),'data-cancel',true) : ''}`)}
      ${task.id ? `<p class="hint">${t('შეცვლილ დავალებას თანამშრომელი თავიდან უპასუხებს.','The employee answers a changed task again.')}</p>` : ''}</form>`
    const report = task => task.report ? `<h3>${t('შესრულების რეპორტი','Report')}</h3>${lines(task.report)}${facts([[t('საათები','Hours'),task.hours],[t('გაიგზავნა','Sent'),task.reported && date(task.reported.slice(0,10))]])}` : ''
    const attached = (task, removable) => `<ul class="docs">${files(task).map(paper => paperRow(paper,removable ? button(t('წაშლა','Delete'),`data-file="${paper.id}"`,true) : '')).join('')}</ul>`
    const reason = (label, max = 1000) => field(label,'comment',{max,rows:2})
    const body = task => {
      const about = `${lines(task.text)}${facts([[t('პროექტი','Project'),project(task.project)],[t('შემსრულებელი','Employee'),gives && person(task.staff)],[t('ვინ მისცა','Given by'),task.by && person(task.by)],
        [t('ვადები','Dates'),range(task.start,task.due)],[t('ანაზღაურება','Pay'),task.pay && lari(task.pay)],[t('კომენტარი','Comment'),task.comment]])}${briefs(task)}`
      if (gives) return `<div class="work-view">${about}${report(task)}${task.report ? attached(task) : ''}
        ${task.status === 'reported' && manages(task) ? `<form data-do="review" novalidate>${reason(t('კომენტარი. დაბრუნებისას აუცილებელია','Comment. Required when you return the work'))}
          ${actions(`<button class="btn" value="approved">${t('დამტკიცება','Approve')}</button><button class="text-button" value="returned">${t('დაბრუნება შესასწორებლად','Return for correction')}</button>`)}
          ${task.pay ? `<p class="hint">${t('დამტკიცებისას თანხა მოსალოდნელ ანაზღაურებას დაემატება:','Approving adds this to the expected pay:')} ${lari(task.pay)}</p>` : ''}</form>` : ''}</div>
        ${!manages(task) || ['approved','reported','cancelled'].includes(task.status) ? '' : form(task)}`
      return `<div class="work-view">${about}
        ${task.status === 'new' ? `<form data-do="answer" novalidate>${reason(t('უარყოფის მიზეზი, თუ დავალებას არ იღებთ','Reason, if you decline'))}
          ${actions(`<button class="btn" value="accepted">${t('დავალების მიღება','Accept')}</button><button class="text-button" value="declined">${t('უარყოფა','Decline')}</button>`)}</form>` : ''}
        ${['accepted','returned'].includes(task.status) ? `<form data-do="report" novalidate><h3>${t('შესრულების რეპორტი','Report')}</h3>
          ${field(t('რა გაკეთდა *','What was done *'),'report',{value:task.report,max:3000,rows:4})}
          <div class="fields">${field(t('ნამუშევარი საათები','Hours worked'),'hours',{value:task.hours,max:5,hint:'8'})}</div>
          ${attached(task,true)}${fileField(t('ფოტოს ან ფაილის დამატება','Add a photo or file'),t('თითო 50 მბ-მდე.','Up to 50 MB each.'))}
          ${actions(`<button class="btn">${t('რეპორტის გაგზავნა','Send report')}</button>`)}</form>` : ['reported','approved'].includes(task.status) ? report(task)+attached(task) : ''}</div>`
    }
    const ready = gives && places.length && hands().length
    root.innerHTML = (gives ? ready ? editor(t('ახალი დავალება','New task'),form()) : nothing(lead ? t('დავალებას მაშინ დაწერთ, როცა ადმინისტრატორი თანამშრომლებს მოგამაგრებთ და პროექტში ჩაგრთავთ.','You can give tasks once an administrator puts employees under you and adds you or them to a project.') : t('დავალებისთვის ჯერ თანამშრომელი და პროექტი დაამატეთ.','Add an employee and a project first.')) : '')
      + (order.map(task => card(task,task.title,[gives && escape(person(task.staff)),escape(project(task.project)),t('ვადა','Due')+' '+date(task.due)].filter(Boolean).join(' · '),state(task),body(task))).join('')
      || (gives && !ready ? '' : nothing(t('დავალებები ჯერ არ არის.','There are no tasks yet.'))))
    const of = element => all.find(task => task.id === element.closest('[data-id]')?.dataset.id)
    root.onclick = ({target}) => {
      if (target.dataset.picked) {
        picked.splice(Number(target.dataset.picked),1)
        showPicked()
      }
      if ('cancel' in target.dataset && sure(target,t('ნამდვილად გაუქმდეს?','Really cancel?'))) ctx.change(target,{action:'staffTask',...update(of(target),{status:'cancelled'})},keep(all,t('დავალება გაუქმდა.','Task cancelled.')))
      if (target.dataset.file && sure(target)) ctx.change(target,{action:'staffDrop',file:target.dataset.file}, () => {
        if (data.employee) data.employee.documents = data.employee.documents.filter(paper => paper.id !== target.dataset.file)
        data.attached = data.attached.filter(paper => paper.id !== target.dataset.file)
        target.closest('li').remove()
      })
    }
    root.onchange = async ({target}) => {
      if (target.type !== 'file') return
      if (gives) {
        const files = [...target.files], wrong = files.find(wrongFile), task = of(target)
        target.value = ''
        if (wrong) message(wrong.name+': '+wrongFile(wrong),true)
        const good = files.filter(file => !wrongFile(file))
        if (task) return sendBriefs(task.id,good)
        picked.push(...good)
        dirty = true
        return showPicked()
      }
      const task = of(target), list = target.closest('form').querySelector('.docs')
      const paper = await sendPaper(target,list,ctx,{staff:data.employee.id,kind:'report',task:task.id})
      if (!paper) return
      data.employee.documents.push(paper)
      list.insertAdjacentHTML('beforeend',paperRow(paper,button(t('წაშლა','Delete'),`data-file="${paper.id}"`,true)))
    }
    root.onsubmit = event => {
      event.preventDefault()
      const sent = event.target, task = of(sent), entered = values(sent), status = event.submitter.value
      const go = (action, more, text) => ctx.change(event.submitter,{action,...update(task || {},more)},result => {
        // An approved task has added a payment on the server.
        if (more.status === 'approved') loaded = 0
        const waiting = task ? [] : picked
        keep(all,text)(result)
        if (!waiting.length) return
        const row = [...root.querySelectorAll('details[data-id]')].find(one => one.dataset.id === result.item.id)
        row.open = true
        row.scrollIntoView({block:'center'})
        sendBriefs(result.item.id,waiting)
      })
      if (sent.dataset.do === 'save') return missing(sent,'title','project','staff','due') || go('staffTask',{pay:'',...entered},t('დავალება გაიგზავნა.','Task sent.'))
      if (sent.dataset.do === 'report') return missing(sent,'report') || go('staffTaskReport',entered,t('რეპორტი გაიგზავნა.','Report sent.'))
      if (['declined','returned'].includes(status) && missing(sent,'comment')) return
      go(sent.dataset.do === 'answer' ? 'staffTaskAnswer' : 'staffTaskReview',{status,comment:entered.comment},
        {accepted:t('დავალება მიიღეთ.','Task accepted.'),declined:t('უარი გაიგზავნა.','Your answer was sent.'),approved:t('სამუშაო დამტკიცდა.','Work approved.'),returned:t('რეპორტი დაბრუნდა.','Report returned.')}[status])
    }
  }

  // For an employee whom the administrator lets set positions. Their own is not in the list.
  function positions() {
    const others = data.people.filter(p => p.status === 'active' && p.id !== data.employee.id)
    root.innerHTML = nothing(t('თანამდებობას აქ სხვა თანამშრომლებს ანიჭებთ. თქვენსას ადმინისტრატორი ცვლის.','Here you set the positions of other employees. Yours is changed by an administrator.'))
      + others.map(p => card(p,p.name,escape(p.position) || t('თანამდებობა არ აქვს','No position'),'',`<form class="work-form" novalidate>${field(t('თანამდებობა','Position'),'position',{value:p.position,max:80})}
        ${actions(`<button class="btn">${t('შენახვა','Save')}</button>`)}</form>`)).join('')
    root.onsubmit = event => {
      event.preventDefault()
      const p = others.find(other => other.id === event.target.closest('[data-id]').dataset.id)
      ctx.change(event.submitter,{action:'staffPosition',staff:p.id,position:event.target.elements.position.value,was:p.position},({position}) => {
        p.position = position
        draw()
        message(t('თანამდებობა შენახულია.','Position saved.'))
      })
    }
  }

  function calendar() {
    month ||= today().slice(0,7)
    const own = task => admin || task.staff === data.employee.id
    const entries = [
      ...data.projects.flatMap(p => p.stages.filter(s => s.until).map(s => ({from:s.until,to:s.until,title:s.name,note:p.name,type:'stage'}))),
      ...data.projects.filter(p => p.end).map(p => ({from:p.end,to:p.end,title:t('პროექტის ვადა','Project deadline'),note:p.name,type:'stage'})),
      ...[...data.tasks.filter(task => !['declined','cancelled'].includes(task.status)),...data.team].map(task => ({from:task.start || task.due,to:task.due,title:task.title,
        note:[project(task.project),!admin && own(task) ? '' : person(task.staff)].filter(Boolean).join(' · '),type:own(task) ? 'own' : 'team'})),
      ...(admin ? [] : data.materials).filter(m => ['requested','ordered','approved'].includes(m.status)).map(m => ({from:m.until,to:m.until,title:t('მასალა მივა','Delivery')+': '+m.text,note:m.address,type:'own'})),
      ...(admin ? data.materials : data.buying?.materials || []).filter(m => m.status === 'requested').map(m => ({from:m.order,to:m.order,title:t('შესაკვეთია','To order')+': '+m.text,note:m.address,type:'own'}))
    ].sort((a,b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
    const names = en ? ['January','February','March','April','May','June','July','August','September','October','November','December']
      : ['იანვარი','თებერვალი','მარტი','აპრილი','მაისი','ივნისი','ივლისი','აგვისტო','სექტემბერი','ოქტომბერი','ნოემბერი','დეკემბერი']
    const [year,number] = month.split('-').map(Number)
    const days = new Date(Date.UTC(year,number,0)).getUTCDate(), offset = (new Date(Date.UTC(year,number - 1,1)).getUTCDay() + 6) % 7
    const on = day => entries.filter(e => e.from <= day && e.to >= day)
    const cells = Array.from({length:days},(_,i) => {
      const day = month+'-'+String(i + 1).padStart(2,'0'), here = on(day)
      return `<button type="button" data-day="${day}" class="${day === today() ? 'today' : ''}" aria-label="${date(day)}, ${here.length}"><b>${i + 1}</b>
        ${here.slice(0,3).map(e => `<i class="${e.type}"><span>${escape(e.title)}</span></i>`).join('')}${here.length > 3 ? `<small>+${here.length - 3}</small>` : ''}</button>`
    })
    root.innerHTML = `<div class="ready calendar"><div class="month">${button('←',`data-step="-1" aria-label="${t('წინა თვე','Previous month')}"`,true)}<h3>${names[number - 1]} ${year}</h3>${button('→',`data-step="1" aria-label="${t('შემდეგი თვე','Next month')}"`,true)}</div>
      <div class="days">${week.map(name => `<small>${name}</small>`).join('')}${'<span></span>'.repeat(offset)}${cells.join('')}</div>
      <p class="key">${[['own',admin ? t('დავალებები','Tasks') : t('ჩემი სამუშაო','My work')],...admin ? [] : [['team',t('გუნდის სამუშაო','Team\'s work')]],
        ['stage',t('პროექტის ეტაპები და ვადები','Project stages and deadlines')]].map(([type,label]) => `<span><i class="${type}"></i>${label}</span>`).join('')}</p></div>
      <div class="ready agenda"><h3></h3><ul class="docs"></ul></div>`
    const show = (title, list) => {
      root.querySelector('.agenda h3').textContent = title
      root.querySelector('.agenda ul').innerHTML = list.map(e => `<li><span class="doc-name ${e.type}">${escape(e.title)}<small>${escape(e.note)}</small></span><small>${e.from === e.to ? date(e.to) : range(e.from,e.to)}</small></li>`).join('')
        || `<li><small>${t('არაფერი არ არის ჩანიშნული.','Nothing is planned.')}</small></li>`
    }
    show(names[number - 1],entries.filter(e => e.from <= month+'-31' && e.to >= month+'-01'))
    root.onclick = ({target}) => {
      const day = target.closest('[data-day]'), step = target.closest('[data-step]')
      if (step) {
        month = new Date(Date.UTC(year,number - 1 + Number(step.dataset.step),1)).toISOString().slice(0,7)
        draw()
      } else if (day) {
        root.querySelector('[data-day][aria-pressed]')?.removeAttribute('aria-pressed')
        day.setAttribute('aria-pressed','true')
        show(date(day.dataset.day),on(day.dataset.day))
      }
    }
  }

  // A quantity with what the project's plan says about it. total is what everybody has asked for.
  const quantity = m => m.amount+' '+m.unit
  const compare = (line, total) => {
    if (!line) return {text:t('გეგმაში არ არის','Not in the plan'),short:t('გეგმაში არ არის','not in the plan'),late:true}
    const over = round(total - Number(line.amount))
    return {late:over > 0,short:`${t('გეგმაზე მეტია','over the plan by')} ${over}`,text:`${t('გეგმაში','Planned')} ${line.amount} ${line.unit}, ${t('სულ მოთხოვნილი','requested')} ${total}`+(over > 0 ? `, ${t('გეგმაზე მეტია','over the plan by')} ${over}` : '')}
  }
  const delivery = m => [[t('პროექტი','Project'),m.projectName],[t('შეკვეთის ბოლო დღე','Order by'),date(m.order)],[t('მონტაჟის დღე','Installation'),date(m.install)],
    [t('როდის უნდა მივიდეს','Deliver on'),date(m.until)+(m.hour ? ', '+m.hour : '')],[t('სად უნდა მივიდეს','Deliver to'),m.address]]
  const past = m => [[t('მოთხოვნის დღე','Requested on'),date(m.time.slice(0,10))],[t('მიღების დღე','Received on'),date(m.received.slice(0,10))],[t('კომენტარი','Comment'),m.comment]]

  // The employee's own requests.
  function materials() {
    const active = data.projects.filter(p => p.status === 'active')
    const rank = ['approved','ordered','requested','received','declined']
    root.innerHTML = (active.length ? editor(t('მასალის მოთხოვნა','Request material'),`<form class="work-form" novalidate>
      <div class="fields">${field(t('პროექტი *','Project *'),'project',{options:active.map(p => [p.id,p.name])})}${field(t('მასალა *','Material *'),'plan',{options:[]})}
      ${field(t('მასალის დასახელება *','Name of the material *'),'text',{max:100})}${field(t('ერთეული *','Unit *'),'unit',{max:20,hint:t('მეტრი','metres')})}
      ${field(t('რაოდენობა *','Quantity *'),'amount',{max:11,hint:'100'})}${field(t('მონტაჟის დღე *','Installation day *'),'install',{type:'date'})}
      ${field(t('როდის უნდა მივიდეს *','Deliver on *'),'until',{type:'date'})}${field(t('საათი','Time'),'hour',{type:'time'})}</div>
      ${field(t('რომელ მისამართზე უნდა მივიდეს *','Delivery address *'),'address',{max:200})}<p class="hint" role="status"></p>
      ${actions(`<button class="btn">${t('მოთხოვნის გაგზავნა','Send request')}</button>`)}</form>`)
      : nothing(t('მასალის მოთხოვნა შეგეძლებათ, როცა პროექტში ჩაგრთავენ.','You can request materials once you are on a project.')))
      + (data.materials.slice().sort((a,b) => rank.indexOf(a.status) - rank.indexOf(b.status) || b.time.localeCompare(a.time))
        .map(m => card(m,m.text,[escape(project(m.project)),escape(quantity(m))].filter(Boolean).join(' · '),state(m,m.status === 'approved' ? t('გაცემულია','Issued') : ''),
          `<div class="work-view">${facts([...delivery({...m,projectName:project(m.project)}),...past(m)])}${m.status === 'approved' ? actions(button(t('მასალა მივიღე','I received it'),'data-got')) : ''}</div>`)).join('')
      || (active.length ? nothing(t('მოთხოვნები ჯერ არ არის.','There are no requests yet.')) : ''))
    root.onclick = ({target}) => {
      if (!('got' in target.dataset)) return
      const m = data.materials.find(item => item.id === target.closest('[data-id]').dataset.id)
      ctx.change(target,{action:'staffGot',...update(m,{})},keep('materials',t('მიღება დადასტურდა.','Receipt confirmed.')))
    }
    const form = root.querySelector('form')
    if (!form) return
    const e = form.elements, chosen = () => active.find(p => p.id === e.project.value), line = () => chosen().plan.find(l => l.id === e.plan.value)
    const fillProject = () => {
      e.plan.innerHTML = chosen().plan.map(l => `<option value="${l.id}">${escape(l.name)}</option>`).join('')+`<option value="">${t('სხვა, გეგმაში არ არის','Other, not in the plan')}</option>`
      e.address.value = chosen().address
      fillLine()
    }
    const fillLine = () => {
      for (const name of ['text','unit']) e[name].closest('label').hidden = !!line()
      if (line()?.date) e.install.value = e.until.value = line().date
      advise()
    }
    const advise = () => {
      const order = daysBefore(e.install.value,chosen().lead), amount = Number(e.amount.value.replace(',','.')) || 0
      const {text,late} = compare(line(),line() ? round(line().asked + amount) : 0)
      const hint = form.querySelector('.hint')
      hint.textContent = text+'.'+(order ? ` ${t('შეკვეთის ბოლო დღე','Order by')}: ${date(order)}.`+(order < today() ? ' '+t('ეს ვადა უკვე გასულია, მასალა შეიძლება მონტაჟამდე ვერ მივიდეს.','This day has passed, so the material may arrive late.') : '') : '')
      hint.classList.toggle('late',late || (!!order && order < today()))
    }
    fillProject()
    root.onchange = ({target}) => {
      if (target === e.project) fillProject()
      if (target === e.plan) fillLine()
      if (target === e.install && !e.until.value) e.until.value = e.install.value
      advise()
    }
    root.oninput = advise
    root.onsubmit = event => {
      event.preventDefault()
      if (missing(form,...line() ? [] : ['text','unit'],'amount','install','until','address')) return
      if (!(Number(e.amount.value.replace(',','.')) > 0)) {
        e.amount.setAttribute('aria-invalid','true')
        return message(t('რაოდენობა ციფრით მიუთითეთ.','Enter the quantity as a number.'),true)
      }
      if (e.until.value > e.install.value) {
        e.until.setAttribute('aria-invalid','true')
        return message(t('მასალა მონტაჟის დღემდე უნდა მივიდეს.','The material has to arrive by the installation day.'),true)
      }
      const planned = line()
      ctx.change(event.submitter,{action:'staffAsk',data:values(form)},result => {
        if (planned) planned.asked = round(planned.asked + Number(result.item.amount))
        keep('materials',t('მოთხოვნა მომმარაგებელთან გაიგზავნა.','The request was sent to the supplier.'))(result)
      })
    }
  }

  // What has to be bought: every request next to the plan. For the supplier and the administrators.
  function buying() {
    const {materials:list,projects:places} = admin ? data : data.buying || {materials:[],projects:[]}
    const rank = ['requested','ordered','approved','received','declined']
    const place = m => places.find(p => p.id === m.project)
    const total = (line, ...wanted) => round(list.filter(m => m.plan === line.id && wanted.includes(m.status)).reduce((all,m) => all + Number(m.amount),0))
    const check = m => {
      const line = place(m)?.plan.find(l => l.id === m.plan)
      return compare(line,line && m.status !== 'declined' ? total(line,'requested','ordered','approved','received') : 0)
    }
    const row = m => {
      const plan = check(m), late = m.status === 'requested' && m.order < today()
      return card(m,`${m.text}, ${quantity(m)}`,[escape(place(m)?.name || ''),`<span class="${late ? 'late' : ''}">${t('შესაკვეთია','order by')} ${date(m.order)}</span>`,plan.late ? `<span class="late">${plan.short}</span>` : ''].filter(Boolean).join(' · '),state(m,m.status === 'approved' ? t('გაცემულია','Issued') : ''),
        `<div class="work-view"><p class="${plan.late ? 'late' : ''}">${escape(plan.text)}</p>${facts([...delivery({...m,projectName:place(m)?.name}),[t('ვინ მოითხოვა','Requested by'),person(m.staff)],...past(m)])}
        ${['requested','ordered'].includes(m.status) ? `<form novalidate>${field(t('კომენტარი. უარისას აუცილებელია','Comment. Required when you decline'),'comment',{max:1000,rows:2,value:m.comment})}
          ${actions(`${m.status === 'requested' ? `<button class="btn" value="ordered">${t('შევუკვეთე','Ordered')}</button>` : ''}<button class="btn ${m.status === 'requested' ? 'soft' : ''}" value="approved">${t('მიტანილია, გაცემულია','Delivered and issued')}</button><button class="text-button" value="declined">${t('უარი','Decline')}</button>`)}</form>` : ''}</div>`)
    }
    const heads = [t('მასალა','Material'),t('გეგმა','Planned'),t('მოთხოვნილი','Requested'),t('შეკვეთილი','Ordered'),t('დარჩენილი','Left'),t('შეკვეთის ბოლო დღე','Order by')]
    const plans = places.filter(p => p.status === 'active' && p.plan.length)
    root.innerHTML = (list.slice().sort((a,b) => rank.indexOf(a.status) - rank.indexOf(b.status) || a.order.localeCompare(b.order)).map(row).join('') || nothing(t('მოთხოვნები ჯერ არ არის.','There are no requests yet.')))
      + plans.map(p => `<div class="ready papers plan-table"><h3>${escape(p.name)}: ${t('გეგმა და შესყიდვა','plan and purchases')}</h3><p>${escape(p.address)}</p>
        <div class="scroll"><table><thead><tr>${heads.map(name => `<th>${name}</th>`).join('')}</tr></thead><tbody>
        ${p.plan.map(line => {
          const bought = total(line,'ordered','approved','received'), asked = total(line,'requested','ordered','approved','received'), left = round(Number(line.amount) - bought), order = daysBefore(line.date,p.lead)
          const cell = (label, value, late) => `<td data-label="${label}" class="${late ? 'late' : ''}">${value}</td>`
          return `<tr><td>${escape(line.name)}, ${escape(line.unit)}</td>${cell(heads[1],line.amount)}${cell(heads[2],asked,asked > Number(line.amount))}${cell(heads[3],bought)}${cell(heads[4],Math.max(0,left))}${cell(heads[5],date(order) || '–',left > 0 && order && order < today())}</tr>`
        }).join('')}</tbody></table></div></div>`).join('')
    root.onsubmit = event => {
      event.preventDefault()
      const status = event.submitter.value, m = list.find(item => item.id === event.target.closest('[data-id]').dataset.id)
      if (status === 'declined' && missing(event.target,'comment')) return
      ctx.change(event.submitter,{action:'staffMaterial',...update(m,{status,comment:values(event.target).comment})},keep(list,
        {ordered:t('შეკვეთა მოინიშნა.','Marked as ordered.'),approved:t('გაცემა დადასტურდა.','Issue confirmed.'),declined:t('უარი გაიგზავნა.','Request declined.')}[status]))
    }
  }

  const totals = list => {
    const year = today().slice(0,4)
    return `<div class="sums"><div><small>${t('მოსალოდნელი','Expected')}</small><b>${lari(sum(list.filter(p => p.status === 'expected')))}</b></div>
      <div><small>${t('აღებული','Received')}, ${year}</small><b>${lari(sum(list.filter(p => p.status === 'paid' && p.date.startsWith(year))))}</b></div></div>`
  }
  const payRows = (list, extra) => `<ul class="docs">${list.map(p => `<li data-pay="${p.id}"><span class="doc-name"><b>${payKinds[p.kind]}</b>${p.note ? `<span>${escape(p.note)}</span>` : ''}
    <small>${date(p.date)}${extra ? ' · '+states[p.status] : ''}</small></span><strong class="${p.kind === 'fine' ? 'late' : ''}">${lari(worth(p))}</strong>${extra ? extra(p) : ''}</li>`).join('')}</ul>`
  const newest = (a, b) => b.date.localeCompare(a.date)

  // The employee's own money.
  function pay() {
    const expected = data.pay.filter(p => p.status === 'expected').sort((a,b) => a.date.localeCompare(b.date)), paid = data.pay.filter(p => p.status === 'paid').sort(newest)
    root.innerHTML = `<div class="ready">${totals(data.pay)}</div>
      <div class="ready papers"><h3>${t('მოსალოდნელი ხელფასი, ბონუსები და სხვა','Expected pay, bonuses and other')}</h3>${expected.length ? payRows(expected) : `<p>${t('მოსალოდნელი თანხა ჯერ არ არის.','Nothing is expected yet.')}</p>`}</div>
      <div class="ready papers"><h3>${t('აღებული ხელფასი, ბონუსები და სხვა','Received pay, bonuses and other')}</h3>${paid.length ? payRows(paid) : `<p>${t('აღებული თანხა ჯერ არ არის.','Nothing has been received yet.')}</p>`}</div>`
  }

  // Everybody's money. For the accountant and the administrators.
  function payroll() {
    const list = admin ? data.pay : data.payroll || []
    const staff = staffOptions(), ids = [...new Set([...staff.map(([id]) => id),...list.map(p => p.staff)])]
    const hints = {salary:t('მაგალითად იანვრის ხელფასი','for example January salary'),bonus:t('რისთვის','what for'),fine:t('მიზეზი','reason'),travel:t('სად და როდის','where and when'),other:t('დანიშნულება','purpose')}
    root.innerHTML = (staff.length ? editor(t('თანხების შეყვანა','Enter amounts'),`<form class="work-form" novalidate><div class="fields">
      ${field(t('თანამშრომელი *','Employee *'),'staff',{options:staff})}${field(t('თარიღი *','Date *'),'date',{type:'date',value:today()})}
      ${field(t('სტატუსი','Status'),'status',{options:['expected','paid'].map(id => [id,states[id]])})}</div>
      <fieldset><legend>${t('ხელზე ასაღები თანხა ლარში და დანიშნულება. შეავსეთ მხოლოდ საჭირო სტრიქონები.','Net amount in lari and its purpose. Fill in only the rows you need.')}</legend>
      ${Object.keys(hints).map(id => `<div class="pay-line" data-kind="${id}"><b>${payKinds[id]}</b><input maxlength="10" inputmode="decimal" aria-label="${payKinds[id]}, ${t('თანხა','amount')}" placeholder="0">
        <input maxlength="200" aria-label="${payKinds[id]}, ${t('დანიშნულება','purpose')}" placeholder="${hints[id]}"></div>`).join('')}</fieldset>
      <p class="hint" role="status"></p>${actions(`<button class="btn">${t('შენახვა','Save')}</button>`)}</form>`) : nothing(t('ჯერ დაამატეთ თანამშრომელი.','Add an employee first.')))
      + ids.map(id => {
        const own = list.filter(p => p.staff === id).sort((a,b) => (a.status === 'paid') - (b.status === 'paid') || newest(a,b))
        return card({id},person(id),'',`<small>${t('მოსალოდნელი','Expected')} ${lari(sum(own.filter(p => p.status === 'expected')))}</small>`,`<div class="work-view papers">${totals(own)}
          ${payRows(own,p => (p.status === 'expected' ? button(t('გაცემულად მონიშვნა','Mark as paid'),'data-paid',true) : '')+button(t('წაშლა','Delete'),'data-erase',true))}</div>`)
      }).join('')
    const done = text => result => {
      if (!admin) loaded = 0 // the accountant's own page may have changed too
      keep(list,text)(result)
    }
    const send = (target, change, text) => {
      const p = list.find(item => item.id === target.closest('[data-pay]').dataset.pay)
      ctx.change(target,{action:'staffPay',...update(p,change(p))},done(text))
    }
    const number = input => Number(input.value.replace(/\s/g,'').replace(',','.'))
    const filled = () => [...root.querySelectorAll('.pay-line')].map(row => [row.dataset.kind,...row.querySelectorAll('input')]).filter(([,amount,note]) => amount.value.trim() || note.value.trim())
    root.oninput = ({target}) => {
      if (!target.closest('.pay-line')) return
      const total = filled().reduce((all,[kind,amount]) => all + worth({kind,amount:number(amount) || 0}),0)
      root.querySelector('.work-form .hint').textContent = t('სულ ხელზე','Total')+': '+lari(total)
    }
    root.onclick = ({target}) => {
      if ('paid' in target.dataset) send(target,({staff,kind,amount,note}) => ({staff,kind,amount,note,date:today(),status:'paid'}),t('თანხა გაცემულად მოინიშნა.','Marked as paid.'))
      if ('erase' in target.dataset && sure(target)) send(target,() => ({status:'deleted'}),t('ჩანაწერი წაიშალა.','Entry deleted.'))
    }
    root.onsubmit = event => {
      event.preventDefault()
      if (missing(event.target,'staff','date')) return
      const lines = filled(), wrong = lines.find(([,amount]) => !(number(amount) > 0))
      if (!lines.length || wrong) {
        const input = wrong ? wrong[1] : root.querySelector('.pay-line input')
        input.setAttribute('aria-invalid','true')
        input.focus()
        return message(t('თანხა ციფრით მიუთითეთ.','Enter the amount as a number.'),true)
      }
      const {staff:id,date:day,status} = values(event.target)
      ctx.change(event.submitter,{action:'staffPay',data:{staff:id,date:day,status,rows:lines.map(([kind,amount,note]) => ({kind,amount:amount.value,note:note.value}))}},done(t('თანხები შენახულია.','Amounts saved.')))
    }
  }

  function profile() {
    const {employee} = data
    root.innerHTML = `<div class="ready"><h3>${escape(employee.name)}</h3>${facts([[t('პოზიცია','Position'),employee.position],[t('მობილური','Mobile'),employee.phone],
      [t('ელფოსტა','Email'),employee.email],[t('მუშაობის დაწყება','Start date'),date(employee.started)],
      [t('ხელშეკრულების ნომერი','Contract number'),employee.contract],[t('საცხოვრებელი მისამართი','Home address'),employee.home]])}
      <p class="hint">${t('თუ მონაცემი შესაცვლელია, მისწერეთ ადმინისტრაციას შიდა ჩატში.','If something has to be changed, write to the management in the team chat.')}</p>
      <div class="ready-actions"><a class="btn soft" href="#profile">${t('პაროლისა და ანგარიშის პარამეტრები','Password and account settings')}</a></div></div>`
  }

  // Which conversation a message belongs to, seen from this account.
  const self = () => admin ? 'office' : data.employee.id
  const place = m => m.to === 'all' ? 'all' : m.from === self() ? m.to : m.from
  const key = 'smartcon-read-'+user.id
  const seen = () => { try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} } }
  function unread(m) { return m.from !== self() && m.time > (seen()[place(m)] || 0) }
  async function readMessages() {
    const {messages:fresh} = await api({action:'staffChat',since})
    if (mine !== generation) throw Error('session')
    const known = new Set(messages.map(m => m.id))
    messages.push(...fresh.filter(m => !known.has(m.id)))
    messages.sort((a,b) => a.time - b.time)
    // Not taken from own sent messages: another one may have arrived just before them.
    since = Math.max(since,...fresh.map(m => m.time))
    return fresh.length
  }
  function chat() {
    const channels = [['all',t('ყველა თანამშრომელი','All employees')],...admin ? [] : [['office',person('office')]],
      ...people().filter(p => p.id !== self() && (p.status === 'active' || messages.some(m => place(m) === p.id))).map(p => [p.id,p.name])]
    if (!channels.some(([id]) => id === channel)) channel = 'all'
    root.innerHTML = `<div class="ready team-chat"><nav aria-label="${t('საუბრები','Conversations')}"></nav>
      <div class="talk"><ol aria-live="polite"></ol><form><textarea name="text" rows="1" maxlength="2000" aria-label="${t('შეტყობინება','Message')}" placeholder="${t('შეტყობინება…','Message…')}"></textarea><button class="btn">${t('გაგზავნა','Send')}</button></form></div></div>
      <p class="hint">${t('ახალი შეტყობინება ნახევარ წუთამდე დაგვიანებით გამოჩნდება. მიმოწერა კომპანიის ბაზაში ინახება.','New messages appear within half a minute. Messages are stored in the company\'s records.')}</p>`
    const list = root.querySelector('ol'), nav = root.querySelector('nav'), box = root.querySelector('textarea')
    const clock = time => new Date(time).toLocaleString('en-GB',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).replace('/','.').replace(',','')
    const show = () => {
      const here = messages.filter(m => place(m) === channel)
      if (here.length && !document.hidden) {
        try { localStorage.setItem(key,JSON.stringify({...seen(),[channel]:here.at(-1).time})) } catch {}
      }
      nav.innerHTML = channels.map(([id,name]) => {
        const count = messages.filter(m => place(m) === id && unread(m)).length
        return `<button type="button" data-channel="${id}" ${id === channel ? 'aria-current="true"' : ''}>${escape(name)}${count ? `<span class="badge">${count}</span>` : ''}</button>`
      }).join('')
      const end = list.scrollHeight - list.scrollTop - list.clientHeight < 60
      list.innerHTML = here.map(m => `<li class="${m.from === self() ? 'mine' : ''}"><small>${escape(m.name)} · ${clock(m.time)}</small><p class="lines">${escape(m.text)}</p></li>`).join('')
        || `<li class="none">${t('შეტყობინებები ჯერ არ არის.','There are no messages yet.')}</li>`
      if (end) list.scrollTop = list.scrollHeight
      badges()
    }
    show()
    list.scrollTop = list.scrollHeight
    nav.onclick = ({target}) => {
      const chosen = target.closest('[data-channel]')
      if (!chosen) return
      channel = chosen.dataset.channel
      show()
      list.scrollTop = list.scrollHeight
    }
    box.onkeydown = event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && matchMedia('(hover:hover)').matches) {
        event.preventDefault()
        root.querySelector('form').requestSubmit()
      }
    }
    root.querySelector('form').onsubmit = event => {
      event.preventDefault()
      const text = box.value
      if (!text.trim()) return
      ctx.change(root.querySelector('form button'),{action:'staffSay',to:channel,text}, result => {
        if (!messages.some(m => m.id === result.message.id)) messages.push(result.message)
        if (box.value === text) box.value = ''
        show()
        list.scrollTop = list.scrollHeight
      })
    }
    const poll = async () => {
      if (!live()) return
      if (!document.hidden) {
        try { if (await readMessages() && live()) show() } catch (error) {
          if (!live()) return
          if (error.message === 'session') return signedOut()
        }
      }
      setTimeout(poll,20000)
    }
    poll()
  }

  // Shown at once from memory, then refreshed when older than a minute. A form in use is left alone.
  if (data) draw()
  else message(t('დაელოდეთ…','Please wait…'))
  if (!data || Date.now() - loaded > 60000) load()
}
