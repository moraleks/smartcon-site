// Employee cards and documents for the administrator, and what the other work pages share.
import {api, send, texts, escape, megabytes, day, formats, maxSize} from './documents.js'
const en = document.documentElement.lang === 'en'
export const t = (ka, english) => en ? english : ka
export const kinds = {
  contract:t('ხელშეკრულება','Contract'), annex:t('ხელშეკრულების დანართი','Contract annex'), order:t('ბრძანება','Order'),
  identity:t('პირადობის დოკუმენტი','Identity document'), certificate:t('სერტიფიკატი','Certificate'),
  safety:t('უსაფრთხოების ინსტრუქტაჟი','Safety briefing'), leave:t('შვებულება','Leave'),
  bulletin:t('ბიულეტენი','Bulletin'), report:t('ანგარიშის ფაილი','Report file'), brief:t('დავალების ფაილი','Task file'), other:t('სხვა','Other')
}
export const problems = {...texts,
  size:t('ფაილი 50 მბ-ზე დიდია.','The file is larger than 50 MB.'),
  full:t('ადგილი აღარ არის.','There is no space left.'),
  limit:t('მოწვევა ახლახან გაიგზავნა ან დღის ლიმიტი ამოიწურა. სცადეთ მოგვიანებით.','The invitation was just sent, or the daily limit is reached. Try again later.'),
  exists:t('ამ ელფოსტით თანამშრომელი უკვე დამატებულია.','An employee with this email already exists.'),
  invalid:t('შეამოწმეთ შეყვანილი მონაცემები.','Check your details.'),
  phone:t('შეამოწმეთ მობილურის ნომერი.','Check the mobile number.'),
  stale:t('ბარათი სხვა ფანჯარაში შეიცვალა. განაახლეთ გვერდი.','This card was changed in another window. Reload the page.'),
  admin:t('ამ გვერდზე წვდომა აღარ გაქვთ.','You no longer have access to this page.')
}
let generation = 0, sending = 0
export function forgetStaff() {
  generation++
  sending = 0
}
addEventListener('beforeunload', event => { if (sending) event.preventDefault() })

export const date = text => text ? text.split('-').reverse().join('.') : ''
// A validity date is over after its last day, and worth a warning a month before.
function validity(until) {
  if (!until) return ''
  const left = (Date.parse(until) - Date.parse(new Date().toLocaleDateString('sv'))) / 86400000
  return `<small class="${left < 0 ? 'late' : left <= 30 ? 'soon' : ''}">${left < 0 ? t('ვადა გაუვიდა','Expired') : t('მოქმედებს','Valid until')} ${date(until)}${left >= 0 && !en ? '-მდე' : ''}</small>`
}
export const paperRow = (paper, extra = '') => `<li><span class="doc-name"><b>${kinds[paper.kind] || kinds.other}</b>
  <a href="/api/documents?staff=${escape(paper.id)}" download>${escape(paper.name)}</a>
  <small>${megabytes(paper.size)} · ${day(paper.time)}</small>${validity(paper.until)}</span>${extra}</li>`

// What every work page needs to send changes. ctx: user, message, signedOut
export const connect = ({user, message, signedOut}) => async (button, body, done) => {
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
export function sure(button, question = t('ნამდვილად წაიშალოს?','Delete for good?')) {
  if (button.dataset.sure) return true
  const label = button.textContent
  button.dataset.sure = 'yes'
  button.textContent = question
  setTimeout(() => { delete button.dataset.sure; button.textContent = label },4000)
}

// Uploads one chosen file. The row with the progress bar is added to list and removed at the end.
export const wrongFile = file => !formats.includes(file.name.toLowerCase().split('.').pop()) ? problems.type : file.size > maxSize ? problems.size : !file.size ? problems.unavailable : ''
export async function sendPaper(input, list, ctx, target) {
  const file = input.files[0]
  if (!file) return
  input.disabled = true
  const paper = await sendFile(file,list,ctx,target)
  input.disabled = false
  input.value = ''
  return paper
}
export async function sendFile(file, list, {user, message, signedOut}, target) {
  const problem = wrongFile(file)
  if (problem) return void message(problem,true)
  const mine = generation
  const item = {file,share:0,key:'up-'+crypto.randomUUID()}
  const row = document.createElement('li')
  row.innerHTML = `<span class="doc-name">${escape(file.name)}<progress id="${item.key}" max="1" value="0" aria-label="${t('იტვირთება','Uploading')}"></progress></span>`
  list.prepend(row)
  sending++
  message()
  try {
    const paper = await send(item,user.id,{action:'staffStart',until:'',...target})
    if (mine !== generation) return
    message(t('დოკუმენტი აიტვირთა.','Document uploaded.'))
    return paper
  } catch (error) {
    if (mine !== generation) return
    if (item.id) api({action:'staffDrop',account:user.id,file:item.id}).catch(() => {})
    if (error.message === 'session') return signedOut()
    message(problems[error.message] || problems.unavailable,true)
  } finally {
    if (mine === generation) sending--
    row.remove()
  }
}
export const fileField = (label, note, many) => `<label class="drop"><input type="file" ${many ? 'multiple' : ''} accept="${formats.map(f => '.'+f).join(',')}"><b>${label}</b><span>${note}</span></label>`

// The administrator's list of documents with an upload form: for one employee, or for the whole company.
export const paperForm = `<ul class="docs"></ul><form class="paper-form" novalidate><div class="fields">
    <label>${t('დოკუმენტის ტიპი','Document type')}<select name="kind">${Object.entries(kinds).filter(([id]) => !['report','brief'].includes(id)).map(([id,label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
    <label>${t('მოქმედების ბოლო დღე, თუ აქვს','Last day of validity, if any')}<input name="until" type="date"></label></div>
    ${fileField(t('აირჩიეთ ფაილი','Choose a file'),t('ფაილი 50 მბ-მდე. არჩევისთანავე აიტვირთება.','Up to 50 MB. It is uploaded as soon as you choose it.'))}</form>`
export function paperBox(root, ctx, documents, target) {
  const docs = root.querySelector('.docs'), form = root.querySelector('.paper-form'), input = form.querySelector('[type=file]')
  const show = () => {
    docs.innerHTML = documents.filter(paper => paper.kind !== 'report').reverse().map(paper => paperRow(paper,`<button class="text-button remove" data-file="${escape(paper.id)}">${t('წაშლა','Delete')}</button>`)).join('')
  }
  show()
  docs.onclick = ({target:button}) => {
    const id = button.dataset.file
    if (id && sure(button)) ctx.change(button,{action:'staffDrop',file:id}, () => {
      documents.splice(documents.findIndex(paper => paper.id === id),1)
      show()
    })
  }
  form.onsubmit = event => event.preventDefault()
  input.onchange = async () => {
    const paper = await sendPaper(input,docs,ctx,{...target,kind:form.elements.kind.value,until:form.elements.until.value})
    if (!paper) return
    documents.push(paper)
    form.elements.until.value = ''
    show()
  }
}

// ctx: data, user, message, signedOut
export function peoplePage(root, ctx) {
  const {employees} = ctx.data, {message, change} = ctx
  root.innerHTML = `<div class="ready"><p>${t('თანამშრომელი თვითონ რეგისტრირდება ამ ქვედომენზე, თქვენ კი მოთხოვნას აქ ადასტურებთ. ბარათის წინასწარ დამატებაც შეგიძლიათ.','Employees register themselves at this address and you approve them here. You can also add a card in advance.')}</p>
    <button class="btn" id="staff-add">+ ${t('ახალი თანამშრომელი','New employee')}</button></div><div id="staff-list"></div>`
  const list = document.getElementById('staff-list')
  const empty = document.createElement('p')
  empty.className = 'used'
  empty.textContent = t('თანამშრომლები ჯერ არ არის დამატებული.','No employees have been added yet.')
  list.append(empty)
  const count = () => { empty.hidden = employees.length > 0 }
  const order = employees.slice().sort((a,b) => !!b.application - !!a.application || (a.status === 'declined') - (b.status === 'declined') || (a.status === 'ended') - (b.status === 'ended') || a.name.localeCompare(b.name,'ka'))
  for (const employee of order) list.append(card(employee))
  count()
  document.getElementById('staff-add').onclick = () => {
    const unsaved = list.querySelector('[data-new]')
    const row = unsaved || card({id:'',name:'',email:'',phone:'',position:'',started:'',status:'active',contract:'',home:'',role:'',reports:null,titles:false,documents:[]})
    if (!unsaved) list.prepend(row)
    row.open = true
    row.querySelector('input').focus()
  }

  // What the employee entered at registration, next to what the card already says.
  function application({application:sent,name,phone,contract,home,email,status}) {
    const row = (label, value, known) => `<dt>${label}</dt><dd>${escape(value)}${status !== 'pending' && known && known !== value ? `<small class="late">${t('ბარათში წერია','The card says')}: ${escape(known)}</small>` : ''}</dd>`
    return `<div class="application"><h3>${t('რეგისტრაციის მოთხოვნა','Registration request')}</h3><dl class="staff-facts">
      ${row(t('სახელი და გვარი','Full name'),sent.name,name)}${row(t('ელფოსტა','Email'),email)}${row(t('მობილური','Mobile'),sent.phone,phone)}
      ${row(t('ხელშეკრულების ნომერი','Contract number'),sent.contract,contract)}${row(t('საცხოვრებელი მისამართი','Home address'),sent.home,home)}</dl>
      <div class="note-actions"><button class="btn" data-decide="staffApprove">${t('რეგისტრაციის დადასტურება','Approve')}</button>
      <button class="text-button remove" data-decide="staffDecline">${t('უარყოფა','Decline')}</button></div></div>`
  }

  function card(employee) {
    const row = document.createElement('details')
    row.className = 'project employee'
    const fill = () => {
      const saved = !!employee.id, outside = ['pending','declined'].includes(employee.status), ended = employee.status === 'ended'
      const others = employees.filter(e => e.id && e.id !== employee.id && (e.status === 'active' || employee.reports?.includes(e.id)))
      row.toggleAttribute('data-new',!saved)
      const state = !saved ? '' : employee.application ? t('ელოდება დადასტურებას','Waiting for approval') : employee.status === 'declined' ? t('უარყოფილია','Declined') : ended ? t('აღარ მუშაობს','Employment ended') : employee.registered ? t('დარეგისტრირებულია','Registered')
        : employee.invited ? t('მოწვეულია','Invited')+' '+day(employee.invited) : t('არ არის მოწვეული','Not invited yet')
      row.innerHTML = `<summary><span>${escape(employee.name) || t('ახალი თანამშრომელი','New employee')}
          <small class="contact">${escape(employee.position)}</small></span><small class="${employee.application ? 'state new' : ''}">${state}</small></summary>
        ${employee.application ? application(employee) : ''}
        ${outside ? '' : `<form class="staff-form" novalidate><div class="fields">
          <label>${t('სახელი და გვარი *','Full name *')}<input name="name" maxlength="80" autocomplete="off"></label>
          <label>${t('ელფოსტა *','Email *')}<input name="email" type="email" maxlength="254" autocomplete="off"></label>
          <label>${t('მობილური','Mobile')}<input name="phone" type="tel" maxlength="24" placeholder="5XX XX XX XX" autocomplete="off"></label>
          <label>${t('თანამდებობა','Position')}<input name="position" maxlength="80" autocomplete="off"></label>
          <label>${t('მუშაობის დაწყება','Start date')}<input name="started" type="date"></label>
          <label>${t('ხელშეკრულების ნომერი','Contract number')}<input name="contract" maxlength="40" autocomplete="off"></label>
          <label>${t('საცხოვრებელი მისამართი','Home address')}<input name="home" maxlength="200" autocomplete="off"></label>
          <label>${t('ფუნქცია','Role')}<select name="role"><option value="">${t('თანამშრომელი','Employee')}</option><option value="accountant">${t('ბუღალტერი: ყველას ხელფასები','Accountant: everybody\'s pay')}</option><option value="supplier">${t('მომმარაგებელი: საყიდელი მასალები','Supplier: materials to buy')}</option></select></label>
          <label>${t('სტატუსი','Status')}<select name="status"><option value="active">${t('მუშაობს','Working')}</option><option value="ended">${t('აღარ მუშაობს','Employment ended')}</option></select></label></div>
          <fieldset class="rights"><legend>${t('უფლებები','Rights')}</legend>
          <label class="choice"><input type="checkbox" data-right="manager" ${employee.reports ? 'checked' : ''}><span>${t('ზემდგომია: დავალებებს წერს მასზე მიმაგრებულ თანამშრომლებს','Manager: gives tasks to the employees chosen below')}</span></label>
          <div class="reports" ${employee.reports ? '' : 'hidden'}><p>${t('ვინ ექვემდებარება','Who works under them')}</p>${others.map(e => `<label class="choice"><input type="checkbox" value="${e.id}" ${employee.reports?.includes(e.id) ? 'checked' : ''}><span>${escape(e.name)}${e.position ? `<small>${escape(e.position)}</small>` : ''}</span></label>`).join('')
            || `<p class="hint">${t('სხვა თანამშრომელი ჯერ არ არის.','There are no other employees yet.')}</p>`}</div>
          <label class="choice"><input type="checkbox" data-right="titles" ${employee.titles ? 'checked' : ''}><span>${t('სხვა თანამშრომლებს თანამდებობას ანიჭებს','Sets the positions of other employees')}</span></label></fieldset>
          <div class="note-actions"><button class="btn">${t('ბარათის შენახვა','Save card')}</button>
          ${saved && !ended ? `<button type="button" class="text-button" data-view>${t('გვერდის დათვალიერება','Look at the pages')}</button>` : ''}
          ${saved && !ended && !employee.registered && !employee.application ? `<button type="button" class="text-button" data-invite>${employee.invited ? t('მოწვევის ხელახლა გაგზავნა','Send the invitation again') : t('მოწვევის გაგზავნა','Send invitation')}</button>` : ''}
          ${saved ? '' : `<button type="button" class="text-button" data-cancel>${t('გაუქმება','Cancel')}</button>`}</div></form>`}
        ${saved && !outside ? `<h3>${t('დოკუმენტები','Documents')}</h3>${paperForm}` : ''}
        ${ended || (outside && !employee.application) ? `<div class="project-actions"><button class="text-button remove" data-delete>${outside ? t('ჩანაწერის წაშლა','Delete entry') : t('ბარათისა და დოკუმენტების წაშლა','Delete card and documents')}</button></div>` : ''}`
      for (const button of row.querySelectorAll('[data-decide]')) button.onclick = () => {
        const approve = button.dataset.decide === 'staffApprove'
        if (!approve && !sure(button,t('ნამდვილად უარყოთ?','Really decline?'))) return
        change(button,{action:button.dataset.decide,staff:employee.id,updated:employee.updated}, result => {
          Object.assign(employee,result.employee)
          fill()
          message(approve ? t('რეგისტრაცია დადასტურდა. ბარათში შეავსეთ თანამდებობა და მუშაობის დაწყების დღე.','Registration approved. Fill in the position and start date on the card.') : t('რეგისტრაცია უარყოფილია.','Registration declined.'))
        })
      }
      const form = row.querySelector('.staff-form')
      if (form) for (const name of ['name','email','phone','position','started','contract','home','role','status']) form.elements[name].value = employee[name]
      if (form) form.oninput = event => {
        event.target.removeAttribute('aria-invalid')
        if (event.target.dataset.right === 'manager') form.querySelector('.reports').hidden = !event.target.checked
      }
      if (form) form.onsubmit = event => {
        event.preventDefault()
        const fields = form.elements
        const wrong = [fields.name,fields.email].filter(field => !field.value.trim() || !field.checkValidity())
        wrong.forEach(field => field.setAttribute('aria-invalid','true'))
        if (wrong.length) {
          wrong[0].focus()
          return message(t('შეავსეთ სახელი და სწორი ელფოსტა.','Enter a name and a valid email.'),true)
        }
        const sent = Object.fromEntries(['name','email','phone','position','started','contract','home','role','status'].map(name => [name,fields[name].value]))
        sent.reports = form.querySelector('[data-right=manager]').checked ? [...form.querySelectorAll('.reports input:checked')].map(box => box.value) : null
        sent.titles = form.querySelector('[data-right=titles]').checked
        change(event.submitter,{action:'staffSave',...employee.id ? {staff:employee.id,updated:employee.updated} : {},...sent}, result => {
          if (!employee.id) employees.push(employee)
          Object.assign(employee,result.employee)
          fill()
          count()
          message(t('ბარათი შენახულია.','Card saved.'))
        })
      }
      row.querySelector('[data-view]')?.addEventListener('click',() => ctx.view({id:employee.id,name:employee.name,role:employee.rights}))
      row.querySelector('[data-cancel]')?.addEventListener('click',() => row.remove())
      row.querySelector('[data-invite]')?.addEventListener('click',({target}) => change(target,{action:'staffInvite',staff:employee.id}, result => {
        employee.invited = result.invited
        fill()
        message(t('მოწვევა გაიგზავნა.','Invitation sent.'))
      }))
      row.querySelector('[data-delete]')?.addEventListener('click',({target}) => {
        if (sure(target)) change(target,{action:'staffDelete',staff:employee.id}, () => {
          employees.splice(employees.indexOf(employee),1)
          row.remove()
          count()
          message(t('ბარათი წაიშალა.','Card deleted.'))
        })
      })
      if (saved && !outside) paperBox(row,ctx,employee.documents,{staff:employee.id})
    }

    fill()
    return row
  }
}
