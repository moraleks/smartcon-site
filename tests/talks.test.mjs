import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,createHmac,randomBytes} from 'node:crypto'
import {handler} from '../api/account.mjs'
import {topic,main} from '../lib/topics.mjs'
import {workspace,key} from './workspace.mjs'

const hash = text => createHash('sha256').update(text).digest('hex')
function fixture() {
  const space = workspace()
  const api = handler(space.call,key,async() => ({answer:'პასუხი',cost:5000}))
  function join(email, {role = '',staff = false,name = ''} = {}) {
    const token = randomBytes(32).toString('hex'), id = crypto.randomUUID()
    const session = createHmac('sha256',key).update('session:'+token).digest('hex')
    space.sheets.Accounts.push([email,name,'','','',id,JSON.stringify([{hash:session,expires:Date.UTC(2028,1,1)}]),'','+995555123456','',role])
    if (staff) space.props['staff-'+hash(email)] = 'card-'+email
    return {email,account:id,person:'u:'+id,cookie:'__Host-smartcon='+token}
  }
  async function run(who, body, host = 'smartcon.ge') {
    const out = {}
    await api({method:'POST',body:{account:who?.account ?? '',...body},headers:{origin:'https://'+host,host,cookie:who?.cookie,'content-type':'application/json','x-vercel-forwarded-for':'127.0.0.1'}},
      {setHeader(){},status:status => ({json:value => Object.assign(out,{status,value:JSON.parse(JSON.stringify(value))})})})
    return out
  }
  const ask = (who, question = 'როგორი კონდიციონერი მჭირდება?', more) => { space.advance(1000); return run(who,{action:'ask',question,...more},'staff.smartcon.ge') }
  return {...space,join,run,ask}
}

test('an employee has 100 questions a month, asks for more, and only an administrator adds them',async() => {
  const {join,run,ask,sheets,mail,advance} = fixture()
  const admin = join('admin@example.com',{role:'admin'}), nino = join('nino@example.com',{staff:true}), customer = join('customer@example.com')
  const first = await ask(nino)
  assert.deepEqual(first.value.quota,{used:1,limit:100,asked:false,declined:false})
  assert.equal((await ask(customer)).value.quota,undefined)
  assert.equal((await ask(admin)).value.quota,undefined)
  assert.deepEqual((await run(nino,{action:'talkAsk'})).value.quota.asked,false) // not used up yet
  for (let i = 0; i < 99; i++) sheets.Conversations.push([nino.person,'t'+i,Date.UTC(2026,11,28),'{"question":"q","answer":"a"}'])
  assert.equal((await ask(nino)).value.error,'quota')
  assert.equal((await run(nino,{action:'chat'})).value.quota.used,100)

  assert.equal((await run(nino,{action:'talkAsk'})).value.quota.asked,true)
  await run(nino,{action:'talkAsk'})
  assert.equal(mail.length,1)
  assert.equal(mail[0].to,'info@smartcon.ge')
  assert.equal((await run(customer,{action:'talkAsk'})).status,400)
  for (const who of [nino,customer]) for (const body of [{action:'talks'},{action:'talks',person:nino.person},{action:'talkMore',person:nino.person,amount:20},{action:'talkLimit',limit:500}]) {
    assert.equal((await run(who,body)).status,403)
  }
  assert.equal((await run(null,{action:'talks'})).status,401)

  assert.equal((await run(admin,{action:'talks'})).value.people.find(p => p.id === nino.person).quota.asked,true)
  const line = async body => (await run(admin,body)).value.people.find(p => p.id === nino.person).quota
  assert.deepEqual(await line({action:'talkMore',person:nino.person,amount:20}),{used:100,limit:120,asked:false,declined:false,own:null,extra:20})
  assert.equal((await ask(nino)).value.quota.used,101)
  // A personal limit replaces the common one. Zero turns the assistant off.
  assert.equal((await line({action:'talkLimit',person:nino.person,limit:0})).limit,20)
  assert.equal((await ask(nino)).value.error,'quota')
  await run(nino,{action:'talkAsk'})
  assert.equal((await line({action:'talkMore',person:nino.person,amount:0})).declined,true)
  assert.equal((await run(nino,{action:'talkAsk'})).value.quota.asked,false)
  assert.equal(mail.length,2)
  assert.equal((await line({action:'talkLimit',person:nino.person,limit:null})).limit,120)
  assert.equal((await run(admin,{action:'talkLimit',limit:50})).value.limit,50)
  for (const limit of [-1,1.5,1001,'50',null]) assert.equal((await run(admin,{action:'talkLimit',limit})).status,400)
  assert.equal((await run(admin,{action:'talkMore',person:customer.person,amount:20})).status,400)

  // The next month starts from the common limit, without the additions.
  advance(5 * 86400000)
  assert.deepEqual((await run(nino,{action:'chat'})).value.quota,{used:0,limit:50,asked:false,declined:false})
})

test('an employee is not held to the daily number of customers',async() => {
  const {join,ask} = fixture()
  const nino = join('nino@example.com',{staff:true}), customer = join('customer@example.com')
  for (let i = 0; i < 30; i++) assert.equal((await ask(customer)).status,200)
  assert.equal((await ask(customer)).value.error,'limit')
  for (let i = 0; i < 31; i++) assert.equal((await ask(nino)).status,200)
})

test('the administrator sees who asked, how much, about what, and every answer',async() => {
  const {join,run,ask,sheets,advance} = fixture()
  const admin = join('admin@example.com',{role:'admin'}), nino = join('nino@example.com',{staff:true}), customer = join('customer@example.com',{name:'გიორგი'})
  const quiet = join('quiet@example.com'), idle = join('idle@example.com',{staff:true})
  const {thread} = (await ask(nino)).value
  await ask(nino,'რა ღირს?',{thread})
  await ask(customer,'მზის პანელები მინდა')
  await ask(null,'camera for a shop')
  const {people,spent,limit} = (await run(admin,{action:'talks'})).value
  assert.equal(limit,100)
  assert.equal(spent,20000)
  const line = who => people.find(p => p.id === who.person)
  assert.deepEqual({...line(nino),time:0,quota:0},{id:nino.person,email:nino.email,name:'',kind:'staff',total:2,month:2,cost:10000,time:0,topics:{kondicireba:1,other:1},quota:0})
  assert.equal(line(customer).name,'გიორგი')
  assert.equal(line(quiet),undefined)
  assert.equal(line(idle).total,0) // so that a limit can be set before the first question
  const guest = people.find(p => p.kind === 'guest')
  assert.deepEqual(guest.topics,{videokamerebi:1})

  const {threads} = (await run(admin,{action:'talks',person:nino.person})).value
  assert.deepEqual(threads.map(({time,...rest}) => rest),[{id:thread,title:'როგორი კონდიციონერი მჭირდება?',count:2,topic:'kondicireba'}])
  const {turns} = (await run(admin,{action:'talks',person:nino.person,thread})).value
  assert.deepEqual(turns.map(({question,answer}) => [question,answer]),[['როგორი კონდიციონერი მჭირდება?','პასუხი'],['რა ღირს?','პასუხი']])
  assert.equal((await run(admin,{action:'talks',person:customer.person,thread})).status,404)
  assert.equal((await run(admin,{action:'talks',person:'x'})).status,400)
  // Rows from before the topic and cost were recorded.
  sheets.Conversations.push([customer.person,'old',Date.UTC(2026,10,2),'{"question":"ვენტილაცია ოფისში","answer":"a"}'])
  assert.equal((await run(admin,{action:'talks',person:customer.person})).value.threads.find(t => t.id === 'old').topic,'ventilacia')
  advance(25 * 3600000)
  assert.ok(!(await run(admin,{action:'talks'})).value.people.some(p => p.kind === 'guest'))
})

test('topics are found in Georgian, in Georgian typed in Latin letters, and in English',() => {
  for (const [question,id] of [['რა ღირს კონდიციონერის მონტაჟი?','kondicireba'],['ra girs kondicioneris montaji','kondicireba'],['სამაცივრე საკანი მინდა','samacivro'],
    ['სახანძრო სიგნალიზაცია','saxandzro-qselebi'],['ვიდეოკამერები მაღაზიისთვის','videokamerebi'],['მზის სადგური 10 კილოვატი','mzis-sadgurebi'],['How do I choose an AC unit? heating','kondicireba'],
    ['What ventilation does my office need?','ventilacia'],['smart home automation','chkviani-shenobebi'],['რას აკეთებს Smartcon?','other'],['გამარჯობა','other']]) assert.equal(topic(question),id,question)
  assert.equal(main(['other','ventilacia','other'],'x'),'ventilacia')
})
