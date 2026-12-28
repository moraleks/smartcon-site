// Employees: their cards and documents. Another file of the same Apps Script project, after Code.gs and Files.gs.
// Everything sits in one private Drive folder: a spreadsheet of its own, so that access to the customer
// spreadsheet shows no employee data, and one folder per employee. Nothing is shared.
// Employees register themselves on staff.smartcon.ge. An account sees the pages when an administrator has
// approved its registration and the card with its verified email is active.
const STAFF_COLUMNS = ['ID','Email','Name','Phone','Position','Start date','Status','Drive folder','Created (UTC)','Updated (UTC)','Invited (UTC)',
  'Contract number','Home address','Registration waiting for approval (JSON)','Approved (UTC)','Role',
  'Manager of (JSON)','May set positions']
const PAPER_COLUMNS = ['ID','Employee','Kind','Valid until','Name','Type','Size','Uploaded (UTC)','Status','Drive file','Task']
const HISTORY_COLUMNS = ['Time (UTC)','Account','Action','Employee','Details']
const STAFF_COUNT = 300
const STAFF_WAITING = 50 // registrations waiting at once
const STAFF_SITE = 'https://staff.smartcon.ge/work'
const PAPER_COUNT = 200 // documents per employee
const PAPER_LIMIT = 1024 * MB // per employee
const COMPANY = 'company' // documents for everyone
const TASKS = 'tasks' // drawings and documents given with a task. They follow the task when it goes to another employee
const BRIEF_COUNT = 30 // per task

const staffRoot_ = () => keptFolder_('drive-staff-root','Smartcon - თანამშრომლები')
const staffFolder_ = s => keptFolder_('drive-staff-' + s[0],s[2],staffRoot_())
function staffBook_() {
  const store = PropertiesService.getScriptProperties()
  let id = store.getProperty('staff-book')
  if (!id) {
    id = Drive.Files.create({name:'თანამშრომლების ბაზა',mimeType:'application/vnd.google-apps.spreadsheet',parents:[staffRoot_()]},null,{fields:'id'}).id
    store.setProperty('staff-book',id)
  }
  return id
}

// Looked up on every sign-in, so it is kept in script properties and not read from the spreadsheet.
const staffKey_ = email => 'staff-' + hash_(email)
const isStaff_ = email => !!PropertiesService.getScriptProperties().getProperty(staffKey_(email))
// Who works under this employee: null when the administrator has not made them a manager.
const reports_ = s => s[16] ? JSON.parse(s[16]) : null
// What an employee may do besides their own work, as words: accountant or supplier, manager, titles. Kept for the menu shown at sign-in.
const rights_ = s => [s[15],s[16] && 'manager',s[17] && 'titles'].filter(Boolean).join(' ')
const roleKey_ = id => 'staff-role-' + id
function staffRole_(email) {
  const store = PropertiesService.getScriptProperties(), id = store.getProperty(staffKey_(email))
  return id && store.getProperty(roleKey_(id)) || ''
}
// The answer to a registration: pending, declined or nothing.
const waitKey_ = email => 'staff-wait-' + hash_(email)
const application_ = email => PropertiesService.getScriptProperties().getProperty(waitKey_(email)) || ''

// Leaves part of the daily mail quota for sign-in codes. What it reports is visible on the pages too.
function staffMail_(to, subject, body) {
  if (MailApp.getRemainingDailyQuota() <= 50) return
  try {
    MailApp.sendEmail({to,subject,name:'Smartcon',body})
  } catch {
    // The change itself is saved.
  }
}

// Any signed-in account may ask to be registered as an employee. It gives no access until an administrator approves.
function staffApply_(q, now, email) {
  const stamp = new Date(now).toISOString()
  const book = staffBook_()
  const cards = table_('Employees',STAFF_COLUMNS,book)
  const listed = cards.rows.filter(({values:s}) => s[6] !== 'deleted')
  const old = listed.find(({values:s}) => s[1] === email)
  const s = old ? old.values : [Utilities.getUuid(),email,q.data.name,'','','','pending','',stamp,'','','','','','','','','']
  if (s[13]) return {ok:true,application:'pending'}
  if (listed.filter(({values}) => values[13]).length >= STAFF_WAITING || (!old && listed.length >= STAFF_COUNT)) return {error:'limit'}
  if (s[6] === 'declined') {
    s[2] = q.data.name
    s[6] = 'pending'
  }
  // Kept apart from the card, so that what an administrator has entered stays as it is until the approval.
  s[13] = JSON.stringify(q.data)
  s[9] = stamp
  cards.write(old ? old.row : cards.next,s)
  PropertiesService.getScriptProperties().setProperty(waitKey_(email),'pending')
  const history = table_('History',HISTORY_COLUMNS,book)
  history.write(history.next,[stamp,email,'register',s[0],''])
  staffMail_(OWNER,'თანამშრომლის რეგისტრაცია ელოდება დადასტურებას',
    'თანამშრომლის კაბინეტში ახალი რეგისტრაციაა. სანახავად და დასადასტურებლად გახსენით:\n' + STAFF_SITE + '#work-people')
  return {ok:true,application:'pending'}
}

// Runs under the script lock, after process_ has confirmed the session. values is the row of the Accounts tab.
// trusted: this device has entered an emailed code. trust() remembers that for the session.
function staff_(q, now, values, trusted, trust) {
  const [email,,,,,account] = values
  const admin = values[10] === 'admin'
  const store = PropertiesService.getScriptProperties()
  const own = store.getProperty(staffKey_(email))
  if (q.action === 'staffApply') {
    if (q.account !== account) return {error:'session'}
    return admin || own ? {error:'exists'} : staffApply_(q,now,email)
  }
  if (!admin && !own) return {error:'admin'}
  if (q.action === 'staffCode' || q.action === 'staffVerify') {
    if (q.email !== email) return {error:'session'}
    const answer = challenge_(q,now)
    if (answer) return answer
    trust()
    return {ok:true}
  }
  // The short list for the administrator's own cabinet. It holds no contact details, so it needs no emailed code.
  if (q.action === 'staffNames') {
    if (!admin) return {error:'admin'}
    const book = store.getProperty('staff-book')
    return {ok:true,people:!book ? [] : table_('Employees',STAFF_COLUMNS,book).rows.map(({values:s}) => s)
      .filter(s => ['pending','active','ended'].includes(s[6])).map(s => ({name:s[2],position:s[4],status:s[13] ? 'pending' : s[6],role:s[15]}))}
  }
  if (!trusted) return {error:'confirm'}
  if (q.action === 'staffChat') {
    const book = store.getProperty('staff-book')
    const fresh = book && !(Number(store.getProperty('staff-chat') || 0) <= q.since)
    return {ok:true,messages:fresh ? messages_(book,admin ? OFFICE : own,q.since) : []}
  }
  if (['staffMark','staffDays','staffPhoto','staffPhotoLost','staffVerdict'].includes(q.action)) return attendance_(q,now,{admin,own,store,account})

  const stamp = new Date(now).toISOString()
  const book = staffBook_()
  const cards = table_('Employees',STAFF_COLUMNS,book)
  const papers = table_('Documents',PAPER_COLUMNS,book)
  const paper = p => ({id:p[0],staff:p[1],kind:p[2],until:p[3],name:p[4],size:Number(p[6]),time:p[7],task:p[10]})
  const ready = papers.rows.filter(({values:p}) => p[8] === 'ready')
  const note = (action, staff, details = '') => {
    const history = table_('History',HISTORY_COLUMNS,book)
    history.write(history.next,[stamp,email,action,staff,details])
  }
  const card = s => ({id:s[0],email:s[1],name:s[2],phone:readPhone_(s[3]),position:s[4],started:s[5],status:s[6],updated:s[9],
    contract:s[11],home:s[12],role:s[15],reports:reports_(s),titles:!!s[17],rights:rights_(s),
    documents:ready.filter(({values:p}) => p[1] === s[0]).map(({values:p}) => paper(p))})

  // What administrators see besides: the registration that waits for an answer.
  const full = s => ({...card(s),invited:s[10],registered:!!s[14],application:s[13] ? JSON.parse(s[13]) : null})

  const listed = cards.rows.filter(({values:s}) => s[6] !== 'deleted')
  const people = listed.filter(({values:s}) => ['active','ended'].includes(s[6])).map(({values:s}) => ({id:s[0],email:s[1],name:s[2],position:s[4],status:s[6]}))
  const briefs = tasks => {
    const ids = new Set(tasks.map(task => task.id))
    return ready.filter(({values:p}) => p[1] === TASKS && ids.has(p[10])).map(({values:p}) => paper(p))
  }
  // The task, when this account is the one who gives it: an administrator, or the manager who wrote it.
  const gave = id => {
    const found = id && workTable_('Tasks',book).items.find(({item}) => item.id === id)
    if (!found || admin) return found && found.item
    const boss = listed.find(({values:s}) => s[0] === own), under = boss && reports_(boss.values)
    return found.item.by === own && under && under.includes(found.item.staff) ? found.item : null
  }
  const changing = task => !!task && ['new','accepted','declined','returned'].includes(task.status)
  const company = () => ready.filter(({values:p}) => p[1] === COMPANY).map(({values:p}) => paper(p))
  if (q.action === 'staffMe') {
    // An administrator may look at the pages of any employee. Messages between employees are not part of them.
    const view = admin && q.staff
    const found = listed.find(({values:s}) => view ? s[0] === view && ['active','ended'].includes(s[6]) : s[0] === own && s[6] === 'active')
    if (!found) return {error:'missing'}
    if (view) note('view',view)
    // Colleagues are listed for the chat, without their contact details.
    const lists = workLists_(book,found.values[0],found.values[15],reports_(found.values))
    // Files that were sent with the tasks this manager has given.
    if (lists.crew) lists.crew.files = ready.filter(({values:p}) => p[10] && lists.crew.tasks.some(task => task.id === p[10] && task.by === found.values[0])).map(({values:p}) => paper(p))
    return {ok:true,account,employee:card(found.values),company:company(),...lists,attached:briefs([...lists.tasks,...lists.crew ? lists.crew.tasks : []]),
      noticed:store.getProperty(noticeKey_(found.values[0])) || '',days:days_(book,local_(now).slice(0,7),{own:found.values[0]},lists.projects),
      people:people.map(({id,name,position,status}) => ({id,name,position,status}))}
  }
  if (q.action === 'staffRead') {
    const given = p => {
      const task = p[10] && workTable_('Tasks',book).items.map(({item}) => item).find(item => item.id === p[10])
      if (!task) return false
      const boss = listed.find(({values:s}) => s[0] === own), under = boss && reports_(boss.values) || []
      return p[1] === TASKS ? task.staff === own || under.includes(task.staff) : under.includes(p[1]) && task.by === own
    }
    const found = ready.find(({values:p}) => p[0] === q.file && (admin || p[1] === own || p[1] === COMPANY || given(p)))
    if (!found) return {error:'missing'}
    const p = found.values
    if (!(Number.isSafeInteger(q.from) && q.from >= 0 && q.from < Number(p[6]))) return {error:'invalid'}
    if (!q.from) note('download',p[1],p[4])
    return {ok:true,name:p[4],size:Number(p[6]),drive:{read:p[9],from:q.from}}
  }

  if (q.action === 'staffAll') {
    if (!admin) return {error:'admin'}
    const lists = workLists_(book,'')
    return {ok:true,account,company:company(),...lists,attached:briefs(lists.tasks),people,
      employees:listed.map(({values:s}) => full(s))}
  }
  // Everything below changes something, so the page must belong to the signed-in account.
  if (q.account !== account) return {error:'session'}
  // Employees may add photos and files to the report of a task they have accepted, and take them back until it is sent.
  const openTask = id => !!id && workTable_('Tasks',book).items.some(({item}) => item.id === id && item.staff === own && ['accepted','returned'].includes(item.status))

  if (q.action === 'staffSave') {
    if (!admin) return {error:'admin'}
    const old = listed.find(({values:s}) => s[0] === q.staff)
    // Another window may have changed the card since this page loaded it.
    if (q.staff && (!old || old.values[9] !== q.updated)) return {error:'stale'}
    if (old && ['pending','declined'].includes(old.values[6])) return {error:'invalid'}
    if (!q.address || !q.name || !['active','ended'].includes(q.status)) return {error:'invalid'}
    if (listed.some(({values:s}) => s[1] === q.address && s[0] !== q.staff)) return {error:'exists'}
    if (!old && listed.length >= STAFF_COUNT) return {error:'full'}
    const before = old ? old.values.slice() : [Utilities.getUuid(),'','','','','','','',stamp,'','','','','','','','','']
    const next = before.slice()
    // Left as they are when the page does not send them.
    if (q.reports !== undefined) {
      if (q.reports && q.reports.some(id => id === next[0] || !listed.some(({values:s}) => s[0] === id))) return {error:'invalid'}
      next[16] = q.reports ? JSON.stringify(q.reports) : ''
    }
    if (q.titles !== undefined) next[17] = q.titles ? 'yes' : ''
    next.splice(1,6,q.address,q.name,q.phone,q.position,q.started,q.status)
    next[9] = stamp
    next.splice(11,2,q.contract,q.home)
    // A new address may belong to somebody else, so it has to be registered and approved again.
    if (before[1] !== q.address) next[10] = next[13] = next[14] = ''
    if (!old) next[7] = staffFolder_(next)
    else if (before[2] !== q.name) Drive.Files.update({name:q.name},next[7])
    next[15] = q.role
    cards.write(old ? old.row : cards.next,next)
    if (rights_(next)) store.setProperty(roleKey_(next[0]),rights_(next))
    else store.deleteProperty(roleKey_(next[0]))
    if (before[1]) store.deleteProperty(staffKey_(before[1]))
    if (before[1] && before[1] !== q.address) store.deleteProperty(waitKey_(before[1]))
    if (q.status === 'active' && next[14]) store.setProperty(staffKey_(q.address),next[0])
    note(old ? 'change' : 'add',next[0],STAFF_COLUMNS.filter((_,i) => (i > 0 && i < 7 || [11,12,15,16,17].includes(i)) && before[i] !== next[i]).join(', '))
    return {ok:true,employee:full(next)}
  }

  if (q.action === 'staffPosition') {
    // Nobody sets their own position, and employees only with the administrator's permission.
    const mine = listed.find(({values:s}) => s[0] === own)
    if (!admin && !(mine && mine.values[17] && q.staff !== own)) return {error:'admin'}
    const found = listed.find(({values:s}) => s[0] === q.staff && s[6] === 'active')
    if (!found || found.values[4] !== q.was) return {error:'stale'}
    found.values[4] = q.position
    found.values[9] = stamp
    cards.write(found.row,found.values)
    note('position',q.staff)
    return {ok:true,position:q.position}
  }

  if (q.action === 'staffApprove' || q.action === 'staffDecline') {
    if (!admin) return {error:'admin'}
    const found = listed.find(({values:s}) => s[0] === q.staff)
    if (!found || !found.values[13] || found.values[9] !== q.updated) return {error:'stale'}
    const s = found.values, sent = JSON.parse(s[13]), approve = q.action === 'staffApprove'
    s[13] = ''
    s[9] = stamp
    if (approve) {
      if (s[6] === 'pending') s[2] = sent.name
      s[3] = sent.phone
      s.splice(11,2,sent.contract,sent.home)
      s[6] = 'active'
      s[14] = stamp
      if (!s[7]) s[7] = staffFolder_(s)
    } else if (s[6] === 'pending') s[6] = 'declined'
    cards.write(found.row,s)
    if (approve) {
      store.setProperty(staffKey_(s[1]),s[0])
      store.deleteProperty(waitKey_(s[1]))
    } else store.setProperty(waitKey_(s[1]),'declined')
    note(approve ? 'approve' : 'decline',s[0])
    staffMail_(s[1],approve ? 'რეგისტრაცია დადასტურებულია' : 'რეგისტრაცია არ დადასტურდა','გამარჯობა, ' + s[2] + ',\n\n' + (approve
      ? 'თქვენი რეგისტრაცია დადასტურდა. კაბინეტში შესასვლელად გახსენით:\n' + STAFF_SITE
      : 'თქვენი რეგისტრაცია Smartcon-ის თანამშრომლის კაბინეტში არ დადასტურდა. თუ ეს შეცდომაა, დაუკავშირდით ადმინისტრაციას.'))
    return {ok:true,employee:full(s)}
  }

  if (q.action === 'staffFinish' || q.action === 'staffDrop') {
    const found = papers.rows.find(({values:p}) => p[0] === q.file)
    if (!found) return {error:'missing'}
    const p = found.values
    if (!admin && p[1] !== own && !(p[1] === TASKS && gave(p[10]))) return {error:'missing'}
    if (q.action === 'staffDrop') {
      if (p[8] === 'deleted') return {error:'missing'}
      if (!admin && p[8] === 'ready' && !(p[1] === TASKS ? changing(gave(p[10])) : openTask(p[10]))) return {error:'admin'}
      if (p[8] === 'ready') {
        trash_(p[9])
        note('delete document',p[1],p[4])
      }
      p[8] = 'deleted'
      papers.write(found.row,p)
      return {ok:true}
    }
    if (p[8] === 'ready') return {ok:true,file:paper(p)}
    // Removed while it was being sent.
    if (p[8] !== 'uploading') {
      trash_(p[9])
      return {error:'missing'}
    }
    if (Number(Drive.Files.get(p[9],{fields:'size'}).size) !== Number(p[6])) return {error:'invalid'}
    p[7] = stamp
    p[8] = 'ready'
    papers.write(found.row,p)
    note('add document',p[1],p[4])
    // A new task has its own letter. Files that come later need another one, once for files sent together.
    const task = p[1] === TASKS && gave(p[10]), person = task && ['accepted','returned'].includes(task.status) && people.find(s => s.id === task.staff && s.status === 'active')
    if (person && !ready.some(({values:r}) => r[10] === p[10] && r[1] === TASKS && r[0] !== p[0] && Date.parse(r[7]) > now - 10 * 60000)) {
      staffMail_(person.email,'დავალებას ფაილი დაემატა','გამარჯობა, ' + person.name + ',\n\nთქვენს დავალებას ახალი ფაილი დაემატა. სანახავად გახსენით:\n' + STAFF_SITE + '#work-tasks')
    }
    return {ok:true,file:paper(p)}
  }

  if (!['staffInvite','staffDelete','staffStart'].includes(q.action)) {
    const name = admin ? values[1] || 'ადმინისტრაცია' : people.find(p => p.id === own).name
    const mine = listed.find(({values:s}) => s[0] === own)
    return work_(q,now,{admin,own,role:mine ? mine.values[15] : '',reports:mine && reports_(mine.values),name,stamp,book,people,note,
      suppliers:listed.filter(({values:s}) => s[15] === 'supplier' && s[6] === 'active' && s[14]).map(({values:s}) => s[1])})
  }
  if (!admin && !(q.action === 'staffStart' && q.staff === own && q.kind === 'report' && openTask(q.task))
    && !(q.action === 'staffStart' && q.staff === TASKS && changing(gave(q.task)))) return {error:'admin'}
  if (q.staff === TASKS && !(q.action === 'staffStart' && changing(gave(q.task)))) return {error:'stale'}
  const chosen = q.staff === TASKS ? {values:[TASKS,'','','','','','',keptFolder_('drive-staff-tasks','დავალებების ფაილები',staffRoot_())]}
    : q.staff === COMPANY && q.action === 'staffStart'
    ? {values:[COMPANY,'','','','','','',keptFolder_('drive-staff-company','კომპანიის დოკუმენტები',staffRoot_())]}
    : listed.find(({values:s}) => s[0] === q.staff)
  if (!chosen) return {error:'missing'}
  const s = chosen.values
  if (q.action === 'staffInvite') {
    if (s[6] !== 'active' || s[14] || s[13]) return {error:'invalid'}
    // Leave part of the daily mail quota for sign-in codes.
    if (Date.parse(s[10]) > now - 10 * 60000 || MailApp.getRemainingDailyQuota() <= 50) return {error:'limit'}
    MailApp.sendEmail({to:s[1],subject:'მოწვევა Smartcon-ის თანამშრომლის კაბინეტში',name:'Smartcon',body:
      'გამარჯობა, ' + s[2] + ',\n\nSmartcon-მა თანამშრომლის კაბინეტი გაგიხსნათ. იქ თქვენს დავალებებს, დოკუმენტებსა და ანაზღაურებას ნახავთ.\n\n' +
      '1. გახსენით ' + STAFF_SITE + '#register\n2. დარეგისტრირდით ამ ელფოსტით: ' + s[1] +
      '\n3. დაელოდეთ ადმინისტრატორის დადასტურებას. პასუხს ელფოსტაზე მიიღებთ.\n\n' +
      'თუ მოწვევას არ ელოდით, უგულებელყავით ეს წერილი.'})
    s[10] = stamp
    cards.write(chosen.row,s)
    note('invite',s[0])
    return {ok:true,invited:stamp}
  }
  if (q.action === 'staffDelete') {
    // Only after the employment has ended or the registration was declined. The folder stays in the Drive trash for 30 days.
    if (!['ended','declined'].includes(s[6])) return {error:'invalid'}
    if (s[7]) trash_(s[7])
    papers.rows.filter(({values:p}) => p[1] === s[0] && p[8] !== 'deleted').forEach(p => {
      p.values[4] = ''
      p.values[8] = 'deleted'
      papers.write(p.row,p.values)
    })
    cards.write(chosen.row,[s[0],'','','','','','deleted','',s[8],stamp,'','','','','','','',''])
    for (const key of [staffKey_(s[1]),waitKey_(s[1]),roleKey_(s[0]),noticeKey_(s[0]),'drive-staff-photos-' + s[0]]) store.deleteProperty(key)
    store.deleteProperty('drive-staff-' + s[0])
    note('delete',s[0])
    return {ok:true}
  }
  if (q.action !== 'staffStart' || !s[7]) return {error:'invalid'}

  if (!(Number.isSafeInteger(q.size) && q.size > 0)) return {error:'invalid'}
  if (q.size > FILE_LIMIT) return {error:'size'}
  // Give up on uploads that were never completed.
  papers.rows.filter(({values:p}) => p[8] === 'uploading' && Date.parse(p[7]) <= now - UPLOAD_TIME).forEach(p => {
    trash_(p.values[9])
    p.values[8] = 'deleted'
    papers.write(p.row,p.values)
  })
  const held = papers.rows.filter(({values:p}) => p[1] === s[0] && p[8] !== 'deleted' && (p[1] !== TASKS || p[10] === q.task))
  if (held.length >= (s[0] === TASKS ? BRIEF_COUNT : PAPER_COUNT) || held.reduce((sum,{values:p}) => sum + Number(p[6]),0) + q.size > PAPER_LIMIT) return {error:'full'}
  const drive = Drive.Files.generateIds({count:1,space:'drive',type:'files'}).ids[0]
  const id = Utilities.getUuid()
  papers.write(papers.next,[id,s[0],q.kind,q.until,q.name,q.type,q.size,stamp,'uploading',drive,q.task || ''])
  return {ok:true,file:id,drive:{create:{id:drive,name:q.name,mimeType:q.type,parents:[s[7]]},size:q.size}}
}
