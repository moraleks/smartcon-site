// Projects, tasks, materials, pay and messages of the employees. Used by Staff.gs, in the same spreadsheet.
const WORK_COLUMNS = {
  Projects:['ID','Name','Description','Address','Start','End','Status','Stages (JSON)','Members (JSON)','Updated (UTC)'],
  Tasks:['ID','Project','Employee','Title','Details','Start','Due','Pay','Status','Comment','Report','Hours','Reported (UTC)','Updated (UTC)'],
  Materials:['ID','Employee','Project','Material','Amount','Needed by','Status','Comment','Requested (UTC)','Received (UTC)','Updated (UTC)'],
  Pay:['ID','Employee','Kind','Amount','Date','Status','Note','Task','Updated (UTC)'],
  Messages:['ID','Time (ms)','From','Name','To','Text']
}
const WORK_KEYS = {
  Projects:['id','name','text','address','start','end','status','stages','members','updated'],
  Tasks:['id','project','staff','title','text','start','due','pay','status','comment','report','hours','reported','updated'],
  Materials:['id','staff','project','text','amount','until','status','comment','time','received','updated'],
  Pay:['id','staff','kind','amount','date','status','note','task','updated']
}
const WORK_LIMIT = 5000 // rows per tab
const OFFICE = 'office' // all administrators share one address in the messages

function workTable_(name, book) {
  const keys = WORK_KEYS[name], json = ['stages','members']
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

// What one employee may see, or everything when own is empty.
function workLists_(book, own) {
  const list = name => workTable_(name,book).items.map(({item}) => item).filter(item => item.status !== 'deleted')
  const mine = item => !own || item.staff === own
  const tasks = list('Tasks')
  const projects = list('Projects').filter(p => !own || p.members.includes(own) || tasks.some(task => task.project === p.id && task.staff === own))
  const seen = new Set(projects.map(p => p.id))
  return {projects,tasks:tasks.filter(mine),materials:list('Materials').filter(mine),pay:list('Pay').filter(mine),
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

function work_(q, now, {admin,own,name,stamp,book,people,note}) {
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
    return save({staff:own,...data,status:'requested',comment:'',time:stamp,received:''})
  }
  if (['staffTaskAnswer','staffTaskReport','staffGot'].includes(q.action)) {
    if (!old || old.item.staff !== own) return {error:'missing'}
    const from = {staffTaskAnswer:['new'],staffTaskReport:['accepted','returned'],staffGot:['approved']}[q.action]
    if (!from.includes(old.item.status)) return {error:'stale'}
    if (q.action === 'staffTaskAnswer') return save({status:data.status,comment:data.comment})
    if (q.action === 'staffTaskReport') return save({status:'reported',report:data.report,hours:data.hours,reported:stamp})
    return save({status:'received',received:stamp})
  }

  if (!admin) return {error:'admin'}
  if (q.action === 'staffProject') {
    if (data.members.some(id => !people.some(p => p.id === id))) return {error:'invalid'}
    return save(data)
  }
  if (q.action === 'staffTask') {
    // Approved work has already been counted in the pay.
    if (old && old.item.status === 'approved') return {error:'stale'}
    if (data.status === 'cancelled') return old ? save({status:'cancelled'}) : {error:'invalid'}
    if (!active(data.staff) || !project(data.project)) return {error:'invalid'}
    // A report that is waiting has to be answered first, so that it is not lost.
    if (old && old.item.status === 'reported') return {error:'stale'}
    // Changed terms, or another employee, need a new answer.
    const same = old && ['staff','project','title','text','start','due','pay'].every(key => old.item[key] === data[key])
    if (same) return {ok:true,item:old.item}
    const result = save({...data,status:'new',comment:'',report:'',hours:'',reported:''})
    const person = active(data.staff)
    if (MailApp.getRemainingDailyQuota() > 50) {
      try {
        MailApp.sendEmail({to:person.email,subject:old ? 'დავალება შეიცვალა' : 'ახალი დავალება',name:'Smartcon',body:
          'გამარჯობა, ' + person.name + ',\n\n' + (old ? 'თქვენი დავალება შეიცვალა.' : 'ახალი დავალება გაქვთ.') +
          '\n\nდეტალების სანახავად და პასუხის გასაცემად გახსენით:\nhttps://smartcon.ge/account#work-tasks'})
      } catch {
        // The task is saved and visible in the cabinet.
      }
    }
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
    if (!old || old.item.status !== 'requested') return {error:'stale'}
    return save({status:data.status,comment:data.comment})
  }
  if (q.action === 'staffPay') {
    if (data.status === 'deleted') return old ? save({status:'deleted'}) : {error:'invalid'}
    if (!old && !active(data.staff)) return {error:'invalid'}
    if (old) return save({kind:old.item.kind === 'task' ? 'task' : data.kind,amount:data.amount,date:data.date,status:data.status,note:data.note})
    return save({...data,task:''})
  }
  return {error:'invalid'}
}
