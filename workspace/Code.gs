// Deploy as info@smartcon.ge. Configure these two identifiers before deployment.
const BOOK = 'REPLACE_WITH_SHEET_ID'
const KEY_HASH = 'REPLACE_WITH_SHA256_OF_SERVER_KEY'
const OWNER = 'info@smartcon.ge'
const HOUR = 3600000
const SESSION = 400 * 24 * HOUR // browsers cap cookies at 400 days; renewed as the visitor returns

// Run once from the editor as the owner: grants access and writes the column headings.
function setup() {
  MailApp.getRemainingDailyQuota()
  SpreadsheetApp.openById(BOOK).getSheetByName('Accounts').getRange(1, 1, 1, 11).setValues([[
    'ელფოსტა', 'სახელი', 'მომსახურებები', 'რეგისტრაცია (UTC)', 'ბოლო შესვლა (UTC)', 'ანგარიშის ID', 'სესიების ჰეშები', 'Password verifier', 'ტელეფონი', 'ტელეფონი დადასტურდა (UTC)', 'როლი'
  ]])
}

function doPost(event) {
  const output = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON)
  try {
    if (event.postData.length > 100000) throw Error()
    const q = JSON.parse(event.postData.contents)
    if (!q.key || hash_(q.key) !== KEY_HASH || Session.getEffectiveUser().getEmail() !== OWNER) throw Error()
    // Reading messages changes nothing, so open chats do not queue up with sign-ins.
    if (q.action === 'staffChat') return output(process_(q, Date.now()))
    const lock = LockService.getScriptLock()
    if (!lock.tryLock(8000)) return output({error:'limit'})
    let result
    try {
      result = process_(q, Date.now())
      SpreadsheetApp.flush()
    } finally {
      lock.releaseLock()
    }
    return output(result.drive ? transfer_(result) : result)
  } catch {
    return output({error:'unavailable'})
  }
}

function hash_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('')
}

// Drop expired limits and codes, at most once an hour.
function cleanup_(properties, now) {
  if (Number(properties.getProperty('cleanup')) > now) return
  const entries = properties.getProperties()
  Object.keys(entries).filter(k => /^(mail|ip|pwip|pwmail|est|req)-/.test(k)).forEach(k => {
    if (JSON.parse(entries[k]).expires <= now) properties.deleteProperty(k)
  })
  properties.setProperty('cleanup', String(now + HOUR))
}

// Only hashed keys and proofs are retained for pending logins.
function challenge_(q, now) {
  const properties = PropertiesService.getScriptProperties()
  const key = 'mail-' + hash_(q.email)
  const read = k => JSON.parse(properties.getProperty(k) || '{}')
  const item = read(key)
  if (['verify','register','resetPassword','staffVerify'].includes(q.action)) {
    if (!(item.until > now && item.tries > 0 && q.proof)) return {error:'code'}
    const correct = item.proof === q.proof
    item.tries = correct ? 0 : item.tries - 1
    if (!item.tries) delete item.proof
    properties.setProperty(key, JSON.stringify(item))
    return correct ? null : {error:'code'}
  }

  cleanup_(properties, now)
  const source = 'ip-' + q.source
  const ip = read(source)
  const global = read('total')
  const window = record => record.expires > now ? record : {count:0, expires:now + HOUR}
  const limit = window(item)
  const address = window(ip)
  const total = window(global)
  if (item.sent > now - 60000 || limit.count >= 5 || address.count >= 15 || total.count >= 75 ||
      MailApp.getRemainingDailyQuota() < 1) return {error:'limit'}
  limit.count++
  address.count++
  total.count++
  Object.assign(limit, {proof:q.proof, tries:5, sent:now, until:now + 600000})
  properties.setProperties({[key]:JSON.stringify(limit), [source]:JSON.stringify(address), total:JSON.stringify(total)})
  const english = q.lang === 'en'
  const title = q.action === 'sendReset'
    ? (english ? 'Smartcon password reset code' : 'Smartcon-ის პაროლის აღდგენის კოდი')
    : q.action === 'sendRegister'
    ? (english ? 'Confirm your Smartcon registration' : 'Smartcon-ის რეგისტრაციის დადასტურება')
    : q.action === 'staffCode'
    ? (english ? 'Confirm this device for your Smartcon work account' : 'Smartcon-ის სამუშაო კაბინეტი: მოწყობილობის დადასტურება')
    : (english ? 'Your Smartcon sign-in code' : 'Smartcon-ის ერთჯერადი კოდი')
  const note = english
    ? 'This code expires in 10 minutes. Never share it. If you did not request it, ignore this email.'
    : 'კოდი მოქმედებს 10 წუთი. არავის გაუზიაროთ. თუ კოდი თქვენ არ მოგითხოვიათ, უგულებელყავით ეს წერილი.'
  MailApp.sendEmail({to:q.email, subject:title, name:'Smartcon', body:title + '\n\n' + q.code + '\n\n' + note})
  return {ok:true}
}

function passwordLimit_(q,now) {
  const store = PropertiesService.getScriptProperties()
  for (const [key,limit] of [['pwip-'+q.source,30],['pwmail-'+hash_(q.email),8]]) {
    let item = JSON.parse(store.getProperty(key) || '{}')
    if (!(item.expires > now)) item = {count:0,expires:now + 15*60000}
    if (item.count >= limit) return false
    item.count++
    store.setProperty(key,JSON.stringify(item))
  }
  return true
}

// Sheets reads a leading plus as a number or formula, even from rich text or in plain-text cells.
// The apostrophe marks the value as text and is not part of it.
function writePhone_(cell, phone) {
  cell.setNumberFormat('General').setValue("'" + phone)
}

// Account numbers always start with a plus. Older rows lost it.
function readPhone_(value) {
  const digits = String(value ?? '').replace(/\D/g,'')
  return digits && '+' + digits
}

function process_(q, now) {
  if (q.action === 'request') return requests_(q, now)
  const chat = ['chat','ask','finish'].includes(q.action)
  const guest = /^[a-f0-9]{64}$/.test(q.guest) ? 'g:' + q.guest : ''
  if (chat && !q.session && guest) return conversations_(q, now, guest, '')
  if (['send','verify','sendRegister','register','sendReset','resetPassword'].includes(q.action)) {
    const answer = challenge_(q, now)
    if (answer) return answer
  }
  const lookup = q.action === 'passwordLookup'
  const reset = q.action === 'resetPassword'
  const register = q.action === 'register'
  if (lookup && !passwordLimit_(q,now)) return {error:'limit'}
  if (!lookup && !reset && !/^[a-f0-9]{64}$/.test(q.session)) return {error:'session'}
  if ((reset || register || q.action === 'createPassword') && !/^pbkdf2-sha256:600000:[a-f0-9]{32}:[a-f0-9]{64}$/.test(q.verifier)) return {error:'invalid'}
  const sheet = SpreadsheetApp.openById(BOOK).getSheetByName('Accounts')
  const login = register || q.action === 'verify' || q.action === 'passwordLogin'
  const byEmail = login || lookup || reset
  const count = sheet.getLastRow() - 1
  const match = count > 0 && sheet.getRange(2, byEmail ? 1 : 7, count, 1)
    .createTextFinder(byEmail ? q.email : q.session).matchEntireCell(byEmail).matchCase(true).findNext()
  if (!match && lookup) return {ok:true,verifier:''}
  if (!match && reset) return {error:'code'}
  if (!match && q.action === 'passwordLogin') return {error:'credentials'}
  if (!match && !login) return {error:'session'}
  const columns = sheet.getMaxColumns()
  if (columns < 11) sheet.insertColumnsAfter(columns,11 - columns)
  const row = match ? match.getRow() : count + 2
  if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 100)
  const range = sheet.getRange(row, 1, 1, 11)
  const stamp = new Date(now).toISOString()
  const values = match ? range.getValues()[0] : [q.email, '', '', stamp, stamp, Utilities.getUuid(), '[]','','','','']
  values[8] = readPhone_(values[8])
  if (byEmail && values[0] !== q.email) throw Error()
  if (lookup) return {ok:true,verifier:values[7] || ''}
  if (reset || register || q.action === 'createPassword') {
    const header = sheet.getRange(1,8,1,1)
    const label = header.getValues()[0][0]
    if (label && label !== 'Password verifier') throw Error()
    if (!label) header.setValue('Password verifier')
  }
  if (reset) {
    sheet.getRange(row,7,1,2).setValues([['[]',q.verifier]])
    PropertiesService.getScriptProperties().deleteProperty('pwmail-'+hash_(q.email))
    return {ok:true}
  }
  // The emailed code proves ownership, so registering again replaces the password like a reset.
  if (register) {
    values[6] = '[]'
    values[7] = q.verifier
  }
  const sessions = JSON.parse(values[6]).filter(s => s.expires > now)
  if (login) {
    // Recheck under lock in case a reset occurred during the password derivation.
    if (q.action === 'passwordLogin' && (!values[7] || q.verifier !== values[7])) return {error:'credentials'}
    PropertiesService.getScriptProperties().deleteProperty('pwmail-'+hash_(q.email))
    sessions.push({hash:q.session, expires:now + SESSION,
      setupUntil:q.action === 'verify' && !values[7] ? now + 600000 : 0,
      // The employee pages ask each device for an emailed code once. Registering has just done that.
      ...register ? {trusted:now} : {}})
    values[4] = stamp
    values[6] = JSON.stringify(sessions.slice(-20))
    if (match) sheet.getRange(row, 5, 1, 4).setValues([values.slice(4,8)])
    else range.setNumberFormat('@').setValues([values])
    if (guest) conversations_({...q,action:'verify'}, now, guest, values[5])
  } else {
    const active = sessions.find(s => s.hash === q.session)
    if (!active) return {error:'session'}
    // Renew at most daily, so returning visitors stay signed in until they sign out.
    if (!['logout','staffChat'].includes(q.action) && active.expires < now + SESSION - 24 * HOUR) {
      active.expires = now + SESSION
      sheet.getRange(row, 7).setValue(JSON.stringify(sessions))
    }
    if (chat) return conversations_(q, now, 'u:' + values[5], values[5], values[10] !== 'admin' && isStaff_(values[0]))
    if (q.action.startsWith('talk')) return talks_(q, now, values)
    if (['estimate','prices','savePrices'].includes(q.action)) return prices_(q, now, values)
    if (q.action.startsWith('doc')) return documents_(q, now, values)
    if (q.action.startsWith('calc')) return results_(q, now, values)
    if (q.action.startsWith('staff')) return staff_(q, now, values, !!active.trusted, () => {
      active.trusted = now
      sheet.getRange(row, 7).setValue(JSON.stringify(sessions))
    })
    if (q.action.startsWith('knowledge')) return knowledge_(q, now, values)
    if (q.action === 'logout') {
      sheet.getRange(row, 7).setValue(JSON.stringify(sessions.filter(s => s.hash !== q.session)))
      return {ok:true}
    }
    if (q.action === 'createPassword') {
      if (values[7] || !sessions.some(s=>s.hash === q.session && s.setupUntil > now)) return {error:'reverify'}
      values[7] = q.verifier
      sheet.getRange(row,8).setValue(q.verifier)
    } else if (q.action === 'save') {
      if (values[5] !== q.account) return {error:'session'}
      values[1] = q.name
      values[2] = q.services.join(', ')
      // Force names to literal text even when they begin with a formula marker.
      sheet.getRange(row, 2).setRichTextValue(SpreadsheetApp.newRichTextValue().setText(q.name).build())
      sheet.getRange(row, 3).setValue(values[2])
    } else if (q.action === 'phone') {
      if (values[5] !== q.account) return {error:'session'}
      if (!/^\+[1-9]\d{7,14}$/.test(q.phone)) return {error:'phone'}
      const header = sheet.getRange(1,9,1,2)
      if (!header.getValues()[0][0]) header.setValues([['ტელეფონი','ტელეფონი დადასტურდა (UTC)']])
      if (values[8] !== q.phone) {
        // A new number has to be verified again, so clear the verification time.
        values[8] = q.phone
        values[9] = ''
        writePhone_(sheet.getRange(row,9),q.phone)
        sheet.getRange(row,10).setValue('')
      }
    } else if (q.action !== 'current') return {error:'invalid'}
  }
  return {ok:true, id:values[5], email:values[0], name:values[1], services:values[2] ? values[2].split(', ') : [],
    phone:values[8],phoneVerified:!!values[9],
    admin:values[10] === 'admin',staff:isStaff_(values[0]),application:application_(values[0]),role:staffRole_(values[0]),hasPassword:!!values[7],canCreatePassword:!values[7] && sessions.some(s=>s.hash === q.session && s.setupUntil > now)}
}

// Each save adds a row to the Prices tab. The last row is the current list and older rows are its history.
// Visitors never receive the list: the server uses it and returns the total.
function prices_(q, now, values) {
  const admin = values[10] === 'admin'
  if (q.action !== 'estimate') {
    if (!admin) return {error:'admin'}
  } else {
    if (values[5] !== q.account) return {error:'session'}
    if (!values[8]) return {error:'phone'}
    // The daily limit slows down attempts to work out single prices from many estimates.
    const store = PropertiesService.getScriptProperties()
    const key = 'est-' + values[5]
    let item = JSON.parse(store.getProperty(key) || '{}')
    if (!(item.expires > now)) item = {count:0,expires:now + 24 * HOUR}
    if (!admin && item.count >= 30) return {error:'limit'}
    item.count++
    store.setProperty(key,JSON.stringify(item))
  }
  const book = SpreadsheetApp.openById(BOOK)
  const sheet = book.getSheetByName('Prices')
  const last = sheet ? sheet.getLastRow() : 0
  const [version,,list] = last ? sheet.getRange(last,1,1,3).getValues()[0] : [0,'','']
  if (q.action !== 'savePrices') return {ok:true,version:Number(version),items:list ? JSON.parse(list) : null}
  if (q.version !== Number(version)) return {error:'stale'}
  if (!Array.isArray(q.items)) return {error:'invalid'}
  // Literal JSON always starts with a bracket, so names cannot become formulas.
  ;(sheet || book.insertSheet('Prices')).appendRow([now,values[5],JSON.stringify(q.items)])
  return {ok:true,version:now}
}

// Both phases run under the same script-wide lock as account verification.
// Reserve before contacting OpenAI. Unknown outcomes retain the full reservation.
const RESERVE = 20000 // microdollars for <=20k prompt bytes and 800 output tokens
const MONTHLY = 4900000 // leave $0.10 headroom for setup
function reserve_(q, now, owner, thread, staff) {
  const store = PropertiesService.getScriptProperties()
  const day = new Date(now).toISOString().slice(0,10)
  const month = day.slice(0,7)
  const meter = 'cost-' + month
  const total = Number(store.getProperty(meter) || '0')
  if (!(total >= 0 && total + RESERVE <= MONTHLY)) return {error:'budget'}
  // Keep an in-flight request from crossing a UTC billing boundary.
  if (new Date(now + 90000).toISOString().slice(0,7) !== month) return {error:'busy'}
  if (!(Number(store.getProperty('chatCleanup')) > now)) {
    const entries = store.getProperties()
    Object.keys(entries).forEach(k => {
      if ((k.startsWith('rate-') && !k.startsWith('rate-' + day)) ||
          (k.startsWith('pending-') && JSON.parse(entries[k]).until <= now)) store.deleteProperty(k)
    })
    store.setProperty('chatCleanup', String(now + HOUR))
  }
  const pending = 'pending-' + owner
  if (JSON.parse(store.getProperty(pending) || '{}').until > now) return {error:'busy'}
  const guest = owner.startsWith('g:')
  const rate = 'rate-' + day + '-' + (guest ? q.source : owner)
  const count = Number(store.getProperty(rate) || '0')
  // Employees have a monthly limit instead. Their daily number only stops a runaway page.
  if (count >= (guest ? 6 : staff ? 200 : 30)) return {error:'limit'}
  const ticket = Utilities.getUuid()
  store.setProperty(meter, String(total + RESERVE))
  store.setProperties({[rate]:String(count + 1),
    [pending]:JSON.stringify({ticket,thread,meter,until:now + 90000})})
  return {ok:true,ticket,thread}
}

// staff: an employee, whose questions count towards the monthly limit in Talks.gs.
function conversations_(q, now, owner, account, staff) {
  const book = SpreadsheetApp.openById(BOOK)
  let sheet = book.getSheetByName('Conversations')
  if (!sheet) {
    sheet = book.insertSheet('Conversations')
    sheet.appendRow(['Owner','Thread','Time (ms)','Turn (JSON)','Cost (USD / 1000000)','Topic'])
  }
  const count = sheet.getLastRow() - 1
  const rows = count > 0 ? sheet.getRange(2,1,count,q.action === 'verify' ? 3 : 4).getValues() : []
  let claim = false
  const groups = new Map()
  const store = PropertiesService.getScriptProperties()
  for (let i = rows.length - 1; i >= 0; i--) {
    const [id,thread,time,body] = rows[i]
    if (String(id).startsWith('g:') && time <= now - 24 * HOUR) {
      sheet.deleteRow(i + 2)
      continue
    }
    if (id !== owner) continue
    if (q.action === 'verify') {
      claim = true
      continue
    }
    if (!groups.has(thread)) groups.set(thread, [])
    groups.get(thread).unshift({...JSON.parse(body),time})
  }
  if (q.action === 'verify') {
    store.deleteProperty('pending-' + owner)
    if (claim) {
      sheet.getRange(2,1,sheet.getLastRow()-1,1).createTextFinder(owner)
        .matchEntireCell(true).matchCase(true).replaceAllWith('u:' + account)
    }
    return
  }
  if (q.action !== 'chat' && q.account !== account) return {error:'session'}
  let thread = q.thread
  const quota = () => staff ? quota_(account,Array.from(groups.values()).flat().map(turn => turn.time),now) : undefined
  if (q.action === 'ask') {
    if (thread && !groups.has(thread)) return {error:'missing'}
    const turns = groups.get(thread) || []
    if (turns.length >= 40) return {error:'full'}
    const month = quota()
    if (month && month.used >= month.limit) return {error:'quota'}
    const result = reserve_(q,now,owner,thread || Utilities.getUuid(),staff)
    if (result.ok) {
      result.turns = turns.slice(-5)
      result.notes = knowledgeNotes_(book)
    }
    return result
  }
  if (q.action === 'finish') {
    const pending = 'pending-' + owner
    const item = JSON.parse(store.getProperty(pending) || '{}')
    if (!(item.until > now && item.ticket === q.ticket && item.thread === thread)) return {error:'busy'}
    store.deleteProperty(pending)
    const turn = {question:q.question,answer:q.answer}
    // Literal JSON always starts with a brace, including for formula-like messages.
    sheet.appendRow([owner,thread,now,JSON.stringify(turn),Number.isSafeInteger(q.cost) ? q.cost : '',q.topic || ''])
    if (!groups.has(thread)) groups.set(thread, [])
    groups.get(thread).push({...turn,time:now})
    const total = Number(store.getProperty(item.meter))
    if (Number.isSafeInteger(q.cost) && q.cost > 0 && total >= RESERVE) {
      store.setProperty(item.meter, String(total - RESERVE + q.cost))
    }
  }
  const threads = Array.from(groups, ([id,list]) => ({
    id,title:list[0].question.slice(0,72),time:list[list.length-1].time
  })).sort((a,b) => b.time - a.time)
  if (!thread && threads.length) thread = threads[0].id
  if (thread && !groups.has(thread)) return {error:'missing'}
  return {ok:true,account,threads,thread,turns:groups.get(thread) || [],quota:quota()}
}

// Quote and call-back requests from the public forms. Each one is a row in the Requests tab before any
// email is attempted, so a mail failure cannot lose it. An empty last column means "not emailed yet".
const REQUEST_COLUMNS = ['მიღებულია (UTC)','ნომერი','ტიპი','მომსახურება','ქალაქი','ტელეფონი','ობიექტი','გამოთვლა','აღწერა','გაიგზავნა ელფოსტაზე (UTC)']

function requests_(q, now) {
  const text = [q.kind,q.service,q.city,q.phone,q.building,q.estimate,q.notes]
  if (!/^[a-f0-9]{64}$/.test(q.id) || !q.source || !q.city || !q.phone || text.some(v => typeof v !== 'string')) return {error:'invalid'}
  const book = SpreadsheetApp.openById(BOOK)
  const width = REQUEST_COLUMNS.length
  let sheet = book.getSheetByName('Requests')
  if (!sheet) {
    sheet = book.insertSheet('Requests')
    sheet.appendRow(REQUEST_COLUMNS)
  }
  const last = sheet.getLastRow()
  const start = Math.max(2, last - 199)
  // Repeating the same request after a lost answer must not create a second one.
  if (last > 1 && sheet.getRange(start,1,last - start + 1,2).getValues()
      .some(([time,id]) => id === q.id && new Date(time).getTime() > now - 24 * HOUR)) return {ok:true}

  const store = PropertiesService.getScriptProperties()
  cleanup_(store, now)
  const read = (key,span) => {
    const item = JSON.parse(store.getProperty(key) || '{}')
    return item.expires > now ? item : {count:0,expires:now + span}
  }
  const source = 'req-' + q.source
  const mine = read(source,HOUR)
  const all = read('requests',24 * HOUR)
  if (mine.count >= 10 || all.count >= 200) return {error:'limit'}
  if (last + 1 > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(),100)
  // Rich text keeps formula-like text literal.
  sheet.getRange(last + 1,1,1,width).setNumberFormat('@').setRichTextValues([[new Date(now).toISOString(),q.id,...text,'']
    .map(v => SpreadsheetApp.newRichTextValue().setText(v).build())])
  writePhone_(sheet.getRange(last + 1,6),q.phone)
  SpreadsheetApp.flush()
  mine.count++
  all.count++
  store.setProperties({[source]:JSON.stringify(mine),requests:JSON.stringify(all)})
  try {
    mailRequests_(sheet, now)
  } catch {
    // The row is saved. The hourly trigger sends it.
  }
  return {ok:true}
}

// Emails every waiting request, up to ten per message. After 20 messages in a day it sends at most one an
// hour, and it always leaves part of the mail quota for sign-in codes.
function mailRequests_(sheet, now) {
  const count = sheet.getLastRow() - 1
  if (count < 1) return
  const width = REQUEST_COLUMNS.length
  const waiting = sheet.getRange(2,1,count,width).getValues()
    .map((row,i) => ({row,line:i + 2})).filter(({row}) => row[1] && !row[width - 1]).slice(0,10)
  if (!waiting.length) return
  const store = PropertiesService.getScriptProperties()
  let meter = JSON.parse(store.getProperty('requestMail') || '{}')
  if (!(meter.expires > now)) meter = {count:0,sent:0,expires:now + 24 * HOUR}
  if (meter.count >= 20 && meter.sent > now - 50 * 60000) return
  if (MailApp.getRemainingDailyQuota() <= 50) return
  const body = waiting.map(({row}) => {
    const [time,,kind,service,city,phone,building,estimate,notes] = row.map(String)
    return [kind + ' · ' + service, '', 'ტელეფონი: ' + phone.replace(/^[^+\d]+/,''), 'ქალაქი: ' + city, building && 'ობიექტი: ' + building,
      'დრო: ' + Utilities.formatDate(new Date(time),'Asia/Tbilisi','dd.MM.yyyy HH:mm'),
      estimate && '\nწინასწარი გამოთვლა\n' + estimate, notes && '\nაღწერა\n' + notes].filter((v,i) => v || i === 1).join('\n')
  }).join('\n\n――――――――――\n\n')
  const first = waiting[0].row
  const subject = waiting.length > 1 ? 'ახალი მოთხოვნები საიტიდან: ' + waiting.length
    : 'ახალი მოთხოვნა: ' + first[3] + ' · ' + first[4]
  meter.count++
  meter.sent = now
  store.setProperty('requestMail',JSON.stringify(meter))
  MailApp.sendEmail({to:OWNER,subject,name:'Smartcon საიტი',body})
  for (const {line} of waiting) sheet.getRange(line,width).setValue(new Date(now).toISOString())
}

// Run by an hourly time-driven trigger, added once in the script editor. Picks up requests whose email failed.
function retryRequests() {
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(20000)) return
  try {
    const sheet = SpreadsheetApp.openById(BOOK).getSheetByName('Requests')
    if (sheet) mailRequests_(sheet, Date.now())
    SpreadsheetApp.flush()
  } finally {
    lock.releaseLock()
  }
}
