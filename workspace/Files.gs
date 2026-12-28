// Customer documents. A second file of the same Apps Script project as Code.gs.
// Files live in the owner's Drive as Smartcon documents / customer email / project. Nothing is shared:
// visitors reach a file only through the server, after the checks below.
// Needs the advanced Drive service and the permissions listed in appsscript.json.
const MB = 1024 * 1024
const FILE_LIMIT = 50 * MB
const ACCOUNT_LIMIT = 500 * MB
const DAY_LIMIT = 1000 * MB // uploads per account in 24 hours, because deleted files stay in the Drive trash for 30 days
const TOTAL_LIMIT = 500 * 1024 * MB // all customers together
const FILE_COUNT = 200
const PROJECT_COUNT = 30
const UPLOAD_TIME = 24 * HOUR
const PROJECT_COLUMNS = ['ID','Account','Name','Created (UTC)','Drive folder','Status']
const FILE_COLUMNS = ['ID','Account','Project','Name','Type','Size','Uploaded (UTC)','Status','Drive file']

function table_(name, columns, id = BOOK) {
  const book = SpreadsheetApp.openById(id)
  const sheet = book.getSheetByName(name) || book.insertSheet(name)
  if (!sheet.getLastRow()) sheet.appendRow(columns)
  const count = sheet.getLastRow() - 1
  const [heads,...rows] = sheet.getRange(1,1,count + 1,columns.length).getValues()
  // Columns were added since this tab was made.
  if (heads[columns.length - 1] === '') sheet.getRange(1,1,1,columns.length).setValues([columns])
  return {
    rows:rows.map((values,i) => ({row:i + 2,values})),
    // Text format keeps names that begin with a formula marker literal.
    write(row, values) {
      if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(),100)
      sheet.getRange(row,1,1,columns.length).setNumberFormat('@').setValues([values.map(String)])
    },
    next:count + 2
  }
}

function folder_(name, parent) {
  return Drive.Files.create({name,mimeType:'application/vnd.google-apps.folder',...parent ? {parents:[parent]} : {}},null,{fields:'id'}).id
}

// Remembers the folder in script properties, so renaming or moving it in Drive does no harm.
function keptFolder_(key, name, parent) {
  const store = PropertiesService.getScriptProperties()
  let id = store.getProperty(key)
  if (!id) {
    id = folder_(name,parent)
    store.setProperty(key,id)
  }
  return id
}

function trash_(id) {
  try {
    Drive.Files.update({trashed:true},id)
  } catch (error) {
    // Already gone, for example removed in Drive by the owner.
    if (!/not found/i.test(String(error))) throw error
  }
}

// The projects of one account, or of everyone when no account is given. Each entry has its sheet row and values.
function projects_(account) {
  return table_('Projects',PROJECT_COLUMNS).rows.filter(({values:p}) => p[5] === 'ready' && (!account || p[1] === account))
}

// Runs under the script lock, after process_ has confirmed the session. values is the row of the Accounts tab.
function documents_(q, now, values) {
  const account = values[5]
  const admin = values[10] === 'admin'
  const stamp = new Date(now).toISOString()
  const files = table_('Files',FILE_COLUMNS)
  const ready = files.rows.filter(({values:f}) => f[7] === 'ready')
  const project = p => ({id:p[0],name:p[2]})
  const file = f => ({id:f[0],project:f[2],name:f[3],size:Number(f[5]),time:f[6]})

  if (q.action === 'docAll') {
    if (!admin) return {error:'admin'}
    const live = projects_()
    const sheet = SpreadsheetApp.openById(BOOK).getSheetByName('Accounts')
    const people = sheet.getRange(2,1,sheet.getLastRow() - 1,9).getValues()
    return {ok:true,customers:people.map(p => ({email:p[0],name:p[1],phone:readPhone_(p[8]),
      projects:live.filter(({values:r}) => r[1] === p[5]).map(r => project(r.values)),
      files:ready.filter(({values:f}) => f[1] === p[5]).map(f => file(f.values))})).filter(p => p.files.length)}
  }
  if (q.action === 'docRead') {
    const found = ready.find(({values:f}) => f[0] === q.file && (admin || f[1] === account))
    if (!found) return {error:'missing'}
    const f = found.values
    if (!(Number.isSafeInteger(q.from) && q.from >= 0 && q.from < Number(f[5]))) return {error:'invalid'}
    return {ok:true,name:f[3],size:Number(f[5]),drive:{read:f[8],from:q.from}}
  }

  const own = projects_(account)
  const mine = files.rows.filter(({values:f}) => f[1] === account)
  if (q.action === 'docList') {
    const kept = mine.filter(({values:f}) => f[7] === 'ready').map(f => file(f.values))
    return {ok:true,account,projects:own.map(p => project(p.values)),files:kept,
      used:kept.reduce((sum,f) => sum + f.size,0),limit:ACCOUNT_LIMIT}
  }

  // Everything below changes something, so the page must belong to the signed-in account.
  if (q.account !== account) return {error:'session'}
  if (q.action === 'docFinish') {
    const found = mine.find(({values:f}) => f[0] === q.file)
    if (!found) return {error:'missing'}
    const f = found.values
    if (f[7] === 'ready') return {ok:true,file:file(f)}
    // The customer removed the file or its project while it was being sent.
    if (f[7] !== 'uploading') {
      trash_(f[8])
      return {error:'missing'}
    }
    if (Number(Drive.Files.get(f[8],{fields:'size'}).size) !== Number(f[5])) return {error:'invalid'}
    f[6] = stamp
    f[7] = 'ready'
    files.write(found.row,f)
    return {ok:true,file:file(f)}
  }
  if (q.action === 'docDelete') {
    const found = mine.find(({values:f}) => f[0] === q.file && f[7] !== 'deleted')
    if (!found) return {error:'missing'}
    if (found.values[7] === 'ready') trash_(found.values[8])
    found.values[7] = 'deleted'
    files.write(found.row,found.values)
    return {ok:true}
  }

  const projects = table_('Projects',PROJECT_COLUMNS)
  const taken = own.some(({values:p}) => p[2] === q.name && p[0] !== q.project)
  if (q.action === 'docAddProject') {
    if (taken) return {error:'exists'}
    if (own.length >= PROJECT_COUNT) return {error:'full'}
    const root = keptFolder_('drive-root','Smartcon - მომხმარებლების დოკუმენტები')
    const customer = keptFolder_('drive-' + account,values[0],root)
    const row = [Utilities.getUuid(),account,q.name,stamp,folder_(q.name,customer),'ready']
    projects.write(projects.next,row)
    return {ok:true,project:project(row)}
  }
  const chosen = own.find(({values:p}) => p[0] === q.project)
  if (!chosen) return {error:'missing'}
  if (q.action === 'docRenameProject') {
    if (taken) return {error:'exists'}
    Drive.Files.update({name:q.name},chosen.values[4])
    chosen.values[2] = q.name
    projects.write(chosen.row,chosen.values)
    return {ok:true,project:project(chosen.values)}
  }
  if (q.action === 'docDeleteProject') {
    // The files go to the trash together with their folder.
    trash_(chosen.values[4])
    mine.filter(({values:f}) => f[2] === q.project && f[7] !== 'deleted').forEach(f => {
      f.values[7] = 'deleted'
      files.write(f.row,f.values)
    })
    deleteResults_(account,q.project)
    chosen.values[5] = 'deleted'
    projects.write(chosen.row,chosen.values)
    return {ok:true}
  }
  if (q.action !== 'docStart') return {error:'invalid'}

  if (!(Number.isSafeInteger(q.size) && q.size > 0)) return {error:'invalid'}
  if (q.size > FILE_LIMIT) return {error:'size'}
  // Give up on uploads that were never completed.
  files.rows.filter(({values:f}) => f[7] === 'uploading' && Date.parse(f[6]) <= now - UPLOAD_TIME).forEach(f => {
    trash_(f.values[8])
    f.values[7] = 'deleted'
    files.write(f.row,f.values)
  })
  const held = files.rows.filter(({values:f}) => f[7] !== 'deleted')
  const sum = list => list.reduce((total,{values:f}) => total + Number(f[5]),0)
  const heldHere = held.filter(({values:f}) => f[1] === account)
  if (heldHere.length >= FILE_COUNT || sum(heldHere) + q.size > ACCOUNT_LIMIT || sum(held) + q.size > TOTAL_LIMIT) return {error:'full'}
  const store = PropertiesService.getScriptProperties()
  const key = 'est-doc-' + account // Code.gs clears expired est- entries
  let day = JSON.parse(store.getProperty(key) || '{}')
  if (!(day.expires > now)) day = {bytes:0,count:0,expires:now + 24 * HOUR}
  if (day.bytes + q.size > DAY_LIMIT || day.count >= 2 * FILE_COUNT) return {error:'limit'}
  day.bytes += q.size
  day.count++
  store.setProperty(key,JSON.stringify(day))
  const drive = Drive.Files.generateIds({count:1,space:'drive',type:'files'}).ids[0]
  const id = Utilities.getUuid()
  files.write(files.next,[id,account,q.project,q.name,q.type,q.size,stamp,'uploading',drive])
  return {ok:true,file:id,drive:{create:{id:drive,name:q.name,mimeType:q.type,parents:[chosen.values[4]]},size:q.size}}
}

// Runs after the lock is released, so a slow transfer never blocks sign-in.
// The Google token stays here. The server receives only an address that accepts this one file, or a piece of a file.
const PIECE = 4 * MB
function transfer_({drive, ...result}) {
  const headers = {Authorization:'Bearer ' + ScriptApp.getOAuthToken()}
  if (drive.create) {
    let sent
    try {
      sent = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',{
        method:'post',contentType:'application/json; charset=UTF-8',payload:JSON.stringify(drive.create),
        headers:{...headers,'X-Upload-Content-Type':drive.create.mimeType,'X-Upload-Content-Length':String(drive.size)}
      }).getHeaders()
    } catch (error) {
      // A mark of attendance is already saved and counts without its photo.
      if (result.item) return {...result,lost:true}
      throw error
    }
    return {...result,upload:sent.Location || sent.location}
  }
  const response = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + drive.read + '?alt=media',{
    headers:{...headers,Range:'bytes=' + drive.from + '-' + (Math.min(drive.from + PIECE,result.size) - 1)},muteHttpExceptions:true
  })
  if (response.getResponseCode() === 404) return {error:'missing'}
  if (![200,206].includes(response.getResponseCode())) throw Error()
  return {...result,data:Utilities.base64Encode(response.getContent())}
}
