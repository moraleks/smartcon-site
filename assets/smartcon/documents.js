// Customer documents, grouped by project. The server checks the account on every request.
import {customerResults, allResults, deleteResult, dropProject, resultRows, resultAction} from './results.js'
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
export const formats = ['pdf','dwg','dxf','jpg','jpeg','png','webp','heic','doc','docx','xls','xlsx']
const MB = 1024*1024
export const maxSize = 50*MB
export const texts = {
  type:t('ეს ფაილი არ მიიღება. ატვირთეთ ნახაზი, ფოტო ან დოკუმენტი.','This file is not accepted. Upload a drawing, photo or document.'),
  size:t('ფაილი 50 მბ-ზე დიდია.','The file is larger than 50 MB.'),
  full:t('ადგილი აღარ არის. წაშალეთ ძველი ფაილები ან პროექტები.','There is no space left. Delete old files or projects.'),
  limit:t('დღევანდელი ლიმიტი ამოიწურა. სცადეთ ხვალ.','You have reached the daily limit. Try again tomorrow.'),
  exists:t('ასეთი პროექტი უკვე გაქვთ.','You already have a project with this name.'),
  invalid:t('შეამოწმეთ სახელი. დახრილი ხაზი არ გამოიყენოთ.','Check the name. Do not use slashes.'),
  missing:t('ვერ მოიძებნა. განაახლეთ გვერდი.','Not found. Reload the page.'),
  unavailable:t('ვერ მოხერხდა. შეამოწმეთ ინტერნეტი და სცადეთ ხელახლა.','That did not work. Check your connection and try again.')
}
export const escape = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
export const megabytes = size => size < 1024*1024/10
  ? Math.ceil(size/1024)+' '+t('კბ','KB')
  : (size/MB).toFixed(size < 10*MB ? 1 : 0).replace('.',en ? '.' : ',')+' '+t('მბ','MB')
export const day = time => new Date(time).toLocaleDateString('en-GB').replaceAll('/','.')
const fileRow = (file, extra = '') => `<li><span class="doc-name"><a href="/api/documents?id=${escape(file.id)}" download>${escape(file.name)}</a>
  <small>${megabytes(file.size)} · ${day(file.time)}</small></span>${extra}</li>`

// Uploads continue while the customer looks at other sections, so they live outside the page.
let data = null, uploads = [], running = false, draw = () => {}, open = new Set(), generation = 0
export function forgetDocuments() {
  generation++
  for (const item of uploads) item.xhr?.abort()
  data = null
  uploads = []
  running = false
  draw = () => {}
  open = new Set()
}
addEventListener('beforeunload', event => { if (uploads.some(item => !item.error)) event.preventDefault() })

export async function api(body) {
  let result
  try {
    const response = await fetch('/api/documents', {method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    result = await response.json()
    if (response.ok) return result
  } catch {}
  throw Error(result?.error || 'unavailable')
}
// The signed-in customer's projects and files, loaded once and kept up to date by this page.
export async function customerData() {
  const mine = generation
  const result = data || await api({action:'list'})
  if (mine !== generation) throw Error('session')
  return data ||= result
}
export const showProject = project => open.add(project)
// Call after customerData().
export async function addProject(name) {
  const mine = generation
  const {project} = await api({action:'addProject',account:data.account,name})
  if (mine !== generation) throw Error('session')
  data.projects.push(project)
  open.add(project.id)
  return project
}
// XMLHttpRequest reports progress while a piece is being sent.
function put(item, from, piece) {
  return new Promise((done, failed) => {
    const xhr = item.xhr = new XMLHttpRequest()
    xhr.open('PUT','/api/documents')
    xhr.timeout = 180000
    xhr.responseType = 'json'
    xhr.setRequestHeader('Content-Type','application/octet-stream')
    xhr.setRequestHeader('X-Upload',item.ticket)
    xhr.setRequestHeader('X-From',from)
    xhr.upload.onprogress = event => piece.size && progress(item,(from+event.loaded)/item.file.size)
    xhr.onload = () => xhr.status === 200 && xhr.response ? done(xhr.response) : failed(Error(xhr.response?.error || 'unavailable'))
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => failed(Error('unavailable'))
    xhr.send(piece)
  })
}
function progress(item, share) {
  item.share = Math.min(1,share)
  const bar = document.getElementById(item.key)
  if (bar) bar.value = item.share
}
// target says where the file belongs: a customer's project, or an employee and the kind of document.
export async function send(item, account, target = {action:'start',project:item.project}) {
  const started = await api({...target,account,name:item.file.name,size:item.file.size})
  item.id = started.file
  item.ticket = started.ticket
  let from = 0, failures = 0, check = false
  while (!item.cancelled) {
    try {
      const answer = await put(item,from,check ? new Blob() : item.file.slice(from,from+started.chunk))
      if (answer.file) return answer.file
      if (answer.next > from) failures = 0
      from = answer.next
      check = false
    } catch (error) {
      if (item.cancelled || error.message !== 'unavailable' || ++failures > 4) throw error
      await new Promise(done => setTimeout(done,1000*2**failures))
      check = true
    }
  }
  throw Error('missing')
}
async function work(signedOut) {
  if (running) return
  running = true
  const mine = generation
  for (let item; (item = uploads.find(i => !i.error)); ) {
    try {
      const file = await send(item,data.account)
      if (mine !== generation) return
      data.files.push(file)
      data.used += file.size
      uploads = uploads.filter(i => i !== item)
    } catch (error) {
      if (mine !== generation) return
      if (item.id) api({action:'deleteFile',account:data.account,file:item.id}).catch(() => {})
      if (error.message === 'session') return signedOut()
      if (item.cancelled) uploads = uploads.filter(i => i !== item)
      else item.error = texts[error.message] || texts.unavailable
    }
    draw()
  }
  running = false
}

export function documentsPage(render, message, signedOut) {
  render(`<h2>${t('ჩემი დოკუმენტები','My documents')}</h2>
    <div class="ready"><p>${t('შექმენით პროექტი და ატვირთეთ ნახაზები, ფოტოები და დოკუმენტები. კალკულატორის შედეგებსაც აქ შეინახავთ. ყველაფერს ხედავთ მხოლოდ თქვენ და Smartcon-ის გუნდი.','Create a project and upload drawings, photos and documents. Calculator results are saved here too. Only you and the Smartcon team can see them.')}</p>
    <form id="add-project"><label>${t('ახალი პროექტის სახელი','New project name')}<input id="project-name" maxlength="80" required autocomplete="off"></label>
    <button class="btn">${t('დამატება','Add')}</button></form></div>
    <div id="projects"></div>`)
  const root = document.getElementById('projects')
  let results = []
  const problem = error => {
    if (error.message === 'session') signedOut()
    else message(texts[error.message] || texts.unavailable,true)
  }
  const change = async (body, done, button) => {
    if (button) button.disabled = true
    message()
    const mine = generation
    try {
      const result = await (typeof body === 'function' ? body() : api({account:data.account,...body}))
      if (mine !== generation) return
      done(result)
      draw()
    } catch (error) {
      if (mine === generation) problem(error)
    } finally {
      if (button) button.disabled = false
    }
  }
  document.getElementById('add-project').onsubmit = event => {
    event.preventDefault()
    const field = document.getElementById('project-name')
    if (data) change(() => addProject(field.value), () => { field.value = '' }, event.submitter)
  }

  function add(project, files) {
    message()
    for (const file of files) {
      const kind = file.name.toLowerCase().split('.').pop()
      const error = !formats.includes(kind) ? texts.type : file.size > maxSize ? texts.size : !file.size ? texts.unavailable : ''
      uploads.push({file,project,error,share:0,key:'up-'+crypto.randomUUID()})
    }
    draw()
    work(signedOut)
  }

  draw = () => {
    if (!root.isConnected) return
    if (!data.projects.length) {
      root.innerHTML = ''
      return
    }
    root.innerHTML = data.projects.slice().reverse().map(project => {
      const files = data.files.filter(file => file.project === project.id).reverse()
      const sending = uploads.filter(item => item.project === project.id)
      const calculated = results.filter(entry => entry.project === project.id).reverse()
      return `<details class="project" data-id="${project.id}" ${open.has(project.id) || sending.length ? 'open' : ''}>
        <summary><span>${escape(project.name)}</span><small>${counts(files,calculated)}</small></summary>
        ${resultRows(calculated)}
        <label class="drop"><input type="file" multiple accept="${formats.map(f => '.'+f).join(',')}">
          <b>${t('აირჩიეთ ფაილები','Choose files')}</b><span>${t('ან ჩააგდეთ აქ. თითო ფაილი 50 მბ-მდე.','or drop them here. Up to 50 MB each.')}</span></label>
        <ul class="docs">${sending.map(item => `<li class="${item.error ? 'failed' : ''}"><span class="doc-name">${escape(item.file.name)}
            ${item.error ? `<small>${item.error}</small>` : `<progress id="${item.key}" max="1" value="${item.share}" aria-label="${t('იტვირთება','Uploading')}"></progress>`}</span>
            <button class="text-button" data-stop="${item.key}">${item.error ? t('დახურვა','Dismiss') : t('გაუქმება','Cancel')}</button></li>`).join('')}
          ${files.map(file => fileRow(file,`<button class="text-button remove" data-file="${file.id}">${t('წაშლა','Delete')}</button>`)).join('')}</ul>
        <div class="project-actions"><button class="text-button" data-rename>${t('სახელის შეცვლა','Rename')}</button>
          <button class="text-button remove" data-drop>${t('პროექტის წაშლა','Delete project')}</button></div></details>`
    }).join('')+`<p class="used">${t('გამოყენებულია','Used')} ${megabytes(data.used)} / ${megabytes(data.limit)}</p>`
    for (const card of root.querySelectorAll('.project')) {
      const id = card.dataset.id
      const drop = card.querySelector('.drop')
      card.ontoggle = () => card.open ? open.add(id) : open.delete(id)
      drop.querySelector('input').onchange = event => add(id,[...event.target.files])
      drop.ondragover = event => { event.preventDefault(); drop.classList.add('over') }
      drop.ondragleave = () => drop.classList.remove('over')
      drop.ondrop = event => { event.preventDefault(); add(id,[...event.dataTransfer.files]) }
    }
  }
  // The first press asks, the second one deletes.
  const confirmed = button => {
    if (button.dataset.sure) return true
    const label = button.textContent
    button.dataset.sure = 'yes'
    button.textContent = t('ნამდვილად წაიშალოს?','Delete for good?')
    setTimeout(() => { delete button.dataset.sure; button.textContent = label },4000)
  }
  root.onclick = event => {
    const button = event.target.closest('button')
    if (!button) return
    if (resultAction(button,results,data.projects,problem)) return
    const project = button.closest('.project').dataset.id
    if (button.dataset.stop) {
      const item = uploads.find(i => i.key === button.dataset.stop)
      if (!item) return
      item.cancelled = true
      if (item.error || !item.id) uploads = uploads.filter(i => i !== item)
      item.xhr?.abort()
      draw()
    } else if (button.dataset.file) {
      if (confirmed(button)) change({action:'deleteFile',file:button.dataset.file}, () => {
        const gone = data.files.findIndex(file => file.id === button.dataset.file)
        data.used -= data.files[gone].size
        data.files.splice(gone,1)
      }, button)
    } else if ('erase' in button.dataset) {
      const {result} = button.closest('[data-result]').dataset
      if (confirmed(button)) change(() => deleteResult(data.account,result), () => { results = results.filter(entry => entry.id !== result) }, button)
    } else if ('drop' in button.dataset) {
      if (confirmed(button)) change({action:'deleteProject',project}, () => {
        for (const item of uploads.filter(i => i.project === project)) { item.cancelled = true; item.xhr?.abort() }
        uploads = uploads.filter(i => i.project !== project)
        data.projects = data.projects.filter(p => p.id !== project)
        dropProject(project)
        results = results.filter(entry => entry.project !== project)
        data.files = data.files.filter(file => file.project !== project)
        data.used = data.files.reduce((sum,file) => sum+file.size,0)
      }, button)
    } else if ('rename' in button.dataset) {
      const entry = data.projects.find(p => p.id === project)
      const form = document.createElement('form')
      form.className = 'rename'
      form.innerHTML = `<input maxlength="80" required aria-label="${t('პროექტის სახელი','Project name')}"><button class="btn">${t('შენახვა','Save')}</button>`
      const field = form.querySelector('input')
      field.value = entry.name
      form.onsubmit = submitted => {
        submitted.preventDefault()
        change({action:'renameProject',project,name:field.value}, result => { entry.name = result.project.name }, submitted.submitter)
      }
      button.parentElement.replaceWith(form)
      field.focus()
    }
  }

  const mine = generation
  message(t('დაელოდეთ…','Please wait…'))
  // Documents stay usable when the results cannot be loaded.
  const calculated = customerResults().then(list => { results = list }, error => error)
  if (data) draw()
  customerData().then(async () => {
    draw()
    const error = await calculated
    if (mine !== generation) return
    if (error) return root.isConnected && problem(error)
    if (!open.size && data.projects.length) open.add(data.projects.at(-1).id)
    if (root.isConnected) message()
    draw()
  }, error => { if (mine === generation && root.isConnected) problem(error) })
}

const counts = (files, results) => [
  results.length && results.length+' '+t('გამოთვლა',results.length === 1 ? 'result' : 'results'),
  (files.length || !results.length) && files.length+' '+t('ფაილი',files.length === 1 ? 'file' : 'files')].filter(Boolean).join(' · ')

// For the administrator: which customer sent or calculated what.
export function customerFilesPage(render, message, signedOut) {
  render(`<h2>${t('კლიენტების დოკუმენტები','Customer documents')}</h2><div id="customer-files"></div>`)
  const root = document.getElementById('customer-files')
  message(t('დაელოდეთ…','Please wait…'))
  Promise.all([api({action:'all'}),allResults()]).then(([{customers:senders},calculating]) => {
    if (!root.isConnected) return
    message()
    // The two lists overlap: a customer may have files, results or both.
    const customers = senders.map(customer => ({...customer,results:[]}))
    for (const customer of calculating) {
      const same = customers.find(c => c.email === customer.email)
      if (same) same.results = customer.results
      else customers.push({...customer,files:[]})
    }
    const newest = ({files,results}) => [...files,...results].reduce((last,item) => item.time > last ? item.time : last,'')
    customers.sort((a,b) => newest(b).localeCompare(newest(a)))
    root.innerHTML = customers.map(customer => `<details class="project"><summary><span>${escape(customer.name || customer.email)}
        <small class="contact">${[customer.name && customer.email,customer.phone].filter(Boolean).map(escape).join(' · ')}</small></span>
        <small>${counts(customer.files,customer.results)} · ${day(newest(customer))}</small></summary>
      ${customer.projects.map(project => {
        const own = list => list.filter(item => item.project === project.id).reverse()
        const files = own(customer.files), rows = resultRows(own(customer.results),false)
        return files.length || rows ? `<h3 class="project-name">${escape(project.name)}</h3>${rows}${files.length ? `<ul class="docs">${files.map(file => fileRow(file)).join('')}</ul>` : ''}` : ''
      }).join('')}</details>`).join('')
      || `<div class="ready"><p>${t('ჯერ არავის აუტვირთავს დოკუმენტი და არ შეუნახავს გამოთვლა.','Nobody has uploaded a document or saved a calculation yet.')}</p></div>`
    root.onclick = event => {
      const button = event.target.closest('button')
      if (button) resultAction(button,customers.flatMap(c => c.results),customers.flatMap(c => c.projects),() => message(texts.unavailable,true))
    }
  }, error => {
    if (!root.isConnected) return
    if (error.message === 'session') signedOut()
    else message(texts[error.message] || texts.unavailable,true)
  })
}
