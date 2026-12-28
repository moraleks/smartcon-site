// Employees: their cards and documents. Another file of the same Apps Script project, after Code.gs and Files.gs.
// Everything sits in one private Drive folder: a spreadsheet of its own, so that access to the customer
// spreadsheet shows no employee data, and one folder per employee. Nothing is shared.
// An account belongs to an employee when its verified email is on an active card.
const STAFF_COLUMNS = ['ID','Email','Name','Phone','Position','Start date','Status','Drive folder','Created (UTC)','Updated (UTC)','Invited (UTC)']
const PAPER_COLUMNS = ['ID','Employee','Kind','Valid until','Name','Type','Size','Uploaded (UTC)','Status','Drive file']
const HISTORY_COLUMNS = ['Time (UTC)','Account','Action','Employee','Details']
const STAFF_COUNT = 300
const PAPER_COUNT = 200 // documents per employee
const PAPER_LIMIT = 1024 * MB // per employee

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

// Runs under the script lock, after process_ has confirmed the session. values is the row of the Accounts tab.
// trusted: this device has entered an emailed code. trust() remembers that for the session.
function staff_(q, now, values, trusted, trust) {
  const [email,,,,,account] = values
  const admin = values[10] === 'admin'
  const store = PropertiesService.getScriptProperties()
  const own = store.getProperty(staffKey_(email))
  if (!admin && !own) return {error:'admin'}
  if (q.action === 'staffCode' || q.action === 'staffVerify') {
    if (q.email !== email) return {error:'session'}
    const answer = challenge_(q,now)
    if (answer) return answer
    trust()
    return {ok:true}
  }
  if (!trusted) return {error:'confirm'}

  const stamp = new Date(now).toISOString()
  const book = staffBook_()
  const cards = table_('Employees',STAFF_COLUMNS,book)
  const papers = table_('Documents',PAPER_COLUMNS,book)
  const paper = p => ({id:p[0],staff:p[1],kind:p[2],until:p[3],name:p[4],size:Number(p[6]),time:p[7]})
  const ready = papers.rows.filter(({values:p}) => p[8] === 'ready')
  const note = (action, staff, details = '') => {
    const history = table_('History',HISTORY_COLUMNS,book)
    history.write(history.next,[stamp,email,action,staff,details])
  }
  const card = s => ({id:s[0],email:s[1],name:s[2],phone:s[3],position:s[4],started:s[5],status:s[6],updated:s[9],
    documents:ready.filter(({values:p}) => p[1] === s[0]).map(({values:p}) => paper(p))})

  if (q.action === 'staffMe') {
    const found = cards.rows.find(({values:s}) => s[0] === own && s[6] === 'active')
    return found ? {ok:true,employee:card(found.values)} : {error:'missing'}
  }
  if (q.action === 'staffRead') {
    const found = ready.find(({values:p}) => p[0] === q.file && (admin || p[1] === own))
    if (!found) return {error:'missing'}
    const p = found.values
    if (!(Number.isSafeInteger(q.from) && q.from >= 0 && q.from < Number(p[6]))) return {error:'invalid'}
    if (!q.from) note('download',p[1],p[4])
    return {ok:true,name:p[4],size:Number(p[6]),drive:{read:p[9],from:q.from}}
  }

  if (!admin) return {error:'admin'}
  const listed = cards.rows.filter(({values:s}) => s[6] !== 'deleted')
  if (q.action === 'staffAll') {
    const sheet = SpreadsheetApp.openById(BOOK).getSheetByName('Accounts')
    const registered = new Set(sheet.getRange(2,1,sheet.getLastRow() - 1,1).getValues().map(([address]) => address))
    return {ok:true,account,employees:listed.map(({values:s}) => ({...card(s),invited:s[10],registered:registered.has(s[1])}))}
  }
  // Everything below changes something, so the page must belong to the signed-in account.
  if (q.account !== account) return {error:'session'}

  if (q.action === 'staffSave') {
    const old = listed.find(({values:s}) => s[0] === q.staff)
    // Another window may have changed the card since this page loaded it.
    if (q.staff && (!old || old.values[9] !== q.updated)) return {error:'stale'}
    if (!q.address || !q.name || !['active','ended'].includes(q.status)) return {error:'invalid'}
    if (listed.some(({values:s}) => s[1] === q.address && s[0] !== q.staff)) return {error:'exists'}
    if (!old && listed.length >= STAFF_COUNT) return {error:'full'}
    const before = old ? old.values.slice() : [Utilities.getUuid(),'','','','','','','',stamp,'','']
    const next = before.slice()
    next.splice(1,6,q.address,q.name,q.phone,q.position,q.started,q.status)
    next[9] = stamp
    if (before[1] !== q.address) next[10] = ''
    if (!old) next[7] = staffFolder_(next)
    else if (before[2] !== q.name) Drive.Files.update({name:q.name},next[7])
    cards.write(old ? old.row : cards.next,next)
    if (before[1]) store.deleteProperty(staffKey_(before[1]))
    if (q.status === 'active') store.setProperty(staffKey_(q.address),next[0])
    note(old ? 'change' : 'add',next[0],STAFF_COLUMNS.slice(1,7).filter((_,i) => before[i + 1] !== next[i + 1]).join(', '))
    return {ok:true,employee:{...card(next),invited:next[10]}}
  }

  if (q.action === 'staffFinish' || q.action === 'staffDrop') {
    const found = papers.rows.find(({values:p}) => p[0] === q.file)
    if (!found) return {error:'missing'}
    const p = found.values
    if (q.action === 'staffDrop') {
      if (p[8] === 'deleted') return {error:'missing'}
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
    return {ok:true,file:paper(p)}
  }

  const chosen = listed.find(({values:s}) => s[0] === q.staff)
  if (!chosen) return {error:'missing'}
  const s = chosen.values
  if (q.action === 'staffInvite') {
    if (s[6] !== 'active') return {error:'invalid'}
    // Leave part of the daily mail quota for sign-in codes.
    if (Date.parse(s[10]) > now - 10 * 60000 || MailApp.getRemainingDailyQuota() <= 50) return {error:'limit'}
    MailApp.sendEmail({to:s[1],subject:'მოწვევა Smartcon-ის თანამშრომლის კაბინეტში',name:'Smartcon',body:
      'გამარჯობა, ' + s[2] + ',\n\nSmartcon-მა თანამშრომლის კაბინეტი გაგიხსნათ. იქ თქვენს ბარათსა და სამუშაო დოკუმენტებს ნახავთ.\n\n' +
      '1. გახსენით https://smartcon.ge/account#register\n2. დარეგისტრირდით ამ ელფოსტით: ' + s[1] +
      '\n3. მენიუში აირჩიეთ „ჩემი სამუშაო“\n\nთუ ამ ელფოსტით ანგარიში უკვე გაქვთ, უბრალოდ შედით.\n' +
      'თუ მოწვევას არ ელოდით, უგულებელყავით ეს წერილი.'})
    s[10] = stamp
    cards.write(chosen.row,s)
    note('invite',s[0])
    return {ok:true,invited:stamp}
  }
  if (q.action === 'staffDelete') {
    // Only after the employment has ended. The folder stays in the Drive trash for 30 days.
    if (s[6] !== 'ended') return {error:'invalid'}
    trash_(s[7])
    papers.rows.filter(({values:p}) => p[1] === s[0] && p[8] !== 'deleted').forEach(p => {
      p.values[4] = ''
      p.values[8] = 'deleted'
      papers.write(p.row,p.values)
    })
    cards.write(chosen.row,[s[0],'','','','','','deleted','',s[8],stamp,''])
    store.deleteProperty('drive-staff-' + s[0])
    note('delete',s[0])
    return {ok:true}
  }
  if (q.action !== 'staffStart') return {error:'invalid'}

  if (!(Number.isSafeInteger(q.size) && q.size > 0)) return {error:'invalid'}
  if (q.size > FILE_LIMIT) return {error:'size'}
  // Give up on uploads that were never completed.
  papers.rows.filter(({values:p}) => p[8] === 'uploading' && Date.parse(p[7]) <= now - UPLOAD_TIME).forEach(p => {
    trash_(p.values[9])
    p.values[8] = 'deleted'
    papers.write(p.row,p.values)
  })
  const held = papers.rows.filter(({values:p}) => p[1] === s[0] && p[8] !== 'deleted')
  if (held.length >= PAPER_COUNT || held.reduce((sum,{values:p}) => sum + Number(p[6]),0) + q.size > PAPER_LIMIT) return {error:'full'}
  const drive = Drive.Files.generateIds({count:1,space:'drive',type:'files'}).ids[0]
  const id = Utilities.getUuid()
  papers.write(papers.next,[id,s[0],q.kind,q.until,q.name,q.type,q.size,stamp,'uploading',drive])
  return {ok:true,file:id,drive:{create:{id:drive,name:q.name,mimeType:q.type,parents:[s[7]]},size:q.size}}
}
