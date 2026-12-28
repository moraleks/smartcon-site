// Checks what the employee pages send. The Workspace script checks the roles.
import { mobile } from '../api/account.mjs'

export const kinds = ['contract','annex','order','identity','certificate','safety','leave','bulletin','report','brief','other']
export const address = text => {
  const email = typeof text === 'string' ? text.trim().toLowerCase() : ''
  return email.length <= 254 && /^[a-z0-9_][a-z0-9._%+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) && !email.includes('..') ? email : ''
}
// An empty date is allowed. Anything else has to exist in the calendar.
export const date = text => text === '' || (typeof text === 'string' && /^(19|20)\d\d-\d\d-\d\d$/.test(text) &&
  !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().slice(0,10) === text)

// What an employee sends at registration. Everything is required.
export function application(form, label) {
  const line = (value, max) => (text(value,max,true) || '').replace(/\s+/g,' ')
  const phone = mobile(form?.phone)
  if (!phone) return 'phone'
  const data = {name:label(form.name,80),phone,contract:line(form.contract,40),home:line(form.home,200)}
  return Object.values(data).every(Boolean) ? data : 'invalid'
}

// The cleaned card, or the name of the problem.
export function employee(form, label) {
  const email = address(form.email), name = label(form.name,80)
  const phone = form.phone === '' ? '' : mobile(form.phone)
  const position = form.position === '' ? '' : label(form.position,80)
  if (form.phone !== '' && !phone) return 'phone'
  if (!email || !name || (form.position !== '' && !position) || !date(form.started) || !['active','ended'].includes(form.status)) return 'invalid'
  const contract = text(form.contract,40), home = text(form.home,200)
  if (contract === null || home === null) return 'invalid'
  if (!['','accountant','supplier'].includes(form.role)) return 'invalid'
  // The people under a manager, or null for somebody who is not one. Both may be left out.
  const {reports,titles} = form
  if (reports && !(Array.isArray(reports) && reports.length <= 300 && reports.every(id => uuid.test(id)))) return 'invalid'
  if (![undefined,true,false].includes(titles)) return 'invalid'
  return {address:email,name,phone,position,started:form.started,status:form.status,contract,home,role:form.role,
    ...reports !== undefined ? {reports:reports ? [...new Set(reports)] : null} : {},...titles !== undefined ? {titles} : {}}
}

const uuid = /^[a-f0-9-]{36}$/
// Text in one line or several, without control characters. null when it is missing or too long.
const text = (value, max, needed = false) => {
  if (typeof value !== 'string' || value.length > max) return null
  const clean = value.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,' ').trim()
  return clean || !needed ? clean : null
}
// Lari with up to two decimals, kept as text such as 1250.50.
const money = value => {
  const plain = typeof value === 'string' ? value.trim().replace(/\s/g,'').replace(',','.') : ''
  return /^\d{1,6}(\.\d{1,2})?$/.test(plain) ? String(Number(plain)) : null
}
// A quantity above zero with up to three decimals.
const quantity = value => {
  const plain = typeof value === 'string' ? value.trim().replace(/\s/g,'').replace(',','.') : ''
  return /^\d{1,7}(\.\d{1,3})?$/.test(plain) && Number(plain) > 0 ? String(Number(plain)) : null
}
const payKinds = ['salary','bonus','fine','travel','other']
const span = (from, to) => date(from) && date(to) && (!from || !to || from <= to)
const one = (value, ...options) => options.includes(value) ? value : null
const whole = data => Object.values(data).some(value => value === null) ? null : data
const hour = text => typeof text === 'string' && /^(([01]\d|2[0-3]):[0-5]\d)?$/.test(text)
// Latitude and longitude of a project, or nothing.
const place = text => typeof text === 'string' && (text === '' || /^-?\d{1,2}(\.\d{1,7})?,-?\d{1,3}(\.\d{1,7})?$/.test(text))
const within = (value, max) => typeof value === 'number' && Math.abs(value) <= max
const verdict = (good, bad) => d => {
  const data = whole({status:one(d.status,good,bad),comment:text(d.comment,1000)})
  return data && (data.status === good || data.comment) ? data : null // a refusal needs a reason
}
const checks = {
  staffProject(d) {
    const stages = Array.isArray(d.stages) && d.stages.length <= 40 && d.stages.map(stage => stage && typeof stage === 'object' && date(stage.until)
      ? whole({name:text(stage.name,120,true),until:stage.until,done:stage.done === true}) : null)
    const plan = Array.isArray(d.plan) && d.plan.length <= 100 && d.plan.map(line => line && typeof line === 'object' && uuid.test(line.id) && date(line.date)
      ? whole({id:line.id,name:text(line.name,100,true),amount:quantity(line.amount),unit:text(line.unit,20,true),date:line.date}) : null)
    if (!plan || plan.includes(null) || new Set(plan.map(line => line.id)).size < plan.length || !/^\d{1,2}$/.test(d.lead)) return null
    if (!stages || stages.includes(null) || !place(d.place) || !hour(d.from) || !hour(d.to) || !d.from !== !d.to || (d.from && d.from >= d.to) || !/^1?2?3?4?5?6?7?$/.test(d.days) || (d.from && !d.days)
      || !(d.head === '' || uuid.test(d.head)) || !Array.isArray(d.members) || d.members.length > 100 || !d.members.every(id => uuid.test(id)) || !span(d.start,d.end)) return null
    return whole({name:text(d.name,120,true),text:text(d.text,3000),address:text(d.address,200),start:d.start,end:d.end,
      status:one(d.status,'active','done'),stages,members:[...new Set(d.members)],lead:String(Number(d.lead)),plan,
      head:d.head,place:d.place,from:d.from,to:d.to,days:d.days})
  },
  staffTask(d) {
    if (d.status === 'cancelled') return {status:'cancelled'}
    if (!uuid.test(d.project) || !uuid.test(d.staff) || !d.due || !span(d.start,d.due)) return null
    return whole({project:d.project,staff:d.staff,title:text(d.title,120,true),text:text(d.text,3000),start:d.start,due:d.due,
      pay:d.pay === '' ? '' : money(d.pay)})
  },
  staffTaskAnswer:verdict('accepted','declined'),
  staffTaskReview:verdict('approved','returned'),
  staffMaterial(d) {
    const data = whole({status:one(d.status,'ordered','approved','declined'),comment:text(d.comment,1000)})
    return data && (data.status !== 'declined' || data.comment) ? data : null
  },
  staffTaskReport(d) {
    const hours = d.hours === '' ? '' : typeof d.hours === 'string' && /^\d{1,3}([.,]\d)?$/.test(d.hours.trim()) ? d.hours.trim().replace(',','.') : null
    return whole({report:text(d.report,3000,true),hours})
  },
  staffAsk(d) {
    // Either a line of the project's plan or a material that is not in it.
    const planned = d.plan !== ''
    if (!uuid.test(d.project) || (planned && !uuid.test(d.plan)) || !d.install || !d.until || !span(d.until,d.install)) return null
    if (!/^(([01]\d|2[0-3]):[0-5]\d)?$/.test(d.hour)) return null
    return whole({project:d.project,plan:d.plan,text:planned ? '' : text(d.text,100,true),amount:quantity(d.amount),unit:planned ? '' : text(d.unit,20,true),
      install:d.install,until:d.until,hour:d.hour,address:text(d.address,200,true)})
  },
  staffGot:() => ({}),
  // One mark of attendance. A forgotten one has a stated time and a reason, the others the place and the phone.
  staffMark(d) {
    if (d.kind === 'notice') return {kind:'notice'}
    if (!uuid.test(d.project)) return null
    const note = text(d.note ?? '',300)
    const mark = {kind:d.kind,project:d.project,task:'',note,lat:'',lng:'',accuracy:'',device:'',stated:'',day:'',answers:''}
    if (note === null) return null
    if (d.stated) return ['in','out'].includes(d.kind) && note && d.day && date(d.day) && hour(d.stated) ? {...mark,stated:d.stated,day:d.day} : null
    if (!uuid.test(d.device) || !['in','out','check','start','done'].includes(d.kind)) return null
    if (d.kind === 'check' ? !uuid.test(d.answers) : d.answers) return null
    if (['start','done'].includes(d.kind) ? !(d.task ? uuid.test(d.task) : note) : d.task) return null
    if (d.lat !== undefined) {
      if (!within(d.lat,90) || !within(d.lng,180) || !within(d.accuracy,1e7)) return null
      Object.assign(mark,{lat:d.lat.toFixed(6),lng:d.lng.toFixed(6),accuracy:String(Math.round(Math.abs(d.accuracy)))})
    }
    return {...mark,device:d.device,task:d.task || '',answers:d.answers || ''}
  },
  staffVerdict(d) {
    return uuid.test(d.staff) && uuid.test(d.project) && d.day && date(d.day)
      ? whole({staff:d.staff,project:d.project,day:d.day,kind:one(d.kind,'present','absent','leave','clear'),note:text(d.note ?? '',300)}) : null
  },
  staffPay(d) {
    if (d.status === 'deleted') return {status:'deleted'}
    if (!uuid.test(d.staff) || !d.date || !date(d.date)) return null
    const status = one(d.status,'expected','paid')
    if (d.rows === undefined) return whole({staff:d.staff,kind:one(d.kind,...payKinds,'task'),amount:money(d.amount),date:d.date,status,note:text(d.note,200)})
    const rows = Array.isArray(d.rows) && d.rows.length > 0 && d.rows.length <= 10 && d.rows.map(row => row && typeof row === 'object'
      ? whole({kind:one(row.kind,...payKinds),amount:Number(money(row.amount)) > 0 ? money(row.amount) : null,note:text(row.note,200)}) : null)
    return rows && !rows.includes(null) ? whole({staff:d.staff,date:d.date,status,rows}) : null
  }
}
// Each check returns the cleaned data, or null.
export const changes = Object.fromEntries(Object.entries(checks).map(([name,check]) => [name,data => data && typeof data === 'object' ? check(data) : null]))
