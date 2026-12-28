// Attendance: the employee marks arrival and departure with a photo and the place, the site lead and
// the administrators see the days. A missing mark is shown as missing. Only a person can call it an absence.
import {api, escape} from './documents.js'
import {t, date, problems, sure} from './staff.js'

// Georgia is four hours ahead of UTC all year. A phone abroad still shows Georgian days.
const local = time => new Date(time + 4 * 3600000).toISOString()
const today = () => local(Date.now()).slice(0,10)
const now = () => local(Date.now()).slice(11,16)
const moment = m => m.stated ? Date.parse(`${m.day}T${m.stated}:00+04:00`) : Date.parse(m.time)
const clock = m => m.stated || local(Date.parse(m.time)).slice(11,16)
const span = minutes => `${Math.floor(minutes / 60)} ${t('სთ','h')}${minutes % 60 ? ` ${minutes % 60} ${t('წთ','min')}` : ''}`
const field = (label, html) => `<label>${label}${html}</label>`
const options = list => list.map(([id,name]) => `<option value="${escape(id)}">${escape(name)}</option>`).join('')

const verdicts = {present:t('ადგილზე იყო','Was at work'), absent:t('არ იყო','Was absent'), leave:t('შვებულება ან დასვენება','Leave or day off')}
const names = {in:t('მოვიდა','Arrived'), out:t('წავიდა','Left'), check:t('უპასუხა შემოწმებას','Answered the check'), start:t('დაიწყო','Started'), done:t('დაასრულა','Finished'),
  ask:t('მოულოდნელი შემოწმება','Unexpected check'), 'remind-in':t('გაეგზავნა შეხსენება მოსვლაზე','Reminded about arrival'), 'remind-out':t('გაეგზავნა შეხსენება წასვლაზე','Reminded about departure'),
  ...verdicts, clear:t('დადასტურება გაუქმდა','Confirmation withdrawn')}
const warnings = {
  far:m => t(`ობიექტიდან ${distance(m)}`,`${distance(m)} from the site`), shared:() => t('იგივე ტელეფონი სხვა თანამშრომელმაც გამოიყენა','Another employee used the same phone'),
  newphone:() => t('სხვა ტელეფონი','Different phone'), nophoto:() => t('ფოტოს გარეშე','No photo'), nolocation:() => t('მდებარეობის გარეშე','No location'),
  vague:() => t('მდებარეობა არაზუსტია','Imprecise location'), noplace:() => t('ობიექტის კოორდინატები არ არის მითითებული','The project has no coordinates'), late:() => t('მოგვიანებით დაემატა','Added later')
}
const distance = m => Number(m.distance) >= 1000 ? (Number(m.distance) / 1000).toFixed(1)+' '+t('კმ','km') : m.distance+' '+t('მ','m')
const serious = ['far','shared']

// Months that were read, by the person whose pages are open.
let months = new Map(), day = '', month = ''
export function forgetAttendance() {
  months = new Map()
  day = month = ''
}
export const keepDays = days => { if (days) months.set(days.month,{...days,at:Date.now()}) }
const all = () => [...months.values()].flatMap(m => m.marks)

const tracked = p => p.status === 'active' && p.from && p.to
// The project where the employee is expected that day, or nothing.
export function expected(projects, employee, on) {
  if (months.get(on.slice(0,7))?.holidays.includes(on) || (employee.started && employee.started > on)) return undefined
  const weekday = String(new Date(on).getUTCDay() || 7)
  return projects.filter(p => tracked(p) && p.members.includes(employee.id) && p.days.includes(weekday) && p.since <= on && (!p.start || p.start <= on) && (!p.end || p.end >= on))
    .sort((a,b) => a.from.localeCompare(b.from))[0]
}
const ofDay = (id, on) => all().filter(m => m.staff === id && m.day === on).sort((a,b) => moment(a) - moment(b))
function working(id) {
  const last = all().filter(m => m.staff === id && ['in','out'].includes(m.kind)).sort((a,b) => moment(a) - moment(b)).pop()
  return last?.kind === 'in' && moment(last) > Date.now() - 18 * 3600000 ? last : null
}
// Checks without an answer from the last day.
const waiting = id => working(id) ? all().filter(m => m.kind === 'ask' && m.staff === id && m.day === today() && !all().some(a => a.answers === m.id)) : []
export function dueMarks(projects, employee) {
  const site = expected(projects,employee,today()), mine = ofDay(employee.id,today())
  if (mine.some(m => verdicts[m.kind])) return 0
  return waiting(employee.id).length || (site && now() >= site.from && now() < site.to && !mine.some(m => ['in','out'].includes(m.kind)) ? 1 : 0)
}

// What a day looks like. The hours are counted from an arrival to the next departure.
function summary(id, on, site) {
  const marks = ofDay(id,on), verdict = marks.filter(m => verdicts[m.kind] || m.kind === 'clear').sort((a,b) => a.time.localeCompare(b.time)).pop()
  const trips = marks.filter(m => ['in','out'].includes(m.kind))
  let minutes = 0, since = null, gap = false
  for (const m of trips) {
    if (m.kind === 'in') { gap ||= !!since; since = m }
    else if (since) { minutes += Math.round((moment(m) - moment(since)) / 60000); since = null }
    else gap = true
  }
  const open = since && working(id)?.id === since.id
  const said = verdict && verdict.kind !== 'clear' ? verdict : null
  const flags = [...new Set(marks.flatMap(m => m.flags.split(' ')).filter(Boolean))]
  const first = trips.find(m => m.kind === 'in'), last = trips.filter(m => m.kind === 'out').pop()
  let [state,label] = open ? ['approved',t('ობიექტზეა','At the site')] : since ? ['requested',t('წასვლა არ აღნიშნულა','Departure not marked')]
    : gap ? ['requested',t('მოსვლა არ აღნიშნულა','Arrival not marked')] : trips.length ? ['approved',span(minutes)]
    : !site ? ['',''] : on > today() || (on === today() && now() < site.from) ? ['cancelled',t('ჯერ არ დაწყებულა','Not started yet')] : ['requested',t('არ აღნიშნულა','Not marked')]
  if (said && (said.kind !== 'present' || !trips.length)) [state,label] = [said.kind === 'absent' ? 'late' : said.kind === 'leave' ? 'cancelled' : 'approved',verdicts[said.kind]]
  return {marks,verdict:said,minutes,first,last,state,label,flags,missing:!!site && !trips.length && !said && (on < today() || on === today() && now() >= site.to)}
}

// --- The phone: a photo from the camera and the place. Both may fail, and the mark is still sent. ---
function phoneId() {
  const key = 'smartcon-phone'
  try {
    let id = localStorage.getItem(key)
    if (!id) localStorage.setItem(key,id = crypto.randomUUID())
    return id
  } catch { return crypto.randomUUID() }
}
const whereabouts = () => new Promise(done => {
  if (!navigator.geolocation) return done({})
  navigator.geolocation.getCurrentPosition(({coords}) => done({lat:coords.latitude,lng:coords.longitude,accuracy:coords.accuracy}),() => done({}),{enableHighAccuracy:true,timeout:20000,maximumAge:0})
})
// Resolves with the photo and the place, or null when the employee closes the window.
function capture(title, needed) {
  return new Promise(done => {
    const box = document.createElement('dialog')
    box.className = 'camera'
    box.innerHTML = `<h3>${title}</h3><video autoplay playsinline muted></video><canvas hidden></canvas><p role="status">${t('ირთვება კამერა…','Starting the camera…')}</p>
      <p class="place">${t('ვეძებ მდებარეობას…','Finding your location…')}</p>
      <button type="button" class="btn" data-shoot disabled>${t('გადაღება და გაგზავნა','Take photo and send')}</button>
      <div><button type="button" class="text-button" data-turn>${t('კამერის შეცვლა','Switch camera')}</button>
      <button type="button" class="text-button" data-plain>${t('ფოტოს გარეშე გაგზავნა','Send without a photo')}</button>
      <button type="button" class="text-button" data-close>${t('გაუქმება','Cancel')}</button></div>`
    document.body.append(box)
    box.showModal()
    const video = box.querySelector('video'), note = box.querySelector('[role=status]'), shoot = box.querySelector('[data-shoot]')
    const spot = whereabouts()
    spot.then(({accuracy}) => { box.querySelector('.place').textContent = accuracy === undefined
      ? t('მდებარეობა ვერ მოიძებნა. ნება მიეცით ბრაუზერის პარამეტრებში ან გაგზავნეთ მის გარეშე.','Your location was not found. Allow it in the browser settings, or send without it.')
      : `${t('მდებარეობა მოიძებნა, სიზუსტე','Location found, accuracy')} ${Math.round(accuracy)} ${t('მ','m')}` })
    let stream, side = 'user', closed = false
    const stop = () => stream?.getTracks().forEach(track => track.stop())
    async function start() {
      stop()
      shoot.disabled = true
      try {
        const fresh = await navigator.mediaDevices.getUserMedia({video:{facingMode:side,width:{ideal:1280}},audio:false})
        stream = fresh
        if (closed) return stop()
        video.srcObject = fresh
        await video.play()
        shoot.disabled = false
        note.textContent = needed || ''
      } catch {
        if (!closed) note.textContent = t('კამერა ვერ ჩაირთო. ნება მიეცით ბრაუზერის პარამეტრებში ან გაგზავნეთ ფოტოს გარეშე.','The camera did not start. Allow it in the browser settings, or send without a photo.')
      }
    }
    const finish = async photo => {
      if (photo !== null) {
        box.querySelectorAll('button').forEach(button => { button.disabled = true })
        note.textContent = t('იგზავნება…','Sending…')
      }
      const place = photo === null ? null : await spot
      closed = true
      stop()
      box.remove()
      done(photo === null ? null : {photo,place})
    }
    box.querySelector('[data-turn]').onclick = () => { side = side === 'user' ? 'environment' : 'user'; start() }
    box.querySelector('[data-plain]').onclick = () => finish('')
    box.querySelector('[data-close]').onclick = () => finish(null)
    box.oncancel = event => { event.preventDefault(); finish(null) }
    shoot.onclick = () => {
      const canvas = box.querySelector('canvas'), scale = Math.min(1,960 / Math.max(video.videoWidth,video.videoHeight))
      canvas.width = Math.round(video.videoWidth * scale)
      canvas.height = Math.round(video.videoHeight * scale)
      canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height)
      video.pause()
      let url
      for (const quality of [.75,.5,.3]) if ((url = canvas.toDataURL('image/jpeg',quality)).length < 600000) break
      finish(url.split(',')[1])
    }
    start()
  })
}

// ctx: data, user, message, signedOut, change, admin, viewed, person, live, redraw, badges
export function attendancePage(root, ctx) {
  const {data, message, admin, viewed, person, change} = ctx
  day ||= today()
  month ||= today().slice(0,7)
  const projects = data.projects, own = admin ? null : data.employee
  const add = item => {
    keepMark(item)
    ctx.redraw()
  }
  const keepMark = item => {
    const at = months.get(item.day.slice(0,7))
    if (at && !at.marks.some(m => m.id === item.id)) at.marks.push(item)
  }
  // Reads the month when it is not here yet or older than a minute.
  const need = wanted => {
    const known = months.get(wanted)
    if (known && Date.now() - known.at < 60000) return
    if (known) known.at = Date.now()
    api({action:'staffDays',month:wanted,...viewed ? {staff:viewed.id} : {}}).then(days => {
      if (!ctx.live()) return
      keepDays(days)
      // An open form or a photo is not taken away from under the reader.
      if (!known || !root.querySelector('details[open], .mark-photo img')) ctx.redraw()
    },error => {
      if (!ctx.live()) return
      if (error.message === 'session') return ctx.signedOut()
      if (!known) message(problems[error.message] || problems.unavailable,true)
    })
    return !known
  }
  const wanted = admin ? [...new Set([day.slice(0,7),month])] : [...new Set([today().slice(0,7),day.slice(0,7),month])]
  if (wanted.map(need).some(Boolean)) {
    root.innerHTML = `<div class="ready"><p>${t('დაელოდეთ…','Please wait…')}</p></div>`
    return
  }

  const task = id => data.tasks.find(item => item.id === id)?.title
  const place = id => projects.find(p => p.id === id)?.name || ''
  const flagged = m => m.flags.split(' ').filter(Boolean).map(id => `<span class="${serious.includes(id) ? 'late' : 'soon'}">${escape(warnings[id](m))}</span>`).join(' ')
  const line = m => {
    const late = m.kind === 'check' && Math.round((moment(m) - Date.parse(all().find(a => a.id === m.answers)?.time || m.time)) / 60000)
    const unanswered = m.kind === 'ask' && !all().some(a => a.answers === m.id)
    return `<li><b>${clock(m)}</b><span class="doc-name">${names[m.kind]}${m.task ? ': '+escape(task(m.task) || '') : ''}${late > 30 ? `, ${late} ${t('წუთში','minutes later')}` : ''}${unanswered ? `: ${t('პასუხი ჯერ არ არის','no answer yet')}` : ''}
      ${m.note ? `<span>${escape(m.note)}</span>` : ''}<small>${[escape(place(m.project)),verdicts[m.kind] || m.kind === 'clear' ? escape(person(m.by)) : '',
        m.stated ? `${t('შევსების დრო','Added at')} ${date(local(Date.parse(m.time)).slice(0,10))} ${local(Date.parse(m.time)).slice(11,16)}` : '',
        m.distance ? `${t('ობიექტამდე','to the site')} ${distance(m)} (±${m.accuracy} ${t('მ','m')})` : ''].filter(Boolean).join(' · ')} ${flagged(m)}</small></span>
      <span class="mark-links">${m.photo ? `<button type="button" class="text-button" data-photo="${m.id}" data-month="${m.day.slice(0,7)}">${t('ფოტო','Photo')}</button>` : ''}
      ${m.lat ? `<a class="text-button" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps?q=${m.lat},${m.lng}">${t('რუკა','Map')}</a>` : ''}</span></li>`
  }
  const times = s => [s.first && clock(s.first),s.last && clock(s.last)].some(Boolean) ? `${s.first ? clock(s.first) : '–'} – ${s.last ? clock(s.last) : '…'}` : ''
  const timeline = s => s.marks.length ? `<ul class="docs marks">${s.marks.map(line).join('')}</ul>` : `<p>${t('ამ დღეს ჩანაწერი არ არის.','There are no entries for this day.')}</p>`
  const badge = s => s.label ? `<small class="state ${s.state}">${s.label}</small>` : ''
  const warn = s => s.flags.filter(id => serious.includes(id)).length ? `<span class="late">${t('შესამოწმებელია','To be checked')}</span>` : s.flags.includes('late') ? `<span class="soon">${warnings.late()}</span>` : ''
  const dayPicker = `<div class="month">${`<button type="button" class="text-button" data-step="-1" aria-label="${t('წინა დღე','Previous day')}">←</button>`}<h3>${day === today() ? t('დღეს','Today')+', ' : ''}${date(day)}</h3><button type="button" class="text-button" data-step="1" aria-label="${t('შემდეგი დღე','Next day')}">→</button></div>`

  // The list of a day with the buttons of a person who may confirm. For the site lead and the administrators.
  function crew(people, siteOf) {
    const rows = people.map(p => ({p,site:siteOf(p)})).map(({p,site}) => ({p,site,s:summary(p.id,day,site)})).filter(({site,s}) => site || s.marks.length)
    const rank = s => s.flags.some(id => serious.includes(id)) ? 0 : s.state === 'requested' ? 1 : 2
    rows.sort((a,b) => rank(a.s) - rank(b.s) || a.p.name.localeCompare(b.p.name,'ka'))
    const decide = (p, site, s) => {
      const where = site?.id || s.marks.at(-1)?.project
      if (!where || (own && p.id === own.id)) return ''
      const kinds = day > today() ? ['leave'] : ['present','absent','leave']
      return `<form novalidate data-staff="${p.id}" data-project="${where}">${field(t('კომენტარი','Comment'),'<input name="note" maxlength="300" autocomplete="off">')}
        <div class="note-actions">${kinds.filter(kind => s.verdict?.kind !== kind).map((kind,i) => `<button class="${i ? 'text-button' : 'btn'}" value="${kind}">${verdicts[kind]}</button>`).join('')}
        ${s.verdict ? `<button class="text-button" value="clear">${t('დადასტურების გაუქმება','Withdraw the confirmation')}</button>` : ''}</div></form>`
    }
    return `<div class="ready crew">${dayPicker}${rows.length ? '' : `<p>${t('ამ დღეს არავის ელოდებიან და არავინ აღნიშნულა.','Nobody is expected and nobody has marked this day.')}</p>`}</div>`
      + rows.map(({p,site,s}) => `<details class="project" data-id="${p.id}"><summary><span>${escape(p.name)}<small class="contact">${[escape(site?.name || place(s.marks.at(-1)?.project)),times(s),
        s.verdict ? `${t('დაადასტურა','Confirmed by')} ${escape(person(s.verdict.by))}` : '',warn(s)].filter(Boolean).join(' · ')}</small></span>${badge(s)}</summary>
        <div class="work-view">${timeline(s)}${decide(p,site,s)}</div></details>`).join('')
  }
  const stepMonth = by => new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)) - 1 + by,1)).toISOString().slice(0,7)
  const monthDays = () => Array.from({length:new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate()},(_,i) => `${month}-${String(i + 1).padStart(2,'0')}`)
  const monthPicker = `<div class="month"><button type="button" class="text-button" data-step="-1" data-of="month" aria-label="${t('წინა თვე','Previous month')}">←</button><h3>${month.slice(5)}.${month.slice(0,4)}</h3><button type="button" class="text-button" data-step="1" data-of="month" aria-label="${t('შემდეგი თვე','Next month')}">→</button></div>`

  function adminPage() {
    const people = data.employees.filter(e => e.status === 'active')
    const heads = [t('თანამშრომელი','Employee'),t('დღეები','Days'),t('საათები','Hours'),t('არ აღნიშნულა','Not marked'),t('არ იყო','Absent'),t('შვებულება','Leave')]
    const totals = people.map(e => {
      const list = monthDays().map(on => summary(e.id,on,expected(projects,e,on)))
      const count = test => list.filter(test).length
      return [e.name,count(s => s.first || s.last || s.verdict?.kind === 'present'),span(list.reduce((all,s) => all + s.minutes,0)),count(s => s.missing),count(s => s.verdict?.kind === 'absent'),count(s => s.verdict?.kind === 'leave')]
    })
    root.innerHTML = (projects.some(tracked) ? '' : `<div class="ready"><p>${t('აღრიცხვა რომ ჩაირთოს, პროექტში მიუთითეთ სამუშაო საათები, დღეები, კოორდინატები და ობიექტის უფროსი.','To turn attendance on, give a project its working hours, days, coordinates and a site lead.')} <a href="#work-projects">${t('პროექტები','Projects')} →</a></p></div>`)
      + crew(people,e => expected(projects,e,day))
      + `<div class="ready papers plan-table">${monthPicker}<div class="scroll"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>
        ${totals.map(([name,...cells]) => `<tr><td>${escape(name)}</td>${cells.map((value,i) => `<td data-label="${heads[i + 1]}">${value}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="hint">${t('„არ აღნიშნულა“ გაცდენას არ ნიშნავს. გაცდენა მხოლოდ მაშინ იწერება, როცა ამას ობიექტის უფროსი ან ადმინისტრატორი დაადასტურებს. ხელფასზე ეს გვერდი თავისით არ მოქმედებს.','"Not marked" does not mean absent. An absence is recorded only when the site lead or an administrator confirms it. This page never changes the pay by itself.')}</p></div>`
  }

  function ownPage() {
    const active = projects.filter(p => p.status === 'active' && p.members.includes(own.id)), site = expected(projects,own,today())
    const here = working(own.id), s = summary(own.id,today(),site), asks = waiting(own.id)
    const tasks = data.tasks.filter(item => ['accepted','returned'].includes(item.status))
    const led = projects.filter(p => p.status === 'active' && p.head === own.id)
    const button = (label, kind, extra = '') => `<button type="button" class="btn" data-mark="${kind}" ${extra}>${label}</button>`
    const notice = `<div class="ready"><h3>${t('სანამ დაიწყებთ','Before you start')}</h3><p>${t('მოსვლისას, წასვლისას და მოულოდნელ შემოწმებაზე იწერება დრო, თქვენი მდებარეობა, ტელეფონის ნიშანი და ფოტო. სამუშაოს აღნიშვნისას ფოტო ნებაყოფლობითია.','When you arrive, leave or answer an unexpected check, the time, your location, a mark of your phone and a photo are recorded. When you mark work, the photo is optional.')}</p>
      <p>${t('მდებარეობა მხოლოდ ღილაკზე დაჭერის წამს იკითხება. დანარჩენ დროს სისტემა თქვენს მდებარეობას ვერ ხედავს.','Your location is read only at the moment you press the button. The system cannot see it at any other time.')}</p>
      <p>${t('ეს საჭიროა სამუშაო საათების აღრიცხვისთვის. ფოტოსა და მდებარეობას ხედავთ თქვენ და ადმინისტრატორი, დროს კი ობიექტის უფროსიც. დავიწყებული აღნიშვნა გაცდენად არ ითვლება და მოგვიანებით შეავსებთ.','This is needed to record working hours. You and the administrators see the photo and the location; the site lead sees the times. A forgotten mark does not count as an absence, and you can add it later.')}</p>
      <div class="ready-actions"><button type="button" class="btn" data-notice>${t('გავეცანი','I have read this')}</button></div></div>`
    const hints = {in:t('ფოტოზე თქვენ და ობიექტი უნდა ჩანდეთ.','You and the site should be in the photo.')}
    const form = active.length && data.noticed ? `<details class="project editor"><summary><span>+ ${t('დამავიწყდა აღნიშვნა','I forgot to mark')}</span></summary><form class="work-form" data-late novalidate><div class="fields">
      ${field(t('რა დაგავიწყდათ','What you forgot'),`<select name="kind">${options([['in',t('მოსვლა','Arrival')],['out',t('წასვლა','Departure')]])}</select>`)}${field(t('პროექტი','Project'),`<select name="project">${options(active.map(p => [p.id,p.name]))}</select>`)}
      ${field(t('დღე *','Day *'),`<input type="date" name="day" value="${today()}" max="${today()}">`)}${field(t('ნამდვილი დრო *','Real time *'),'<input type="time" name="stated">')}</div>
      ${field(t('მიზეზი *','Reason *'),'<input name="note" maxlength="300" autocomplete="off">')}<div class="note-actions"><button class="btn">${t('დამატება','Add')}</button></div>
      <p class="hint">${t('შეგიძლიათ ბოლო 7 დღის შევსება. ჩანაწერს დაეტყობა, რომ მოგვიანებით დაემატა.','You can add the last 7 days. The entry shows that it was added later.')}</p></form></details>` : ''
    const card = !active.length ? `<div class="ready"><p>${t('მოსვლის აღნიშვნას შეძლებთ, როცა პროექტში ჩაგრთავენ.','You can mark your arrival once you are on a project.')}</p></div>` : !data.noticed ? viewed ? '' : notice
      : `${asks.map(ask => `<div class="ready asked"><h3>${t('მოულოდნელი შემოწმება','Unexpected check')}</h3><p>${t('გამოგზავნეთ ფოტო და მდებარეობა. მოთხოვნის დრო','Send a photo and your location. Asked at')}: ${clock(ask)}</p>
        <div class="ready-actions">${button(t('ფოტოს გაგზავნა','Send the photo'),'check',`data-ask="${ask.id}" data-project="${ask.project}"`)}</div></div>`).join('')}
      <div class="ready today"><h3>${t('დღეს','Today')}, ${date(today())} ${badge(s)}</h3><p>${here ? `${escape(place(here.project))}, ${t('მოხვედით','you arrived at')} ${clock(here)}` : times(s) || (site ? `${escape(site.name)}, ${site.from} – ${site.to}` : '')}</p>
        ${here || active.length === 1 ? '' : field(t('ობიექტი','Site'),`<select id="site">${options((site ? [site,...active.filter(p => p !== site)] : active).map(p => [p.id,p.name]))}</select>`)}
        <div class="ready-actions">${here ? button(t('წავედი','I am leaving'),'out',`data-project="${here.project}"`) : button(t('მოვედი','I have arrived'),'in',active.length === 1 ? `data-project="${active[0].id}"` : '')}</div></div>
      ${here ? `<details class="project editor"><summary><span>+ ${t('რას ვაკეთებ','What I am doing')}</span></summary><div class="work-form"><div class="fields">
        ${field(t('დავალება','Task'),`<select id="doing">${options([...tasks.map(item => [item.id,item.title]),['',t('სხვა სამუშაო','Other work')]])}</select>`)}
        ${field(t('აღწერა, თუ სხვა სამუშაოა','Description, for other work'),'<input id="work-note" maxlength="300" autocomplete="off">')}</div>
        <div class="note-actions">${button(t('დავიწყე','Started'),'start',`data-project="${here.project}"`)}${button(t('დავასრულე','Finished'),'done',`data-project="${here.project}"`)}</div></div></details>` : ''}`
    root.innerHTML = card + form
      + (led.length && !viewed ? `<h3 class="part">${t('ჩემი ობიექტის გუნდი','The team at my site')}</h3>${crew(data.people.filter(p => p.id !== own.id && led.some(site => site.members.includes(p.id))),p => expected(led,p,day))}` : '')
      + `<div class="ready papers history">${monthPicker}${monthDays().filter(on => on <= today()).reverse().map(on => [on,summary(own.id,on,expected(projects,own,on))]).filter(([,s]) => s.label || s.marks.length)
        .map(([on,s]) => `<details class="project" data-id="${on}"><summary><span>${date(on)}<small class="contact">${[times(s),warn(s)].filter(Boolean).join(' · ')}</small></span>${badge(s)}</summary><div class="work-view">${timeline(s)}</div></details>`).join('')
        || `<p>${t('ამ თვეში ჩანაწერი არ არის.','There are no entries this month.')}</p>`}</div>`

    // A weak connection at the site: the same mark is sent again, and the server keeps it once.
    async function send(mark, photo = '') {
      const id = crypto.randomUUID()
      for (let tries = 1;; tries++) {
        try {
          return await api({account:ctx.user.id,action:'staffMark',id,photo,data:mark})
        } catch (error) {
          if (!['unavailable','limit'].includes(error.message) || tries === 4) throw error
          await new Promise(done => setTimeout(done,tries * 2000))
        }
      }
    }
    ctx.mark = async (control, mark, photo, text) => {
      control.disabled = true
      message(t('იგზავნება…','Sending…'))
      try {
        const result = await send(mark,photo)
        if (!ctx.live()) return
        if (result.noticed) data.noticed = result.noticed
        if (result.item) keepMark(result.item)
        ctx.redraw()
        message(text)
      } catch (error) {
        if (!ctx.live()) return
        if (error.message === 'session') return ctx.signedOut()
        control.disabled = false
        // The page is behind: another window or phone has sent this already.
        if (error.message === 'stale') { months.delete(today().slice(0,7)); ctx.redraw() }
        message(error.message === 'stale' ? t('ეს უკვე აღნიშნულია.','This is already marked.') : error.message === 'invalid' ? problems.invalid
          : t('ვერ გაიგზავნა. სცადეთ ხელახლა ან მოგვიანებით შეავსეთ ღილაკით „დამავიწყდა აღნიშვნა“.','It was not sent. Try again, or add it later with "I forgot to mark".'),true)
      }
    }
    ctx.press = async control => {
      const kind = control.dataset.mark, project = control.dataset.project || document.getElementById('site').value
      const mark = {kind,project,device:phoneId()}
      if (kind === 'check') mark.answers = control.dataset.ask
      if (['start','done'].includes(kind)) {
        const note = document.getElementById('work-note')
        mark.task = document.getElementById('doing').value
        mark.note = note.value
        if (!mark.task && !mark.note.trim()) {
          note.setAttribute('aria-invalid','true')
          note.focus()
          return message(t('აღწერეთ სამუშაო.','Describe the work.'),true)
        }
      }
      const taken = await capture({in:t('მოსვლა','Arrival'),out:t('წასვლა','Departure'),check:t('შემოწმება','Check'),start:t('სამუშაოს დაწყება','Starting work'),done:t('სამუშაოს დასრულება','Finishing work')}[kind],hints[kind])
      if (taken && ctx.live()) ctx.mark(control,{...mark,...taken.place},taken.photo,{in:t('მოსვლა აღინიშნა.','Arrival marked.'),out:t('წასვლა აღინიშნა.','Departure marked.')}[kind] || t('გაიგზავნა.','Sent.'))
    }
  }
  if (admin) adminPage()
  else ownPage()

  root.onclick = ({target}) => {
    if (target.dataset.step) {
      if (target.dataset.of === 'month') month = stepMonth(Number(target.dataset.step))
      else day = new Date(Date.parse(day) + Number(target.dataset.step) * 86400000).toISOString().slice(0,10)
      ctx.redraw()
    } else if (target.dataset.photo) {
      const item = target.closest('li'), shown = item.querySelector('.mark-photo')
      if (shown) return shown.remove()
      const image = new Image()
      image.alt = t('იტვირთება…','Loading…')
      image.onload = () => { image.alt = t('ფოტო ობიექტიდან','Photo from the site') }
      const frame = document.createElement('div')
      frame.className = 'mark-photo'
      image.onerror = () => { frame.remove(); message(problems.unavailable,true) }
      image.src = `/api/documents?mark=${target.dataset.photo}&month=${target.dataset.month}`
      frame.append(image)
      item.append(frame)
    } else if ('notice' in target.dataset) ctx.mark(target,{kind:'notice'},'',t('შეგიძლიათ მოსვლა აღნიშნოთ.','You can mark your arrival now.'))
    else if (target.dataset.mark) ctx.press(target)
  }
  root.onsubmit = event => {
    event.preventDefault()
    const form = event.target, fields = form.elements
    if ('late' in form.dataset) {
      const empty = ['day','stated','note'].map(name => fields[name]).filter(input => !input.value.trim())
      empty.forEach(input => input.setAttribute('aria-invalid','true'))
      if (empty.length) {
        empty[0].focus()
        return message(t('შეავსეთ მონიშნული ველები.','Fill in the marked fields.'),true)
      }
      return ctx.mark(event.submitter,Object.fromEntries(['kind','project','day','stated','note'].map(name => [name,fields[name].value])),'',t('ჩანაწერი დაემატა.','Entry added.'))
    }
    const kind = event.submitter.value
    if (kind === 'absent' && !sure(event.submitter,t('ნამდვილად არ იყო?','Really absent?'))) return
    change(event.submitter,{action:'staffVerdict',data:{staff:form.dataset.staff,project:form.dataset.project,day,kind,note:fields.note.value}},({item}) => {
      add(item)
      message(t('შენახულია.','Saved.'))
    })
  }
}
