// Employees: the administrator's cards and documents, and each employee's own page.
// The server checks the role and the confirmed device on every request.
import {api, send, texts, escape, megabytes, day, formats, maxSize} from './documents.js'
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const kinds = {
  contract:t('ხელშეკრულება','Contract'), annex:t('ხელშეკრულების დანართი','Contract annex'), order:t('ბრძანება','Order'),
  identity:t('პირადობის დოკუმენტი','Identity document'), certificate:t('სერტიფიკატი','Certificate'),
  safety:t('უსაფრთხოების ინსტრუქტაჟი','Safety briefing'), other:t('სხვა','Other')
}
const problems = {...texts,
  size:t('ფაილი 50 მბ-ზე დიდია.','The file is larger than 50 MB.'),
  full:t('ადგილი აღარ არის.','There is no space left.'),
  limit:t('მოწვევა ახლახან გაიგზავნა ან დღის ლიმიტი ამოიწურა. სცადეთ მოგვიანებით.','The invitation was just sent, or the daily limit is reached. Try again later.'),
  exists:t('ამ ელფოსტით თანამშრომელი უკვე დამატებულია.','An employee with this email already exists.'),
  invalid:t('შეამოწმეთ შეყვანილი მონაცემები.','Check your details.'),
  phone:t('შეამოწმეთ მობილურის ნომერი.','Check the mobile number.'),
  stale:t('ბარათი სხვა ფანჯარაში შეიცვალა. განაახლეთ გვერდი.','This card was changed in another window. Reload the page.'),
  admin:t('ამ გვერდზე წვდომა აღარ გაქვთ.','You no longer have access to this page.')
}
let employees = null, generation = 0, sending = false
export function forgetStaff() {
  generation++
  employees = null
  sending = false
}
addEventListener('beforeunload', event => { if (sending) event.preventDefault() })

const date = text => text ? text.split('-').reverse().join('.') : ''
// A validity date is over after its last day, and worth a warning a month before.
function validity(until) {
  if (!until) return ''
  const left = (Date.parse(until) - Date.parse(new Date().toLocaleDateString('sv'))) / 86400000
  return `<small class="${left < 0 ? 'late' : left <= 30 ? 'soon' : ''}">${left < 0 ? t('ვადა გაუვიდა','Expired') : t('მოქმედებს','Valid until')} ${date(until)}${left >= 0 && !en ? '-მდე' : ''}</small>`
}
const paperRow = (paper, extra = '') => `<li><span class="doc-name"><b>${kinds[paper.kind] || kinds.other}</b>
  <a href="/api/documents?staff=${escape(paper.id)}" download>${escape(paper.name)}</a>
  <small>${megabytes(paper.size)} · ${day(paper.time)}</small>${validity(paper.until)}</span>${extra}</li>`

// Loads a list. A device that has not been confirmed yet gets the code form first.
function load(action, page, {render, request, message, signedOut, user}, title) {
  const mine = generation
  render(`<h2>${title}</h2><div id="staff"></div>`)
  const root = document.getElementById('staff')
  message(t('დაელოდეთ…','Please wait…'))
  api({action}).then(data => {
    if (mine !== generation || !root.isConnected) return
    message()
    page(root,data)
  }, error => {
    if (mine !== generation || !root.isConnected) return
    if (error.message === 'session') return signedOut()
    if (error.message !== 'confirm') return message(problems[error.message] || problems.unavailable,true)
    message()
    const again = () => load(action,page,{render,request,message,signedOut,user},title)
    root.innerHTML = `<div class="ready"><h3>${t('დაადასტურეთ მოწყობილობა','Confirm this device')}</h3>
      <p>${t('აქ პირადი დოკუმენტები ინახება, ამიტომ ახალ მოწყობილობაზე ერთხელ კოდს გთხოვთ. კოდს გავგზავნით მისამართზე','Personal documents are kept here, so each new device needs a code once. We will send it to')} <b>${escape(user.email)}</b></p>
      <button class="btn" id="staff-code">${t('კოდის მიღება','Send code')}</button></div>`
    document.getElementById('staff-code').onclick = () => request('staffCode',{email:user.email,lang:en ? 'en' : 'ka'}, () => {
      if (!root.isConnected) return
      root.innerHTML = `<div class="ready"><h3>${t('შეიყვანეთ კოდი','Enter the code')}</h3>
        <p>${t('კოდი გავგზავნეთ მისამართზე','We sent a code to')} <b>${escape(user.email)}</b>. ${t('ის 10 წუთი მოქმედებს.','It expires in 10 minutes.')}</p>
        <form><label>${t('ექვსნიშნა კოდი','Six-digit code')}<input id="otp" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" maxlength="6" required></label>
        <button class="btn">${t('დადასტურება','Confirm')}</button></form>
        <button class="text-button" id="staff-again">${t('სხვა კოდის მიღება','Get another code')}</button></div>`
      document.getElementById('otp').focus()
      document.getElementById('staff-again').onclick = again
      root.querySelector('form').onsubmit = event => {
        event.preventDefault()
        request('staffVerify',{email:user.email,code:document.getElementById('otp').value},again)
      }
    })
  })
}

export function workPage(render, request, message, signedOut, user) {
  load('staffMe', (root, {employee}) => {
    const papers = employee.documents.slice().reverse()
    root.innerHTML = `<div class="ready"><h3>${escape(employee.name)}</h3>
      <dl class="staff-facts">${[[t('პოზიცია','Position'),employee.position],[t('მობილური','Mobile'),employee.phone],
        [t('ელფოსტა','Email'),employee.email],[t('მუშაობის დაწყება','Start date'),date(employee.started)]]
        .filter(([,value]) => value).map(([name,value]) => `<dt>${name}</dt><dd>${escape(value)}</dd>`).join('')}</dl></div>
      <div class="ready papers"><h3>${t('ჩემი სამუშაო დოკუმენტები','My work documents')}</h3>
      ${papers.length ? `<ul class="docs">${papers.map(paper => paperRow(paper)).join('')}</ul>` : `<p>${t('დოკუმენტები ჯერ არ არის.','There are no documents yet.')}</p>`}</div>`
  }, {render,request,message,signedOut,user}, t('ჩემი სამუშაო','My work'))
}

export function staffPage(render, request, message, signedOut, user) {
  load('staffAll', (root, data) => {
    employees = data.employees
    draw(root)
  }, {render,request,message,signedOut,user}, t('თანამშრომლები','Employees'))

  function draw(root) {
    root.innerHTML = `<div class="ready"><p>${t('დაამატეთ თანამშრომელი, ატვირთეთ მისი დოკუმენტები და გაუგზავნეთ მოწვევა. თითოეული მხოლოდ საკუთარ ბარათსა და დოკუმენტებს ხედავს.','Add an employee, upload their documents and send an invitation. Each employee sees only their own card and documents.')}</p>
      <button class="btn" id="staff-add">+ ${t('ახალი თანამშრომელი','New employee')}</button></div><div id="staff-list"></div>`
    const list = document.getElementById('staff-list')
    const empty = document.createElement('p')
    empty.className = 'used'
    empty.textContent = t('თანამშრომლები ჯერ არ არის დამატებული.','No employees have been added yet.')
    list.append(empty)
    const count = () => { empty.hidden = employees.length > 0 }
    const order = employees.slice().sort((a,b) => (a.status === 'ended') - (b.status === 'ended') || a.name.localeCompare(b.name,'ka'))
    for (const employee of order) list.append(card(employee))
    count()
    document.getElementById('staff-add').onclick = () => {
      const unsaved = list.querySelector('[data-new]')
      const row = unsaved || card({id:'',name:'',email:'',phone:'',position:'',started:'',status:'active',documents:[]})
      if (!unsaved) list.prepend(row)
      row.open = true
      row.querySelector('input').focus()
    }

    // Requests from one card at a time; the answer updates only that card.
    async function change(button, body, done) {
      const mine = generation
      button.disabled = true
      message(t('დაელოდეთ…','Please wait…'))
      try {
        const result = await api({account:user.id,...body})
        if (mine !== generation) return
        message()
        done(result)
      } catch (error) {
        if (mine !== generation) return
        if (error.message === 'session') signedOut()
        else message(problems[error.message] || problems.unavailable,true)
      } finally {
        button.disabled = false
      }
    }
    // The first press asks, the second one deletes.
    function sure(button) {
      if (button.dataset.sure) return true
      const label = button.textContent
      button.dataset.sure = 'yes'
      button.textContent = t('ნამდვილად წაიშალოს?','Delete for good?')
      setTimeout(() => { delete button.dataset.sure; button.textContent = label },4000)
    }

    function card(employee) {
      const row = document.createElement('details')
      row.className = 'project employee'
      const fill = () => {
        const saved = !!employee.id, ended = employee.status === 'ended'
        row.toggleAttribute('data-new',!saved)
        const state = !saved ? '' : ended ? t('აღარ მუშაობს','Employment ended') : employee.registered ? t('დარეგისტრირებულია','Registered')
          : employee.invited ? t('მოწვეულია','Invited')+' '+day(employee.invited) : t('არ არის მოწვეული','Not invited yet')
        row.innerHTML = `<summary><span>${escape(employee.name) || t('ახალი თანამშრომელი','New employee')}
            <small class="contact">${escape(employee.position)}</small></span><small>${state}</small></summary>
          <form class="staff-form" novalidate><div class="fields">
            <label>${t('სახელი და გვარი *','Full name *')}<input name="name" maxlength="80" autocomplete="off"></label>
            <label>${t('ელფოსტა *','Email *')}<input name="email" type="email" maxlength="254" autocomplete="off"></label>
            <label>${t('მობილური','Mobile')}<input name="phone" type="tel" maxlength="24" placeholder="5XX XX XX XX" autocomplete="off"></label>
            <label>${t('პოზიცია','Position')}<input name="position" maxlength="80" autocomplete="off"></label>
            <label>${t('მუშაობის დაწყება','Start date')}<input name="started" type="date"></label>
            <label>${t('სტატუსი','Status')}<select name="status"><option value="active">${t('მუშაობს','Working')}</option><option value="ended">${t('აღარ მუშაობს','Employment ended')}</option></select></label></div>
            <div class="note-actions"><button class="btn">${t('ბარათის შენახვა','Save card')}</button>
            ${saved && !ended && !employee.registered ? `<button type="button" class="text-button" data-invite>${employee.invited ? t('მოწვევის ხელახლა გაგზავნა','Send the invitation again') : t('მოწვევის გაგზავნა','Send invitation')}</button>` : ''}
            ${saved ? '' : `<button type="button" class="text-button" data-cancel>${t('გაუქმება','Cancel')}</button>`}</div></form>
          ${saved ? `<h3>${t('დოკუმენტები','Documents')}</h3><ul class="docs"></ul>
          <form class="paper-form" novalidate><div class="fields">
            <label>${t('დოკუმენტის ტიპი','Document type')}<select name="kind">${Object.entries(kinds).map(([id,label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
            <label>${t('მოქმედების ბოლო დღე, თუ აქვს','Last day of validity, if any')}<input name="until" type="date"></label></div>
            <label class="drop"><input type="file" accept="${formats.map(f => '.'+f).join(',')}"><b>${t('აირჩიეთ ფაილი','Choose a file')}</b><span>${t('ფაილი 50 მბ-მდე. არჩევისთანავე აიტვირთება.','Up to 50 MB. It is uploaded as soon as you choose it.')}</span></label></form>
          ${ended ? `<div class="project-actions"><button class="text-button remove" data-delete>${t('ბარათისა და დოკუმენტების წაშლა','Delete card and documents')}</button></div>` : ''}` : ''}`
        const form = row.querySelector('form')
        for (const name of ['name','email','phone','position','started','status']) form.elements[name].value = employee[name]
        form.oninput = event => event.target.removeAttribute('aria-invalid')
        form.onsubmit = event => {
          event.preventDefault()
          const fields = form.elements
          const wrong = [fields.name,fields.email].filter(field => !field.value.trim() || !field.checkValidity())
          wrong.forEach(field => field.setAttribute('aria-invalid','true'))
          if (wrong.length) {
            wrong[0].focus()
            return message(t('შეავსეთ სახელი და სწორი ელფოსტა.','Enter a name and a valid email.'),true)
          }
          const sent = Object.fromEntries(['name','email','phone','position','started','status'].map(name => [name,fields[name].value]))
          change(event.submitter,{action:'staffSave',...employee.id ? {staff:employee.id,updated:employee.updated} : {},...sent}, result => {
            // A new address may belong to a registered account, which only a fresh list can tell.
            if (result.employee.email !== employee.email) employee.registered = false
            if (!employee.id) employees.push(employee)
            Object.assign(employee,result.employee)
            fill()
            count()
            message(t('ბარათი შენახულია.','Card saved.'))
          })
        }
        row.querySelector('[data-cancel]')?.addEventListener('click',() => row.remove())
        row.querySelector('[data-invite]')?.addEventListener('click',({target}) => change(target,{action:'staffInvite',staff:employee.id}, result => {
          employee.invited = result.invited
          fill()
          message(t('მოწვევა გაიგზავნა.','Invitation sent.'))
        }))
        row.querySelector('[data-delete]')?.addEventListener('click',({target}) => {
          if (sure(target)) change(target,{action:'staffDelete',staff:employee.id}, () => {
            employees = employees.filter(e => e !== employee)
            row.remove()
            count()
            message(t('ბარათი წაიშალა.','Card deleted.'))
          })
        })
        if (saved) papers()
      }

      function papers() {
        const docs = row.querySelector('.docs'), form = row.querySelector('.paper-form'), input = form.querySelector('[type=file]')
        const show = () => {
          docs.innerHTML = employee.documents.slice().reverse().map(paper => paperRow(paper,`<button class="text-button remove" data-file="${escape(paper.id)}">${t('წაშლა','Delete')}</button>`)).join('')
        }
        show()
        docs.onclick = ({target}) => {
          const id = target.dataset.file
          if (id && sure(target)) change(target,{action:'staffDrop',file:id}, () => {
            employee.documents = employee.documents.filter(paper => paper.id !== id)
            show()
          })
        }
        form.onsubmit = event => event.preventDefault()
        input.onchange = async () => {
          const file = input.files[0]
          if (!file) return
          const problem = !formats.includes(file.name.toLowerCase().split('.').pop()) ? problems.type : file.size > maxSize ? problems.size : !file.size ? problems.unavailable : ''
          if (problem) {
            input.value = ''
            return message(problem,true)
          }
          const mine = generation
          const item = {file,share:0,key:'up-'+crypto.randomUUID()}
          docs.insertAdjacentHTML('afterbegin',`<li><span class="doc-name">${escape(file.name)}<progress id="${item.key}" max="1" value="0" aria-label="${t('იტვირთება','Uploading')}"></progress></span></li>`)
          input.disabled = true
          sending = true
          message()
          try {
            const paper = await send(item,user.id,{action:'staffStart',staff:employee.id,kind:form.elements.kind.value,until:form.elements.until.value})
            if (mine !== generation) return
            employee.documents.push(paper)
            form.elements.until.value = ''
            message(t('დოკუმენტი აიტვირთა.','Document uploaded.'))
          } catch (error) {
            if (mine !== generation) return
            if (item.id) api({action:'staffDrop',account:user.id,file:item.id}).catch(() => {})
            if (error.message === 'session') return signedOut()
            message(problems[error.message] || problems.unavailable,true)
          } finally {
            if (mine === generation) sending = false
            input.disabled = false
            input.value = ''
          }
          show()
        }
      }
      fill()
      return row
    }
  }
}
