// Projects, tasks, materials, pay and messages of the employees. Used by Staff.gs, in the same spreadsheet.
const WORK_COLUMNS = {
  Projects:['ID','Name','Description','Address','Start','End','Status','Stages (JSON)','Members (JSON)','Updated (UTC)','Order days before installation','Planned materials (JSON)',
    'Site lead','Coordinates','Work from','Work until','Work days (1 is Monday)','Attendance since'],
  Tasks:['ID','Project','Employee','Title','Details','Start','Due','Pay','Status','Comment','Report','Hours','Reported (UTC)','Updated (UTC)','Given by'],
  Materials:['ID','Employee','Project','Planned material','Material','Quantity','Unit','Installation','Deliver on','Deliver at','Address','Order by','Status','Comment','Requested (UTC)','Received (UTC)','Updated (UTC)'],
  Pay:['ID','Employee','Kind','Amount','Date','Status','Note','Task','Updated (UTC)'],
  Messages:['ID','Time (ms)','From','Name','To','Text']
}
const WORK_KEYS = {
  Projects:['id','name','text','address','start','end','status','stages','members','updated','lead','plan','head','place','from','to','days','since'],
  Tasks:['id','project','staff','title','text','start','due','pay','status','comment','report','hours','reported','updated','by'],
  Materials:['id','staff','project','plan','text','amount','unit','install','until','hour','address','order','status','comment','time','received','updated'],
  Pay:['id','staff','kind','amount','date','status','note','task','updated']
}
const WORK_LIMIT = 5000 // rows per tab
const OFFICE = 'office' // all administrators share one address in the messages

function workTable_(name, book) {
  const keys = WORK_KEYS[name], json = name === 'Projects' ? ['stages','members','plan'] : []
  const table = table_(name,WORK_COLUMNS[name],book)
  return {
    items:table.rows.map(({row,values}) => ({row,item:Object.fromEntries(keys.map((key,i) =>
      [key,json.includes(key) ? JSON.parse(values[i] || '[]') : String(values[i])]))})),
    next:table.next,
    write(row, item) {
      table.write(row,keys.map(key => json.includes(key) ? JSON.stringify(item[key]) : item[key]))
      return item
    }
  }
}

const lineTotal_ = (materials, line) => Math.round(materials.filter(m => m.plan === line && m.status !== 'declined').reduce((sum,m) => sum + Number(m.amount),0) * 1000) / 1000

// Where a manager may give tasks: they or somebody under them must be on the project.
const crewProject_ = (p, own, reports) => p.status === 'active' && p.members.some(id => id === own || reports.includes(id))

// What one employee may see, or everything when own is empty. The role adds the lists it works with.
function workLists_(book, own, role, reports) {
  const list = name => workTable_(name,book).items.map(({item}) => item).filter(item => item.status !== 'deleted')
  const mine = item => !own || item.staff === own
  const tasks = list('Tasks')
  const projects = list('Projects').filter(p => !own || p.members.includes(own) || tasks.some(task => task.project === p.id && task.staff === own))
  const seen = new Set(projects.map(p => p.id))
  const materials = list('Materials'), pay = list('Pay')
  // How much of the plan everybody has asked for. Employees do not see each other's requests.
  if (own) for (const p of projects) p.plan = p.plan.map(line => ({...line,asked:lineTotal_(materials,line.id)}))
  return {projects,tasks:tasks.filter(mine),materials:materials.filter(mine),pay:pay.filter(mine),
    ...role === 'accountant' ? {payroll:pay} : {},
    ...role === 'supplier' ? {buying:{materials,projects:list('Projects').map(({id,name,address,status,lead,plan}) => ({id,name,address,status,lead,plan}))}} : {},
    // A manager sees the tasks of the people under them without the pay, and the projects these people are on.
    ...reports ? {crew:{people:reports,tasks:tasks.filter(task => reports.includes(task.staff)).map(({pay:_,...task}) => task),projects:list('Projects').map(p => ({id:p.id,name:p.name,open:crewProject_(p,own,reports)}))
      .filter(p => p.open || tasks.some(task => task.project === p.id && reports.includes(task.staff)))}} : {},
    // Colleagues' work on the same projects, for the calendar: no pay, comments or reports.
    team:own ? tasks.filter(task => task.staff !== own && seen.has(task.project) && !['declined','cancelled'].includes(task.status))
      .map(({id,project,staff,title,start,due}) => ({id,project,staff,title,start,due})) : []}
}

// Runs without the script lock, so an open chat never slows down sign-in. It only reads.
function messages_(book, me, since) {
  const sheet = SpreadsheetApp.openById(book).getSheetByName('Messages')
  const last = sheet ? sheet.getLastRow() : 0
  if (last < 2) return []
  const first = Math.max(2,last - 999)
  return sheet.getRange(first,1,last - first + 1,6).getValues()
    .filter(([,time,from,,to]) => Number(time) > since && (to === 'all' || from === me || to === me))
    .slice(-300).map(([id,time,from,name,to,text]) => ({id:String(id),time:Number(time),from:String(from),name:String(name),to:String(to),text:String(text)}))
}

function work_(q, now, {admin,own,role,reports,name,stamp,book,people,note,suppliers}) {
  const me = admin ? OFFICE : own
  const active = id => people.find(p => p.id === id && p.status === 'active')
  if (q.action === 'staffSay') {
    if (!q.text || !(q.to === 'all' || (q.to !== me && (q.to === OFFICE || active(q.to))))) return {error:'invalid'}
    const table = table_('Messages',WORK_COLUMNS.Messages,book)
    const message = {id:Utilities.getUuid(),time:now,from:me,name,to:q.to,text:q.text}
    table.write(table.next,[message.id,now,me,name,q.to,q.text])
    PropertiesService.getScriptProperties().setProperty('staff-chat',String(now))
    return {ok:true,message}
  }

  const sheet = {staffProject:'Projects',staffTask:'Tasks',staffTaskAnswer:'Tasks',staffTaskReport:'Tasks',staffTaskReview:'Tasks',
    staffAsk:'Materials',staffMaterial:'Materials',staffGot:'Materials',staffPay:'Pay'}[q.action]
  if (!sheet) return {error:'invalid'}
  const table = workTable_(sheet,book)
  const old = q.id && table.items.find(({item}) => item.id === q.id && item.status !== 'deleted')
  // Another window or person may have changed the entry since this page loaded it.
  if (q.id && (!old || old.item.updated !== q.updated)) return {error:'stale'}
  if (!q.id && table.items.length >= WORK_LIMIT) return {error:'full'}
  const project = id => workTable_('Projects',book).items.find(({item}) => item.id === id && item.status !== 'deleted')
  const save = change => {
    const item = {...old ? old.item : {id:Utilities.getUuid()},...change,updated:stamp}
    table.write(old ? old.row : table.next,item)
    note(q.action,item.staff || item.id,item.status || '')
    return {ok:true,item}
  }
  const {data} = q

  if (q.action === 'staffAsk') {
    if (admin || !own) return {error:'admin'}
    if (!workLists_(book,own).projects.some(p => p.id === data.project)) return {error:'invalid'}
    const {item:p} = project(data.project)
    const line = data.plan && p.plan.find(l => l.id === data.plan)
    if (data.plan && !line) return {error:'stale'}
    // The last day to order: so many days before the installation.
    const order = new Date(Date.parse(data.install) - Number(p.lead) * 86400000).toISOString().slice(0,10)
    const result = save({staff:own,...data,...line ? {text:line.name,unit:line.unit} : {},order,status:'requested',comment:'',time:stamp,received:''})
    for (const to of suppliers) {
      staffMail_(to,'ახალი მასალის მოთხოვნა','გამარჯობა,\n\nთანამშრომელმა მასალა მოითხოვა. შეკვეთის ბოლო დღე: ' + order.split('-').reverse().join('.') +
        '\n\nდეტალების სანახავად გახსენით:\n' + STAFF_SITE + '#work-buying')
    }
    return result
  }
  if (['staffTaskAnswer','staffTaskReport','staffGot'].includes(q.action)) {
    if (!old || old.item.staff !== own) return {error:'missing'}
    const from = {staffTaskAnswer:['new'],staffTaskReport:['accepted','returned'],staffGot:['approved']}[q.action]
    if (!from.includes(old.item.status)) return {error:'stale'}
    // The manager who gave the task hears of the answer. Administrators see it on their page.
    const boss = sheet === 'Tasks' && active(old.item.by)
    const tell = subject => { if (boss) staffMail_(boss.email,subject,'გამარჯობა, ' + boss.name + ',\n\nთქვენს დავალებაზე პასუხია.\n\nდეტალების სანახავად გახსენით:\n' + STAFF_SITE + '#work-crew') }
    if (q.action === 'staffTaskAnswer') {
      tell(data.status === 'accepted' ? 'თანამშრომელმა დავალება მიიღო' : 'თანამშრომელმა დავალება უარყო')
      return save({status:data.status,comment:data.comment})
    }
    if (q.action === 'staffTaskReport') {
      tell('შესრულების რეპორტი შესამოწმებელია')
      return save({status:'reported',report:data.report,hours:data.hours,reported:stamp})
    }
    return save({status:'received',received:stamp})
  }

  // A manager gives tasks to the people under them, and changes, cancels and reviews only the ones they gave.
  const under = id => !!reports && reports.includes(id)
  const leads = !admin && (q.action === 'staffTask' && (old || under(data.staff)) || q.action === 'staffTaskReview' && old) && (!old || old.item.by === own && under(old.item.staff))
  const allowed = admin || leads || (q.action === 'staffMaterial' && role === 'supplier') || (q.action === 'staffPay' && role === 'accountant')
  if (!allowed) return {error:'admin'}
  if (q.action === 'staffProject') {
    if (data.members.some(id => !people.some(p => p.id === id)) || (data.head && !data.members.includes(data.head))) return {error:'invalid'}
    // Days before the working hours were entered are never shown as unmarked.
    const since = !data.from ? '' : old && old.item.from && old.item.since || local_(now).slice(0,10)
    return save({...data,since})
  }
  if (q.action === 'staffTask') {
    // Approved work has already been counted in the pay.
    if (old && old.item.status === 'approved') return {error:'stale'}
    if (data.status === 'cancelled') return old ? save({status:'cancelled'}) : {error:'invalid'}
    if (!active(data.staff) || !project(data.project)) return {error:'invalid'}
    if (leads) {
      // Money is decided by the administrator and the accountant.
      if (data.pay || !under(data.staff) || !crewProject_(project(data.project).item,own,reports)) return {error:'admin'}
    }
    // A report that is waiting has to be answered first, so that it is not lost.
    if (old && old.item.status === 'reported') return {error:'stale'}
    // Changed terms, or another employee, need a new answer.
    const same = old && ['staff','project','title','text','start','due','pay'].every(key => old.item[key] === data[key])
    if (same) return {ok:true,item:old.item}
    const result = save({...data,status:'new',comment:'',report:'',hours:'',reported:'',by:me})
    const person = active(data.staff)
    staffMail_(person.email,old ? 'დავალება შეიცვალა' : 'ახალი დავალება',
      'გამარჯობა, ' + person.name + ',\n\n' + (old ? 'თქვენი დავალება შეიცვალა.' : 'ახალი დავალება გაქვთ.') +
      '\n\nდეტალების სანახავად და პასუხის გასაცემად გახსენით:\n' + STAFF_SITE + '#work-tasks')
    return result
  }
  if (q.action === 'staffTaskReview') {
    if (!old || old.item.status !== 'reported') return {error:'stale'}
    if (data.status === 'approved' && Number(old.item.pay) > 0) {
      const pay = workTable_('Pay',book)
      pay.write(pay.next,{id:Utilities.getUuid(),staff:old.item.staff,kind:'task',amount:old.item.pay,date:stamp.slice(0,10),
        status:'expected',note:old.item.title,task:old.item.id,updated:stamp})
    }
    return save({status:data.status,comment:data.comment})
  }
  if (q.action === 'staffMaterial') {
    const from = {ordered:['requested'],approved:['requested','ordered'],declined:['requested','ordered']}[data.status]
    if (!old || !from.includes(old.item.status)) return {error:'stale'}
    return save({status:data.status,comment:data.comment})
  }
  if (q.action === 'staffPay') {
    if (data.status === 'deleted') return old ? save({status:'deleted'}) : {error:'invalid'}
    if (!old && (!data.rows || !active(data.staff))) return {error:'invalid'}
    if (old && data.rows) return {error:'invalid'}
    if (old) return save({kind:old.item.kind === 'task' ? 'task' : data.kind,amount:data.amount,date:data.date,status:data.status,note:data.note})
    if (table.items.length + data.rows.length > WORK_LIMIT) return {error:'full'}
    // Salary, bonus, fine and the rest are entered together, one row for each.
    const items = data.rows.map((row,i) => table.write(table.next + i,
      {id:Utilities.getUuid(),staff:data.staff,...row,date:data.date,status:data.status,task:'',updated:stamp}))
    note(q.action,data.staff,data.rows.map(row => row.kind).join(', '))
    return {ok:true,items}
  }
  return {error:'invalid'}
}
