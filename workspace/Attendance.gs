// Who was at work and when. Another file of the same Apps Script project, after Staff.gs and Work.gs.
// Every mark is a new row and no row is changed later, so the history of a day stays readable.
// Nothing here decides that somebody was absent: a missing mark is only missing until a person says otherwise.
const MARK_COLUMNS = ['ID','Employee','Project','Day','Kind','Time (UTC)','Stated time','Note','Task','Latitude','Longitude','Accuracy (m)','Distance (m)',
  'Device','Photo (Drive)','Photo size','By','Flags','Answers']
const MARK_KEYS = ['id','staff','project','day','kind','time','stated','note','task','lat','lng','accuracy','distance','device','photo','size','by','flags','answers']
const SITE_RADIUS = 200 // metres around the project that count as being there
const LATE_DAYS = 7 // how far back an employee may add a forgotten mark
const VERDICTS = ['present','absent','leave','clear']

// Georgia is four hours ahead of UTC all year.
const local_ = time => new Date(time + 4 * HOUR).toISOString()
const minutes_ = clock => Number(clock.slice(0,2)) * 60 + Number(clock.slice(3,5))
const noticeKey_ = id => 'staff-notice-' + id

// Public holidays of Article 30 of the Labour Code, with Orthodox Easter from Good Friday to Monday.
function holidays_(year) {
  const d = (19 * (year % 19) + 15) % 30, e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7
  const easter = Date.UTC(year,2,22 + d + e + 13)
  return [...['01-01','01-02','01-07','01-19','03-03','03-08','04-09','05-09','05-12','05-17','05-26','08-28','10-14','11-23'].map(day => year + '-' + day),
    ...[-2,-1,0,1].map(add => new Date(easter + add * 24 * HOUR).toISOString().slice(0,10))]
}

// One tab per month keeps every reading short.
function marks_(book, month, create) {
  const name = 'დასწრება ' + month
  if (!create && !SpreadsheetApp.openById(book).getSheetByName(name)) return {items:[]}
  const table = table_(name,MARK_COLUMNS,book)
  let next = table.next
  return {
    items:table.rows.map(({row,values}) => ({row,...Object.fromEntries(MARK_KEYS.map((key,i) => [key,String(values[i])]))})),
    write(row, item) { table.write(row,MARK_KEYS.map(key => item[key] ?? '')) },
    add(item) {
      const mark = {...Object.fromEntries(MARK_KEYS.map(key => [key,''])),id:Utilities.getUuid(),...item}
      this.write(next,mark)
      next++
      return mark
    }
  }
}

// What a page receives. The site lead sees when colleagues came, not where their phone was.
const shown_ = ({row,photo,size,device,...mark}) => ({...mark,photo:!!photo})
const outline_ = ({lat,lng,accuracy,distance,...mark}) => ({...mark,photo:false})
const running_ = projects => projects.filter(p => p.status === 'active')
function days_(book, month, {admin,own}, projects) {
  const led = new Set(running_(projects).filter(p => p.head === own).map(p => p.id))
  return {month,holidays:holidays_(Number(month.slice(0,4))),
    marks:marks_(book,month).items.filter(m => admin || m.staff === own || led.has(m.project)).map(m => admin || m.staff === own ? shown_(m) : outline_(shown_(m)))}
}

function metres_(lat, lng, place) {
  const [a,b] = place.split(',').map(Number), rad = Math.PI / 180
  const h = Math.sin((lat - a) * rad / 2) ** 2 + Math.cos(lat * rad) * Math.cos(a * rad) * Math.sin((lng - b) * rad / 2) ** 2
  return Math.round(12742000 * Math.asin(Math.sqrt(h)))
}
const moment_ = m => m.stated ? Date.parse(m.day + 'T' + m.stated + ':00+04:00') : Date.parse(m.time)
// Whether the employee is at work after their last mark.
function atWork_(items, own, now) {
  const last = items.filter(m => m.staff === own && ['in','out'].includes(m.kind)).sort((a,b) => moment_(a) - moment_(b)).pop()
  return !!last && last.kind === 'in' && moment_(last) > now - 18 * HOUR
}

function attendance_(q, now, {admin,own,store,account}) {
  const book = staffBook_()
  const stamp = new Date(now).toISOString(), today = local_(now).slice(0,10)
  const projects = () => workTable_('Projects',book).items.map(({item}) => item).filter(p => p.status !== 'deleted')
  if (q.action === 'staffDays') {
    // An administrator who looks at one employee's pages gets only that employee's days.
    return {ok:true,...days_(book,q.month,admin && !q.staff ? {admin} : {own:admin ? q.staff : own},projects())}
  }
  if (q.action === 'staffPhoto') {
    const found = marks_(book,q.month).items.find(m => m.id === q.file && m.photo && (admin || m.staff === own))
    return found ? {ok:true,name:'photo.jpg',size:Number(found.size),drive:{read:found.photo,from:0}} : {error:'missing'}
  }
  if (q.account !== account) return {error:'session'}
  const {data} = q

  if (q.action === 'staffVerdict') {
    const p = projects().find(item => item.id === data.project)
    if (!p || !p.members.includes(data.staff)) return {error:'missing'}
    if (!admin && (p.head !== own || data.staff === own)) return {error:'admin'}
    // A planned leave may be entered ahead. Who was there or not can only be known afterwards.
    if (data.day > local_(now + (data.kind === 'leave' || data.kind === 'clear' ? 60 * 24 * HOUR : 0)).slice(0,10)) return {error:'invalid'}
    return {ok:true,item:shown_(marks_(book,data.day.slice(0,7),true).add({staff:data.staff,project:p.id,day:data.day,kind:data.kind,time:stamp,note:data.note,by:admin ? OFFICE : own}))}
  }

  if (!own) return {error:'admin'}
  if (q.action === 'staffPhotoLost') {
    const table = marks_(book,q.month), mark = table.items.find(m => m.id === q.id && m.staff === own && m.photo)
    if (!mark) return {error:'missing'}
    Object.assign(mark,{photo:'',size:'',flags:[mark.flags,'nophoto'].filter(Boolean).join(' ')})
    table.write(mark.row,mark)
    return {ok:true,item:shown_(mark)}
  }
  if (q.action !== 'staffMark') return {error:'invalid'}
  // The employee has read what is recorded and why. Without that nothing is recorded.
  if (data.kind === 'notice') {
    store.setProperty(noticeKey_(own),stamp)
    const history = table_('History',HISTORY_COLUMNS,book)
    history.write(history.next,[stamp,account,'attendance notice',own,''])
    return {ok:true,noticed:stamp}
  }
  if (!store.getProperty(noticeKey_(own))) return {error:'invalid'}

  const p = running_(projects()).find(item => item.id === data.project && item.members.includes(own))
  if (!p) return {error:'missing'}
  if (data.stated) {
    if (data.day > today || data.day < local_(now - LATE_DAYS * 24 * HOUR).slice(0,10) || moment_(data) > now) return {error:'invalid'}
  }
  const day = data.stated ? data.day : today
  const table = marks_(book,day.slice(0,7),true)
  // A phone on a weak connection sends the same mark again.
  const same = table.items.find(m => m.id === q.id)
  if (same) return same.staff === own ? {ok:true,item:shown_(same)} : {error:'invalid'}
  if (data.kind === 'check' && (!table.items.some(m => m.id === data.answers && m.kind === 'ask' && m.staff === own) || table.items.some(m => m.answers === data.answers))) return {error:'stale'}
  if (!data.stated && ['in','out'].includes(data.kind) && atWork_(table.items,own,now) === (data.kind === 'in')) return {error:'stale'}

  const mark = {id:q.id,staff:own,project:p.id,day,kind:data.kind,time:stamp,stated:data.stated,note:data.note,task:data.task,by:own,answers:data.answers}
  const flags = []
  if (data.stated) flags.push('late')
  else {
    Object.assign(mark,{lat:data.lat,lng:data.lng,accuracy:data.accuracy,device:data.device})
    if (data.lat === '') flags.push('nolocation')
    else if (!p.place) flags.push('noplace')
    else {
      mark.distance = metres_(Number(data.lat),Number(data.lng),p.place)
      if (mark.distance - Math.min(Number(data.accuracy),300) > SITE_RADIUS) flags.push('far')
      if (Number(data.accuracy) > 300) flags.push('vague')
    }
    if (!q.size && ['in','out','check'].includes(data.kind)) flags.push('nophoto')
    const before = table.items.filter(m => m.staff === own && m.device).pop()
    if (table.items.some(m => m.device === data.device && m.staff !== own)) flags.push('shared')
    else if (before && before.device !== data.device) flags.push('newphone')
  }
  mark.flags = flags.join(' ')
  if (!q.size || data.stated) return {ok:true,item:shown_(table.add(mark))}
  mark.size = q.size
  mark.photo = Drive.Files.generateIds({count:1,space:'drive',type:'files'}).ids[0]
  // The photos lie in the employee's own folder and go to the trash with it.
  const folder = keptFolder_('drive-staff-photos-' + own,'დასწრების ფოტოები',store.getProperty('drive-staff-' + own))
  return {ok:true,item:shown_(table.add(mark)),
    drive:{create:{id:mark.photo,name:local_(now).slice(0,16).replace('T',' ').replace(':','-') + ' ' + data.kind + '.jpg',mimeType:'image/jpeg',parents:[folder]},size:q.size}}
}

// One or two moments a day, an hour away from both ends of it. Nobody can work them out in advance.
function checkTimes_(id, day, from, to) {
  const secret = hash_(KEY_HASH + day + id), length = to - from - 120
  if (length <= 0) return []
  return Array.from({length:parseInt(secret[0],16) % 2 + 1},(_,i) => from + 60 + parseInt(secret.slice(1 + i * 6,7 + i * 6),16) % length).sort((a,b) => a - b)
}

// Runs every ten minutes from a time-driven trigger. Reminds employees of forgotten marks and asks for the unexpected checks.
function attendanceTick() {
  const now = Date.now(), here = local_(now), today = here.slice(0,10), minute = minutes_(here.slice(11,16))
  const store = PropertiesService.getScriptProperties(), book = store.getProperty('staff-book')
  if (!book || minute < 360 || minute > 1410 || holidays_(Number(today.slice(0,4))).includes(today)) return
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(8000)) return
  const letters = []
  try {
    const weekday = String(new Date(today).getUTCDay() || 7)
    const sites = running_(workTable_('Projects',book).items.map(({item}) => item))
      .filter(p => p.from && p.to && p.days.includes(weekday) && (!p.start || p.start <= today) && (!p.end || p.end >= today))
      .sort((a,b) => a.from.localeCompare(b.from))
    if (!sites.length) return
    const table = marks_(book,today.slice(0,7),true)
    for (const {values:s} of table_('Employees',STAFF_COLUMNS,book).rows) {
      const id = s[0], p = sites.find(site => site.members.includes(id))
      if (!p || s[6] !== 'active' || !s[14] || s[5] > today) continue
      const mine = table.items.filter(m => m.staff === id && m.day === today)
      const has = kind => mine.some(m => m.kind === kind)
      const verdict = mine.filter(m => VERDICTS.includes(m.kind)).pop()
      if (verdict && verdict.kind !== 'clear') continue
      const from = minutes_(p.from), to = minutes_(p.to), working = atWork_(table.items,id,now)
      const tell = (kind, subject, text) => {
        table.add({staff:id,project:p.id,day:today,kind,time:new Date(now).toISOString(),by:'system'})
        letters.push([s[1],subject,'გამარჯობა, ' + s[2] + ',\n\n' + text + '\n\n' + STAFF_SITE + '#work-attendance'])
      }
      if (!has('in') && !has('out') && minute >= from + 15 && minute < to && !has('remind-in')) {
        tell('remind-in','მოსვლა არ აღგინიშნავთ','თუ უკვე ობიექტზე ხართ, აღნიშნეთ მოსვლა. თუ დაგავიწყდათ, მიუთითეთ ნამდვილი დრო და მიზეზი:')
      } else if (working && minute >= to + 30 && !has('remind-out')) {
        tell('remind-out','წასვლა არ აღგინიშნავთ','თუ უკვე წახვედით, აღნიშნეთ წასვლა და მიუთითეთ ნამდვილი დრო:')
      } else if (working && minute < to) {
        const asked = mine.filter(m => m.kind === 'ask').length, due = checkTimes_(id,today,from,to)[asked]
        if (due !== undefined && minute >= due) {
          tell('ask','მოულოდნელი შემოწმება','გამოგზავნეთ ფოტო და მდებარეობა ნახევარი საათის განმავლობაში. თუ ვერ ასწრებთ, გამოგზავნეთ, როცა შეძლებთ:')
        }
      }
    }
    SpreadsheetApp.flush()
  } finally {
    lock.releaseLock()
  }
  for (const letter of letters) staffMail_(...letter)
}
