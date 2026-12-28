// The company workspace: employees see their own work, administrators run everything from the same sections.
// The server checks the role and the confirmed device on every request.
import {api, escape} from './documents.js'
import {t, date, problems, paperRow, paperForm, paperBox, sendPaper, fileField, peoplePage, connect, sure, forgetStaff} from './staff.js'
const en = document.documentElement.lang === 'en'

const titles = {
  people:t('თანამშრომლები','Employees'), docs:t('კომპანიის დოკუმენტები','Company documents'), projects:t('პროექტები','Projects'),
  tasks:t('დავალებები','Tasks'), calendar:t('კალენდარი','Calendar'), materials:t('მასალები','Materials'),
  pay:t('ფინანსები','Finances'), profile:t('პირადი პროფილი','My profile'), chat:t('შიდა ჩატი','Team chat')
}
export const workSections = role => (role && !viewed ? ['people','docs','projects','tasks','calendar','materials','pay','chat']
  : ['docs','projects','tasks','calendar','materials','pay','profile','chat']).filter(id => !viewed || id !== 'chat').map(id => [id,(!role || viewed) && id === 'projects' ? t('ჩემი პროექტები','My projects') : titles[id]])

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
}

const states = {
  new:t('ახალი','New'), accepted:t('მიღებულია','Accepted'), declined:t('უარყოფილია','Declined'), reported:t('შესამოწმებელია','Waiting for review'),
  returned:t('შესასწორებელია','To be corrected'), approved:t('დამტკიცებულია','Approved'), cancelled:t('გაუქმებულია','Cancelled'),
  requested:t('მოთხოვნილია','Requested'), received:t('მიღებულია','Received'), expected:t('მოსალოდნელი','Expected'), paid:t('გაცემულია','Paid')
}
const payKinds = {salary:t('ხელფასი','Salary'), bonus:t('ბონუსი','Bonus'), task:t('დავალება','Task')}
const today = () => new Date().toLocaleDateString('sv')
const lari = amount => Number(amount).toLocaleString('en-US',{minimumFractionDigits:Number(amount) % 1 ? 2 : 0,maximumFractionDigits:2}).replaceAll(',','\u00a0')+' ₾'
const sum = list => list.reduce((total,item) => total + Math.round(Number(item.amount)*100),0)/100
const state = (item, label = states[item.status]) => `<small class="state ${item.status}">${label}</small>`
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
  render(`<h2>${workSections(user.admin).find(([id]) => id === section)[1]}</h2>${viewed ? `<div class="viewing"><p>${t('ათვალიერებთ თანამშრომლის გვერდს','You are looking at the pages of')}: <b>${escape(viewed.name)}</b><small>${t('მხოლოდ ნახვა. პირადი მიმოწერა აქ არ ჩანს.','View only. Private messages are not shown.')}</small></p><button class="btn" id="view-end">${t('დასრულება','Close')}</button></div>` : ''}<div id="staff"></div>`)
  const root = document.getElementById('staff')
  const open = (person, hash) => {
    viewed = person
    data = null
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
  const project = id => data.projects.find(p => p.id === id)?.name || ''
  const files = task => (admin ? data.employees.find(e => e.id === task.staff)?.documents || [] : data.employee.documents).filter(paper => paper.task === task.id)

  function draw() {
    ctx.data = data
    dirty = false
    root.innerHTML = ''
    root.onclick = root.onsubmit = null
    ;({people:() => peoplePage(root,ctx),docs,projects,tasks,calendar,materials,pay,profile,chat})[section]()
    // What an employee would send is not for the administrator to send.
    if (viewed) for (const part of root.querySelectorAll('form, .editor, [data-got], .ready-actions, .hint')) part.remove()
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
    set('tasks',admin ? count('tasks','reported') : count('tasks','new','returned'))
    if (admin) set('people',data.employees.filter(e => e.application).length)
    set('materials',admin ? count('materials','requested') : count('materials','approved'))
    set('chat',messages.filter(unread).length)
  }
  // Puts the server's version of an entry into the list and draws the section again.
  const keep = (list, text) => ({item}) => {
    const at = data[list].findIndex(old => old.id === item.id)
    if (item.status === 'deleted') data[list].splice(at,1)
    else if (at < 0) data[list].push(item)
    else data[list][at] = item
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
    const form = (p = {name:'',text:'',address:'',start:'',end:'',status:'active',stages:[],members:[]}) => `<form class="work-form" data-project="${p.id || ''}" novalidate>
      ${field(t('პროექტის სახელი *','Project name *'),'name',{value:p.name})}
      ${field(t('აღწერილობა','Description'),'text',{value:p.text,max:3000,rows:4})}
      <div class="fields">${field(t('მისამართი','Address'),'address',{value:p.address,max:200})}
      ${field(t('სტატუსი','Status'),'status',{value:p.status,options:[['active',t('მიმდინარე','In progress')],['done',t('დასრულებული','Finished')]]})}
      ${field(t('დაწყება','Start'),'start',{type:'date',value:p.start})}${field(t('დასრულების ვადა','Deadline'),'end',{type:'date',value:p.end})}</div>
      <fieldset><legend>${t('ეტაპები','Stages')}</legend><div class="stages">${[...p.stages,undefined].map(stage => stageRow(stage)).join('')}</div>
      ${button('+ '+t('კიდევ ერთი ეტაპი','Another stage'),'data-stage',true)}</fieldset>
      <fieldset><legend>${t('გუნდი','Team')}</legend>${staffOptions().map(([id,name]) => `<label class="choice"><input type="checkbox" value="${id}" ${p.members.includes(id) ? 'checked' : ''}>${escape(name)}</label>`).join('')
        || `<p>${t('ჯერ დაამატეთ თანამშრომლები.','Add employees first.')}</p>`}</fieldset>
      ${actions(`<button class="btn">${t('შენახვა','Save')}</button>`)}</form>`
    const view = p => `${lines(p.text)}${facts([[t('მისამართი','Address'),p.address],[t('ვადები','Dates'),range(p.start,p.end)],[t('გუნდი','Team'),p.members.map(person).join(', ')]])}
      ${p.stages.length ? `<h3>${t('ეტაპები','Stages')}</h3><ul class="docs steps">${p.stages.map(s => `<li class="${s.done ? 'done' : ''}"><span class="doc-name">${s.done ? '✓ ' : ''}${escape(s.name)}</span>
        <small class="${!s.done && s.until && s.until < today() ? 'late' : ''}">${date(s.until)}</small></li>`).join('')}</ul>` : ''}`
    const order = data.projects.slice().sort((a,b) => (a.status === 'done') - (b.status === 'done') || (a.end || '9').localeCompare(b.end || '9'))
    root.innerHTML = (admin ? editor(t('ახალი პროექტი','New project'),form()) : '') + (order.map(p => card(p,p.name,range(p.start,p.end),
      `<small>${p.status === 'done' ? t('დასრულებული','Finished') : p.stages.length ? t('ეტაპები','Stages')+' '+p.stages.filter(s => s.done).length+'/'+p.stages.length : t('მიმდინარე','In progress')}</small>`,
      admin ? form(p) : `<div class="work-view">${view(p)}</div>`)).join('')
      || nothing(admin ? t('პროექტები ჯერ არ არის.','There are no projects yet.') : t('თქვენთან დაკავშირებული პროექტი ჯერ არ არის.','You are not on any project yet.')))
    root.onclick = ({target}) => {
      if ('stage' in target.dataset) target.previousElementSibling.insertAdjacentHTML('beforeend',stageRow())
    }
    root.onsubmit = event => {
      event.preventDefault()
      const sent = event.target, item = data.projects.find(p => p.id === sent.dataset.project)
      if (missing(sent,'name')) return
      const stages = [...sent.querySelectorAll('.stage')].map(row => { const [done,name,until] = row.querySelectorAll('input'); return {name:name.value,until:until.value,done:done.checked} }).filter(s => s.name.trim())
      // Members who left the company are not listed in the form but stay on the project.
      const listed = new Set(staffOptions().map(([id]) => id))
      const members = [...(item?.members || []).filter(id => !listed.has(id) && data.employees.some(e => e.id === id)),...[...sent.querySelectorAll('.choice input:checked')].map(box => box.value)]
      ctx.change(event.submitter,{action:'staffProject',...update(item || {},{...values(sent),stages,members})},keep('projects',t('პროექტი შენახულია.','Project saved.')))
    }
  }

  function tasks() {
    const rank = admin ? ['reported','declined','new','returned','accepted','approved','cancelled'] : ['new','returned','accepted','reported','approved','declined','cancelled']
    const order = data.tasks.slice().sort((a,b) => rank.indexOf(a.status) - rank.indexOf(b.status) || a.due.localeCompare(b.due))
    const form = (task = {project:'',staff:'',title:'',text:'',start:'',due:'',pay:''}) => `<form class="work-form" data-do="save" novalidate>
      ${field(t('დავალება *','Task *'),'title',{value:task.title})}${field(t('რა უნდა გაკეთდეს','What has to be done'),'text',{value:task.text,max:3000,rows:4})}
      <div class="fields">${field(t('პროექტი *','Project *'),'project',{value:task.project,options:data.projects.filter(p => p.status === 'active' || p.id === task.project).map(p => [p.id,p.name])})}
      ${field(t('შემსრულებელი *','Employee *'),'staff',{value:task.staff,options:staffOptions(task.staff)})}
      ${field(t('დაწყება','Start'),'start',{type:'date',value:task.start})}${field(t('ვადა *','Deadline *'),'due',{type:'date',value:task.due})}
      ${field(t('ანაზღაურება ლარში, თუ აქვს','Pay in lari, if any'),'pay',{value:task.pay,max:10,hint:'150'})}</div>
      ${actions(`<button class="btn">${task.id ? t('შეცვლა','Change') : t('დავალების გაგზავნა','Send task')}</button>${task.id ? button(t('დავალების გაუქმება','Cancel the task'),'data-cancel',true) : ''}`)}
      ${task.id ? `<p class="hint">${t('შეცვლილ დავალებას თანამშრომელი თავიდან უპასუხებს.','The employee answers a changed task again.')}</p>` : ''}</form>`
    const report = task => task.report ? `<h3>${t('შესრულების რეპორტი','Report')}</h3>${lines(task.report)}${facts([[t('საათები','Hours'),task.hours],[t('გაიგზავნა','Sent'),task.reported && date(task.reported.slice(0,10))]])}` : ''
    const attached = (task, removable) => `<ul class="docs">${files(task).map(paper => paperRow(paper,removable ? button(t('წაშლა','Delete'),`data-file="${paper.id}"`,true) : '')).join('')}</ul>`
    const reason = (label, max = 1000) => field(label,'comment',{max,rows:2})
    const body = task => {
      const about = `${lines(task.text)}${facts([[t('პროექტი','Project'),project(task.project)],[t('შემსრულებელი','Employee'),admin && person(task.staff)],
        [t('ვადები','Dates'),range(task.start,task.due)],[t('ანაზღაურება','Pay'),task.pay && lari(task.pay)],[t('კომენტარი','Comment'),task.comment]])}`
      if (admin) return `<div class="work-view">${about}${report(task)}${task.report ? attached(task) : ''}
        ${task.status === 'reported' ? `<form data-do="review" novalidate>${reason(t('კომენტარი. დაბრუნებისას აუცილებელია','Comment. Required when you return the work'))}
          ${actions(`<button class="btn" value="approved">${t('დამტკიცება','Approve')}</button><button class="text-button" value="returned">${t('დაბრუნება შესასწორებლად','Return for correction')}</button>`)}
          ${task.pay ? `<p class="hint">${t('დამტკიცებისას თანხა მოსალოდნელ ანაზღაურებას დაემატება:','Approving adds this to the expected pay:')} ${lari(task.pay)}</p>` : ''}</form>` : ''}</div>
        ${['approved','reported','cancelled'].includes(task.status) ? '' : form(task)}`
      return `<div class="work-view">${about}
        ${task.status === 'new' ? `<form data-do="answer" novalidate>${reason(t('უარყოფის მიზეზი, თუ დავალებას არ იღებთ','Reason, if you decline'))}
          ${actions(`<button class="btn" value="accepted">${t('დავალების მიღება','Accept')}</button><button class="text-button" value="declined">${t('უარყოფა','Decline')}</button>`)}</form>` : ''}
        ${['accepted','returned'].includes(task.status) ? `<form data-do="report" novalidate><h3>${t('შესრულების რეპორტი','Report')}</h3>
          ${field(t('რა გაკეთდა *','What was done *'),'report',{value:task.report,max:3000,rows:4})}
          <div class="fields">${field(t('ნამუშევარი საათები','Hours worked'),'hours',{value:task.hours,max:5,hint:'8'})}</div>
          ${attached(task,true)}${fileField(t('ფოტოს ან ფაილის დამატება','Add a photo or file'),t('თითო 50 მბ-მდე.','Up to 50 MB each.'))}
          ${actions(`<button class="btn">${t('რეპორტის გაგზავნა','Send report')}</button>`)}</form>` : ['reported','approved'].includes(task.status) ? report(task)+attached(task) : ''}</div>`
    }
    const ready = admin && data.projects.length && staffOptions().length
    root.innerHTML = (admin ? ready ? editor(t('ახალი დავალება','New task'),form()) : nothing(t('დავალებისთვის ჯერ თანამშრომელი და პროექტი დაამატეთ.','Add an employee and a project first.')) : '')
      + (order.map(task => card(task,task.title,[admin && escape(person(task.staff)),escape(project(task.project)),t('ვადა','Due')+' '+date(task.due)].filter(Boolean).join(' · '),state(task),body(task))).join('')
      || (admin && !ready ? '' : nothing(t('დავალებები ჯერ არ არის.','There are no tasks yet.'))))
    const of = element => data.tasks.find(task => task.id === element.closest('[data-id]')?.dataset.id)
    root.onclick = ({target}) => {
      if ('cancel' in target.dataset && sure(target,t('ნამდვილად გაუქმდეს?','Really cancel?'))) ctx.change(target,{action:'staffTask',...update(of(target),{status:'cancelled'})},keep('tasks',t('დავალება გაუქმდა.','Task cancelled.')))
      if (target.dataset.file && sure(target)) ctx.change(target,{action:'staffDrop',file:target.dataset.file}, () => {
        data.employee.documents = data.employee.documents.filter(paper => paper.id !== target.dataset.file)
        target.closest('li').remove()
      })
    }
    root.onchange = async ({target}) => {
      if (target.type !== 'file') return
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
        keep('tasks',text)(result)
      })
      if (sent.dataset.do === 'save') return missing(sent,'title','project','staff','due') || go('staffTask',entered,t('დავალება გაიგზავნა.','Task sent.'))
      if (sent.dataset.do === 'report') return missing(sent,'report') || go('staffTaskReport',entered,t('რეპორტი გაიგზავნა.','Report sent.'))
      if (['declined','returned'].includes(status) && missing(sent,'comment')) return
      go(sent.dataset.do === 'answer' ? 'staffTaskAnswer' : 'staffTaskReview',{status,comment:entered.comment},
        {accepted:t('დავალება მიიღეთ.','Task accepted.'),declined:t('უარი გაიგზავნა.','Your answer was sent.'),approved:t('სამუშაო დამტკიცდა.','Work approved.'),returned:t('რეპორტი დაბრუნდა.','Report returned.')}[status])
    }
  }

  function calendar() {
    month ||= today().slice(0,7)
    const own = task => admin || task.staff === data.employee.id
    const entries = [
      ...data.projects.flatMap(p => p.stages.filter(s => s.until).map(s => ({from:s.until,to:s.until,title:s.name,note:p.name,type:'stage'}))),
      ...data.projects.filter(p => p.end).map(p => ({from:p.end,to:p.end,title:t('პროექტის ვადა','Project deadline'),note:p.name,type:'stage'})),
      ...[...data.tasks.filter(task => !['declined','cancelled'].includes(task.status)),...data.team].map(task => ({from:task.start || task.due,to:task.due,title:task.title,
        note:[project(task.project),!admin && own(task) ? '' : person(task.staff)].filter(Boolean).join(' · '),type:own(task) ? 'own' : 'team'}))
    ].sort((a,b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
    const names = en ? ['January','February','March','April','May','June','July','August','September','October','November','December']
      : ['იანვარი','თებერვალი','მარტი','აპრილი','მაისი','ივნისი','ივლისი','აგვისტო','სექტემბერი','ოქტომბერი','ნოემბერი','დეკემბერი']
    const week = en ? ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] : ['ორშ','სამ','ოთხ','ხუთ','პარ','შაბ','კვი']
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

  function materials() {
    const active = data.projects.filter(p => p.status === 'active').map(p => [p.id,p.name])
    const rank = admin ? ['requested','approved','received','declined'] : ['approved','requested','received','declined']
    const label = {approved:admin ? t('გაცემულია, დადასტურებას ელოდება','Issued, waiting for confirmation') : t('გაცემულია','Issued')}
    const body = m => `<div class="work-view">${facts([[t('რაოდენობა','Quantity'),m.amount],[t('პროექტი','Project'),project(m.project)],[t('საჭიროა','Needed by'),date(m.until)],
      [t('მოთხოვნის დღე','Requested on'),date(m.time.slice(0,10))],[t('მიღების დღე','Received on'),date(m.received.slice(0,10))],[t('კომენტარი','Comment'),m.comment]])}
      ${admin && m.status === 'requested' ? `<form data-do="review" novalidate>${field(t('კომენტარი. უარისას აუცილებელია','Comment. Required when you decline'),'comment',{max:1000,rows:2})}
        ${actions(`<button class="btn" value="approved">${t('გაცემის დადასტურება','Confirm issue')}</button><button class="text-button" value="declined">${t('უარი','Decline')}</button>`)}</form>` : ''}
      ${!admin && m.status === 'approved' ? actions(button(t('მასალა მივიღე','I received it'),'data-got')) : ''}</div>`
    root.innerHTML = (admin ? '' : active.length ? editor(t('მასალის მოთხოვნა','Request material'),`<form class="work-form" data-do="ask" novalidate>${field(t('რა მასალაა საჭირო *','What is needed *'),'text',{max:300})}
      <div class="fields">${field(t('რაოდენობა *','Quantity *'),'amount',{max:60,hint:t('მაგალითად 100 მეტრი','for example 100 metres')})}${field(t('პროექტი *','Project *'),'project',{options:active})}
      ${field(t('როდისთვის','Needed by'),'until',{type:'date'})}</div>${actions(`<button class="btn">${t('მოთხოვნის გაგზავნა','Send request')}</button>`)}</form>`)
      : nothing(t('მასალის მოთხოვნა შეგეძლებათ, როცა პროექტში ჩაგრთავენ.','You can request materials once you are on a project.')))
      + (data.materials.slice().sort((a,b) => rank.indexOf(a.status) - rank.indexOf(b.status) || b.time.localeCompare(a.time))
        .map(m => card(m,m.text,[admin && escape(person(m.staff)),escape(project(m.project)),escape(m.amount)].filter(Boolean).join(' · '),state(m,label[m.status]),body(m))).join('')
      || (admin || active.length ? nothing(t('მოთხოვნები ჯერ არ არის.','There are no requests yet.')) : ''))
    const of = element => data.materials.find(m => m.id === element.closest('[data-id]')?.dataset.id)
    root.onclick = ({target}) => {
      if ('got' in target.dataset) ctx.change(target,{action:'staffGot',...update(of(target),{})},keep('materials',t('მიღება დადასტურდა.','Receipt confirmed.')))
    }
    root.onsubmit = event => {
      event.preventDefault()
      const sent = event.target, status = event.submitter.value
      if (sent.dataset.do === 'ask') return missing(sent,'text','amount','project') || ctx.change(event.submitter,{action:'staffAsk',data:values(sent)},keep('materials',t('მოთხოვნა გაიგზავნა.','Request sent.')))
      if (status === 'declined' && missing(sent,'comment')) return
      ctx.change(event.submitter,{action:'staffMaterial',...update(of(sent),{status,comment:values(sent).comment})},keep('materials',status === 'approved' ? t('გაცემა დადასტურდა.','Issue confirmed.') : t('უარი გაიგზავნა.','Request declined.')))
    }
  }

  function pay() {
    const totals = list => {
      const year = today().slice(0,4)
      return `<div class="sums"><div><small>${t('მოსალოდნელი','Expected')}</small><b>${lari(sum(list.filter(p => p.status === 'expected')))}</b></div>
        <div><small>${t('აღებული','Received')}, ${year}</small><b>${lari(sum(list.filter(p => p.status === 'paid' && p.date.startsWith(year))))}</b></div></div>`
    }
    const rows = (list, extra = () => '') => `<ul class="docs">${list.map(p => `<li data-pay="${p.id}"><span class="doc-name"><b>${payKinds[p.kind]}</b>${p.note ? `<span>${escape(p.note)}</span>` : ''}
      <small>${date(p.date)}${admin ? ' · '+states[p.status] : ''}</small></span><strong>${lari(p.amount)}</strong>${extra(p)}</li>`).join('')}</ul>`
    const newest = (a, b) => b.date.localeCompare(a.date)
    if (!admin) {
      const expected = data.pay.filter(p => p.status === 'expected').sort((a,b) => a.date.localeCompare(b.date)), paid = data.pay.filter(p => p.status === 'paid').sort(newest)
      root.innerHTML = `<div class="ready">${totals(data.pay)}</div>
        <div class="ready papers"><h3>${t('მოსალოდნელი ხელფასი და ბონუსები','Expected pay and bonuses')}</h3>${expected.length ? rows(expected) : `<p>${t('მოსალოდნელი თანხა ჯერ არ არის.','Nothing is expected yet.')}</p>`}</div>
        <div class="ready papers"><h3>${t('აღებული ხელფასი და ბონუსები','Received pay and bonuses')}</h3>${paid.length ? rows(paid) : `<p>${t('აღებული თანხა ჯერ არ არის.','Nothing has been received yet.')}</p>`}</div>`
      return
    }
    const staff = staffOptions(), ids = [...new Set([...staff.map(([id]) => id),...data.pay.map(p => p.staff)])]
    root.innerHTML = (staff.length ? editor(t('თანხის დამატება','Add a payment'),`<form class="work-form" novalidate><div class="fields">
      ${field(t('თანამშრომელი *','Employee *'),'staff',{options:staff})}${field(t('ტიპი','Type'),'kind',{options:Object.entries(payKinds).slice(0,2)})}
      ${field(t('ხელზე ასაღები თანხა ლარში *','Net amount in lari *'),'amount',{max:10,hint:'1500'})}${field(t('თარიღი *','Date *'),'date',{type:'date',value:today()})}
      ${field(t('სტატუსი','Status'),'status',{options:['expected','paid'].map(id => [id,states[id]])})}${field(t('შენიშვნა','Note'),'note',{max:200,hint:t('მაგალითად იანვრის ხელფასი','for example January salary')})}</div>
      ${actions(`<button class="btn">${t('დამატება','Add')}</button>`)}</form>`) : nothing(t('ჯერ დაამატეთ თანამშრომელი.','Add an employee first.')))
      + ids.map(id => {
        const list = data.pay.filter(p => p.staff === id).sort((a,b) => (a.status === 'paid') - (b.status === 'paid') || newest(a,b))
        return card({id},person(id),'',`<small>${t('მოსალოდნელი','Expected')} ${lari(sum(list.filter(p => p.status === 'expected')))}</small>`,`<div class="work-view papers">${totals(list)}
          ${rows(list,p => (p.status === 'expected' ? button(t('გაცემულად მონიშვნა','Mark as paid'),'data-paid',true) : '')+button(t('წაშლა','Delete'),'data-erase',true))}</div>`)
      }).join('')
    const send = (target, change, text) => {
      const p = data.pay.find(item => item.id === target.closest('[data-pay]').dataset.pay)
      ctx.change(target,{action:'staffPay',...update(p,change(p))},keep('pay',text))
    }
    root.onclick = ({target}) => {
      if ('paid' in target.dataset) send(target,({staff,kind,amount,note}) => ({staff,kind,amount,note,date:today(),status:'paid'}),t('თანხა გაცემულად მოინიშნა.','Marked as paid.'))
      if ('erase' in target.dataset && sure(target)) send(target,() => ({status:'deleted'}),t('ჩანაწერი წაიშალა.','Entry deleted.'))
    }
    root.onsubmit = event => {
      event.preventDefault()
      if (!missing(event.target,'staff','amount','date')) ctx.change(event.submitter,{action:'staffPay',data:values(event.target)},keep('pay',t('თანხა დაემატა.','Payment added.')))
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
