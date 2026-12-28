// SmartAI use: the monthly question limit of employees, and the page where administrators read all conversations.
// Another file of the same Apps Script project. The conversations are in the Conversations tab, see conversations_ in Code.gs.
// Settings are in script properties: ai-limit is the monthly number for every employee, ai-<account> holds one person's own
// limit and, for the current month, the added questions and the request for more.
const TALK_LIMIT = 100 // questions a month until an administrator sets another number
const TALK_MOST = 1000

const monthOf_ = now => new Date(now).toISOString().slice(0,7)
const talkKey_ = account => 'ai-' + account
function talkSettings_(account, now) {
  const {limit,...month} = JSON.parse(PropertiesService.getScriptProperties().getProperty(talkKey_(account)) || '{}')
  // Additions and requests end with the month. The person's own limit stays.
  return {...month.month === monthOf_(now) ? month : {month:monthOf_(now)},...limit === undefined ? {} : {limit}}
}
const talkDefault_ = () => Number(PropertiesService.getScriptProperties().getProperty('ai-limit') ?? TALK_LIMIT)
// times: when each of the person's questions was answered.
function quota_(account, times, now) {
  const own = talkSettings_(account,now)
  return {used:times.filter(time => monthOf_(Number(time)) === own.month).length,limit:(own.limit ?? talkDefault_()) + (own.extra || 0),
    asked:!!own.asked,declined:!!own.declined}
}

// Runs under the script lock, after process_ has confirmed the session. values is the row of the Accounts tab.
function talks_(q, now, values) {
  const admin = values[10] === 'admin'
  const store = PropertiesService.getScriptProperties()
  const book = SpreadsheetApp.openById(BOOK)
  const sheet = book.getSheetByName('Conversations')
  const count = sheet ? sheet.getLastRow() - 1 : 0
  const talks = count > 0 ? sheet.getRange(2,1,count,6).getValues() : []
  const timesOf = account => talks.filter(([owner]) => owner === 'u:' + account).map(([,,time]) => time)

  // An employee who has used up the month asks for more. The administrators get one email.
  if (q.action === 'talkAsk') {
    if (q.account !== values[5]) return {error:'session'}
    if (admin || !isStaff_(values[0])) return {error:'invalid'}
    const own = talkSettings_(values[5],now), quota = quota_(values[5],timesOf(values[5]),now)
    if (quota.used < quota.limit || own.asked || own.declined) return {ok:true,quota}
    store.setProperty(talkKey_(values[5]),JSON.stringify({...own,asked:now}))
    staffMail_(OWNER,'თანამშრომელი SmartAI-ს დამატებით კითხვებს ითხოვს',
      'თანამშრომელმა SmartAI-ს თვიური ლიმიტი ამოწურა და დამატებას ითხოვს. სანახავად და გადასაწყვეტად გახსენით:\nhttps://smartcon.ge/account#talks')
    return {ok:true,quota:{...quota,asked:true}}
  }
  if (!admin) return {error:'admin'}

  const accounts = book.getSheetByName('Accounts')
  const people = accounts.getRange(2,1,Math.max(1,accounts.getLastRow() - 1),11).getValues().filter(p => p[5])
    .map(p => ({id:'u:' + p[5],account:p[5],email:p[0],name:p[1],kind:p[10] === 'admin' ? 'admin' : isStaff_(p[0]) ? 'staff' : 'customer'}))

  if (q.action === 'talkLimit' || q.action === 'talkMore') {
    const whole = value => Number.isSafeInteger(value) && value >= 0 && value <= TALK_MOST
    const person = people.find(p => p.id === q.person && p.kind === 'staff')
    if (q.action === 'talkLimit') {
      if (!q.person && whole(q.limit)) store.setProperty('ai-limit',String(q.limit))
      else if (person && (q.limit === null || whole(q.limit))) {
        const {limit,...rest} = talkSettings_(person.account,now)
        store.setProperty(talkKey_(person.account),JSON.stringify(q.limit === null ? rest : {...rest,limit:q.limit}))
      } else return {error:'invalid'}
    } else {
      // Zero declines the request.
      if (!person || !whole(q.amount)) return {error:'invalid'}
      const {asked,declined,...own} = talkSettings_(person.account,now)
      if (!q.amount && !asked) return {error:'stale'}
      const next = q.amount ? {...own,extra:(own.extra || 0) + q.amount} : {...own,declined:true}
      if ((next.extra || 0) > TALK_MOST) return {error:'invalid'}
      store.setProperty(talkKey_(person.account),JSON.stringify(next))
    }
  } else if (q.action !== 'talks') return {error:'invalid'}

  const parse = body => JSON.parse(body)
  if (q.person && q.thread) {
    const turns = talks.filter(([owner,thread]) => owner === q.person && thread === q.thread)
      .map(([,,time,body]) => ({time:Number(time),question:parse(body).question,answer:parse(body).answer}))
    return turns.length ? {ok:true,turns} : {error:'missing'}
  }
  if (q.person && q.action === 'talks') {
    const threads = new Map()
    for (const [owner,id,time,body,,topic] of talks) {
      if (owner !== q.person) continue
      if (!threads.has(id)) threads.set(id,{id,title:parse(body).question.slice(0,120),count:0,topics:[]})
      const thread = threads.get(id)
      thread.count++
      thread.time = Number(time)
      thread.topics.push(topic || '')
    }
    return {ok:true,threads:Array.from(threads.values()).sort((a,b) => b.time - a.time)}
  }

  // One line per person: everybody who has asked something, and every employee, because their limits are set here.
  const staffBook = store.getProperty('staff-book')
  const cards = staffBook ? table_('Employees',STAFF_COLUMNS,staffBook).rows.map(({values:s}) => s).filter(s => s[6] === 'active') : []
  const month = monthOf_(now), found = new Map()
  for (const [owner,,time,body,cost,topic] of talks) {
    // Guest rows older than a day wait for the next chat to be removed.
    if (String(owner).startsWith('g:') && time <= now - 24 * HOUR) continue
    if (!found.has(owner)) found.set(owner,{total:0,month:0,cost:0,time:0,topics:{},times:[]})
    const one = found.get(owner)
    one.total++
    one.times.push(time)
    if (monthOf_(Number(time)) === month) {
      one.month++
      one.cost += Number(cost) || 0
    }
    one.time = Math.max(one.time,Number(time))
    // Answers from before the topics were recorded have none.
    if (topic) one.topics[topic] = (one.topics[topic] || 0) + 1
  }
  const line = person => {
    const {times = [],...sums} = found.get(person.id) || {total:0,month:0,cost:0,time:0,topics:{}}
    const {account,...shown} = person
    if (person.kind !== 'staff') return {...shown,...sums}
    const own = talkSettings_(account,now), card = cards.find(s => s[1] === person.email)
    return {...shown,name:card ? card[2] : person.name,...sums,quota:{...quota_(account,times,now),own:own.limit ?? null,extra:own.extra || 0}}
  }
  const known = new Set(people.map(p => p.id))
  return {ok:true,limit:talkDefault_(),spent:Number(store.getProperty('cost-' + month) || 0),budget:MONTHLY,
    people:[...people.filter(p => p.kind === 'staff' || found.has(p.id)),
      ...Array.from(found.keys()).filter(id => !known.has(id)).map(id => ({id,name:'',email:'',kind:String(id).startsWith('g:') ? 'guest' : 'customer'}))]
      .map(line).sort((a,b) => b.time - a.time)}
}
