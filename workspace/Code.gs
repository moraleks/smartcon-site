// Deploy as info@smartcon.ge. Configure these two identifiers before deployment.
const BOOK = 'REPLACE_WITH_SHEET_ID'
const KEY_HASH = 'REPLACE_WITH_SHA256_OF_SERVER_KEY'
const OWNER = 'info@smartcon.ge'
const HOUR = 3600000

function doPost(event) {
  const output = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON)
  try {
    if (event.postData.length > 5000) throw Error()
    const q = JSON.parse(event.postData.contents)
    if (!q.key || hash_(q.key) !== KEY_HASH || Session.getEffectiveUser().getEmail() !== OWNER) throw Error()
    const lock = LockService.getScriptLock()
    if (!lock.tryLock(8000)) return output({error:'limit'})
    try {
      const result = process_(q, Date.now())
      SpreadsheetApp.flush()
      return output(result)
    } finally {
      lock.releaseLock()
    }
  } catch {
    return output({error:'unavailable'})
  }
}

function hash_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('')
}

// Only hashed keys and proofs are retained for pending logins.
function challenge_(q, now) {
  const properties = PropertiesService.getScriptProperties()
  const key = 'mail-' + hash_(q.email)
  const read = k => JSON.parse(properties.getProperty(k) || '{}')
  const item = read(key)
  if (q.action === 'verify') {
    if (!(item.until > now && item.tries > 0 && q.proof)) return {error:'code'}
    const correct = item.proof === q.proof
    item.tries = correct ? 0 : item.tries - 1
    if (!item.tries) delete item.proof
    properties.setProperty(key, JSON.stringify(item))
    return correct ? null : {error:'code'}
  }

  if (!(Number(properties.getProperty('cleanup')) > now)) {
    const entries = properties.getProperties()
    Object.keys(entries).filter(k => /^(mail|ip)-/.test(k)).forEach(k => {
      if (JSON.parse(entries[k]).expires <= now) properties.deleteProperty(k)
    })
    properties.setProperty('cleanup', String(now + HOUR))
  }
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
  const title = english ? 'Your Smartcon sign-in code' : 'Smartcon-ის ერთჯერადი კოდი'
  const note = english
    ? 'This code expires in 10 minutes. Never share it. If you did not request it, ignore this email.'
    : 'კოდი მოქმედებს 10 წუთი. არავის გაუზიაროთ. თუ კოდი თქვენ არ მოგითხოვიათ, უგულებელყავით ეს წერილი.'
  MailApp.sendEmail({to:q.email, subject:title, name:'Smartcon', body:title + '\n\n' + q.code + '\n\n' + note})
  return {ok:true}
}

function process_(q, now) {
  if (q.action === 'send' || q.action === 'verify') {
    const answer = challenge_(q, now)
    if (answer) return answer
  }
  if (!/^[a-f0-9]{64}$/.test(q.session)) return {error:'session'}
  const sheet = SpreadsheetApp.openById(BOOK).getSheetByName('Accounts')
  const login = q.action === 'verify'
  const count = sheet.getLastRow() - 1
  const match = count > 0 && sheet.getRange(2, login ? 1 : 7, count, 1)
    .createTextFinder(login ? q.email : q.session).matchEntireCell(login).matchCase(true).findNext()
  if (!match && !login) return {error:'session'}
  const row = match ? match.getRow() : count + 2
  if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 100)
  const range = sheet.getRange(row, 1, 1, 7)
  const stamp = new Date(now).toISOString()
  const values = match ? range.getValues()[0] : [q.email, '', '', stamp, stamp, Utilities.getUuid(), '[]']
  const sessions = JSON.parse(values[6]).filter(s => s.expires > now)
  if (login) {
    if (values[0] !== q.email) throw Error()
    sessions.push({hash:q.session, expires:now + 7 * 24 * HOUR})
    values[4] = stamp
    values[6] = JSON.stringify(sessions.slice(-5))
    if (match) sheet.getRange(row, 5, 1, 3).setValues([values.slice(4)])
    else range.setNumberFormat('@').setValues([values])
  } else {
    if (!sessions.some(s => s.hash === q.session)) return {error:'session'}
    if (q.action === 'logout') {
      sheet.getRange(row, 7).setValue(JSON.stringify(sessions.filter(s => s.hash !== q.session)))
      return {ok:true}
    }
    if (q.action === 'save') {
      if (values[5] !== q.account) return {error:'session'}
      values[1] = q.name
      values[2] = q.services.join(', ')
      // Force names to literal text even when they begin with a formula marker.
      sheet.getRange(row, 2).setRichTextValue(SpreadsheetApp.newRichTextValue().setText(q.name).build())
      sheet.getRange(row, 3).setValue(values[2])
    } else if (q.action !== 'current') return {error:'invalid'}
  }
  return {ok:true, id:values[5], email:values[0], name:values[1], services:values[2] ? values[2].split(', ') : []}
}
