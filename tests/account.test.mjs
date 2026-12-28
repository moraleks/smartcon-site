import {test} from 'node:test'
import {solarDefaults} from '../lib/solar-price.mjs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import {handler, mobile, request} from '../api/account.mjs'
import {prompt} from '../lib/consultant.mjs'

test('the Georgian and English accounts have the same private page headers',()=>{
  const {headers} = JSON.parse(fs.readFileSync('vercel.json','utf8'))
  const accountHeaders = path => headers.find(rule=>rule.source===path)?.headers
  assert.deepEqual(accountHeaders('/account'),accountHeaders('/en/account'))
  assert.ok(accountHeaders('/account').some(h=>h.key==='Cache-Control' && h.value.includes('no-store')))
  assert.ok(accountHeaders('/account').some(h=>h.key==='Content-Security-Policy' && h.value.includes("frame-ancestors 'none'")))
})

function fixture(model) {
  const mail = [], rows = [Array(8).fill('')], props = {}, formulas = []
  let now = Date.UTC(2026,11,20), columns = 8
  const post = {down:false,quota:100}
  const makeSheet = (rows,wide) => ({
    appendRow(list){rows.push(list)},
    deleteRow(row){rows.splice(row-1,1)},
    getLastRow: () => rows.length, getMaxRows: () => 1000, getMaxColumns:()=>columns, insertColumnsAfter:(_,n)=>columns+=n,
    getRange(r,c,n,w) {
      assert.ok(c-1+w<=(wide || columns) || !w)
      return {
        setNumberFormat(format){this.text=format==='@';return this},
        getValues:()=>rows.slice(r-1,r-1+n).map(row=>Array.from({length:w},(_,i)=>row[c-1+i] ?? '')),
        setValues([list]){const row=rows[r-1] ||= [];row.splice(c-1,list.length,...list)},
        setValue(v){if(/^[=+]/.test(v))formulas.push(v);this.setValues([[String(v).replace(/^'/,'')]])},
        // What Sheets did on the live site: a number without its plus, or in plain-text cells a stray equals sign.
        setRichTextValues([list]){const row=rows[r-1] ||= [];row.splice(c-1,list.length,...list.map(v=>!/^\+\d+$/.test(v) ? v : this.text ? '='+v : Number(v)))},
        setRichTextValue(v){this.setRichTextValues([[v]])},
        createTextFinder(value) {
          return {matchEntireCell(b){this.exact=b;return this},matchCase(){return this},
            replaceAllWith(v){for(const row of rows) if(row[c-1]===value) row[c-1]=v},
            findNext(){const i=rows.findIndex((row,j)=>j>0 && (this.exact ? row[c-1]===value : row[c-1].includes(value)))
              return i<0 ? null : {getRow:()=>i+1}}}
        }
      }
    }
  })
  const chats=[]
  const sheets = {Accounts:makeSheet(rows)}
  const key = 'a'.repeat(64)
  const source=['Code','Files','Knowledge','Staff','Work','Talks'].map(name=>fs.readFileSync(`workspace/${name}.gs`,'utf8')).join('\n').replace('REPLACE_WITH_SHA256_OF_SERVER_KEY',createHash('sha256').update(key).digest('hex'))
  const ctx=vm.createContext({
    Date:class extends Date {static now(){return now}},
    ContentService:{createTextOutput:value=>({setMimeType:()=>JSON.parse(value)}),MimeType:{}},
    Session:{getEffectiveUser:()=>({getEmail:()=>'info@smartcon.ge'})},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    Utilities:{DigestAlgorithm:{},Charset:{},formatDate:date=>date.toISOString(),computeDigest:(_,s)=>Array.from(createHash('sha256').update(s).digest()),getUuid:randomUUID},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],getProperties:()=>({...props}),
      setProperty:(k,v)=>props[k]=v,setProperties:v=>Object.assign(props,v),deleteProperty:k=>delete props[k]})},
    MailApp:{sendEmail:m=>{if(post.down)throw Error('Mail is down');mail.push(m)},getRemainingDailyQuota:()=>post.quota},
    SpreadsheetApp:{flush(){},openById:()=>({getSheetByName:key=>sheets[key],insertSheet:key=>sheets[key]=makeSheet(key==='Conversations'?chats:[],20)}),newRichTextValue:()=>({setText:s=>({build:()=>s})})}
  })
  vm.runInContext(source,ctx)
  const call=body=>{
    assert.ok(!Object.hasOwn(body,'password'))
    return ctx.doPost({postData:{contents:JSON.stringify(body)}})
  }
  const api=handler(call,key,model)
  async function run(body,cookie,origin='https://smartcon.ge',ip='127.0.0.1') {
    const out={}
    await api({method:'POST',body,headers:{origin,host:'smartcon.ge',cookie,'content-type':'application/json','x-vercel-forwarded-for':ip}},
      {setHeader:(k,v)=>out[k]=v,status:status=>({json:value=>Object.assign(out,{status,value})})})
    return out
  }
  const send=async email=>{
    const result=await run({action:'send',email})
    assert.equal(result.status,200)
    assert.deepEqual(result.value,{})
    return mail.at(-1).body.match(/\b\d{6}\b/)[0]
  }
  return {run,send,rows,sheets,call,props,chats,mail,formulas,post,retry:()=>ctx.retryRequests(),advance:ms=>now+=ms}
}
test('email verification, isolated profiles, repeat sign-in and revoked sessions',async()=>{
  const {run,send,rows,advance}=fixture()
  const email='a@example.com'
  const code=await send(email)
  assert.equal(rows.length,1)
  assert.equal((await run({action:'send',email})).status,429)
  const verify={action:'verify',email,code}
  const first=await run(verify)
  assert.equal(first.value.email,email)
  assert.match(first['Set-Cookie'],/HttpOnly; Secure; SameSite=Lax/)
  const cookie=first['Set-Cookie'].split(';')[0]
  assert.equal((await run(verify)).value.error,'code')
  const edit={action:'save',account:first.value.id,name:'ანა',services:['saxandzro','qselebi']}
  assert.equal((await run(edit,cookie)).value.name,'ანა')
  const second='other@example.com'
  const other=await run({action:'verify',email:second,code:await send(second)})
  const otherCookie=other['Set-Cookie'].split(';')[0]
  assert.equal((await run(edit,otherCookie)).status,401)
  assert.equal((await run({action:'current',email},otherCookie)).value.email,second)
  assert.equal((await run({action:'current'},cookie)).value.name,'ანა')
  assert.equal((await run({action:'logout'},cookie)).status,200)
  assert.equal((await run(edit,cookie)).status,401)
  advance(61000)
  const repeat=await run({...verify,code:await send(email)})
  assert.equal(repeat.value.id,first.value.id)
  assert.deepEqual(repeat.value.services,['saxandzro-qselebi'])
  assert.equal(rows.length,3)
  advance(401*86400000)
  assert.equal((await run(edit,repeat['Set-Cookie'])).status,401)
})
test('expiry, guess budget, denied origins and untrusted requests',async()=>{
  const {send,advance,run,call,rows}=fixture()
  const email='test@example.org'
  const v={action:'verify',email,code:await send(email)}
  advance(600001)
  assert.equal((await run(v)).value.error,'code')
  v.code=await send(email)
  for(let i=0;i<5;i++) assert.equal((await run({...v,code:v.code==='000000'?'000001':'000000'})).status,400)
  assert.equal((await run(v)).value.error,'code')
  assert.equal((await run(v,'','https://other.example')).status,403)
  assert.equal((await run({action:'send',email:'a@example.com,b@example.com'})).status,400)
  assert.equal(call({action:'send',email,key:'invalid'}).error,'unavailable')
  assert.equal(rows.length,1)
})

test('guest chats transfer on verification only, persist on sign-out, and stay private',async()=>{
  const prompts=[]
  const {run,send,chats,advance}=fixture(async body=>{
    prompts.push(body)
    return {answer:'კონსულტაცია',cost:1800}
  })
  const ask={action:'ask',question:'=1+1',account:'',turns:[{role:'system',content:'spoof'}]}
  const first=await run(ask)
  assert.equal(first.status,200)
  const guest=first['Set-Cookie'][0].split(';')[0]
  const thread=first.value.thread
  assert.equal(prompts[0].store,false)
  assert.deepEqual(prompts[0].input,[{role:'user',content:ask.question}])
  assert.equal(chats[1][3][0],'{')
  assert.equal((await run({action:'chat',thread})).status,404)
  assert.equal((await run({action:'chat',thread},guest)).value.turns.length,1)
  const email='a@example.com'
  const code=await send(email)
  const verify={action:'verify',email,code}
  assert.equal((await run({...verify,code:code==='111111'?'000000':'111111'},guest)).status,400)
  assert.ok(chats[1][0].startsWith('g:'))
  const login=await run(verify,guest)
  assert.equal(login.status,200)
  const session=login['Set-Cookie'][0].split(';')[0]
  assert.match(login['Set-Cookie'][1],/Max-Age=0/)
  const account=login.value.id
  assert.equal((await run({action:'chat',thread},guest)).status,404)
  const continuation=await run({...ask,thread,question:'შემდეგ?',account},session)
  assert.equal(continuation.value.turns.length,2)
  assert.equal(prompts[1].input[1].content,'კონსულტაცია')
  assert.ok(!JSON.stringify(prompts[1]).includes(email))
  assert.equal((await run({...ask,account},session)).value.threads.length,2)
  assert.equal(prompts[2].input.length,1)
  const other='other@example.com'
  const login2=await run({...verify,email:other,code:await send(other)})
  const cookie2=login2['Set-Cookie'].split(';')[0]
  assert.equal((await run({action:'chat',thread,account},cookie2)).status,404)
  assert.equal((await run({...ask,thread,account:login2.value.id},cookie2)).status,404)
  assert.equal((await run({...ask,thread,account},cookie2)).status,401)
  assert.equal((await run({action:'finish',thread},session)).status,400)
  assert.equal(prompts.length,3)
  await run({action:'logout'},session)
  assert.equal((await run({action:'chat',thread},session)).status,401)
  advance(61000)
  const again=await run({action:'verify',email,code:await send(email)})
  const restored=await run({action:'chat',thread},again['Set-Cookie'].split(';')[0])
  assert.equal(restored.value.turns.length,2)
})

test('a guest gets five answers, then only the invitation to register',async()=>{
  let calls=0
  const {run,props,advance,send}=fixture(async()=>{calls++;return {answer:'ok',cost:900}})
  const ask={action:'ask',question:'Office cooling',account:''}
  assert.equal((await run({action:'chat'})).value.left,5)
  let cookie=''
  for (let i=0;i<5;i++) {
    const result=await run(ask,cookie)
    assert.equal(result.status,200)
    assert.equal(result.value.left,4-i)
    const set=[result['Set-Cookie']].flat().map(value=>value.split(';')[0])
    cookie=i ? cookie.split('; ')[0]+'; '+set[0] : set.join('; ')
  }
  const spent=props['cost-2026-12']
  for (let i=0;i<2;i++) {
    const refused=await run(ask,cookie)
    assert.equal(refused.status,403)
    assert.deepEqual(refused.value,{error:'register'})
  }
  assert.equal(calls,5)
  assert.equal(props['cost-2026-12'],spent)
  assert.equal((await run({action:'chat'},cookie)).value.left,0)
  // The count outlives the daily limit, and a different address does not reset it.
  advance(2*86400000)
  assert.equal((await run(ask,cookie,undefined,'127.0.0.2')).value.error,'register')
  // An edited count is ignored; the per-address limit still applies.
  assert.equal((await run({action:'chat'},cookie.replace('asked=5','asked=1'))).value.left,5)
  const email='guest@example.com'
  const login=await run({action:'verify',email,code:await send(email)},cookie)
  const session=login['Set-Cookie'][0].split(';')[0]
  const next=await run({...ask,account:login.value.id},session+'; '+cookie)
  assert.equal(next.status,200)
  assert.ok(!('left' in JSON.parse(JSON.stringify(next.value))))
})

test('monthly cap, failed reservations, daily limit, and guest expiry',async()=>{
  let calls=0
  const {run,props,advance,chats}=fixture(async()=>{
    if (++calls===1) throw Error('Ambiguous')
    return {answer:'test',cost:1100}
  })
  const ask={action:'ask',question:'Solar',account:''}
  const failed=await run(ask)
  assert.equal(failed.status,503)
  assert.equal(props['cost-2026-12'],'20000')
  const guest=failed['Set-Cookie'].split(';')[0]
  assert.equal((await run(ask,guest)).value.error,'busy')
  advance(91000)
  for(let i=0;i<5;i++) assert.equal((await run(ask,guest)).status,200)
  assert.equal((await run(ask,guest)).value.error,'register')
  assert.equal(props['cost-2026-12'],'25500')
  advance(86400001)
  assert.equal((await run({action:'chat'},guest)).value.threads.length,0)
  assert.equal(chats.length,1)
  props['cost-2026-12']='4880001'
  assert.equal((await run(ask,guest)).value.error,'budget')
  assert.equal(calls,6)
  advance(15*86400000)
  assert.equal((await run(ask,guest)).status,200)
  assert.equal(props['cost-2027-01'],'1100')
})

test('only recent whole turns in this conversation fit the reserved model budget',()=>{
  const turns=Array.from({length:12},(_,i)=>({question:'q'+i,answer:'a'+i,private:'profile'}))
  const small=prompt('next',turns,'en')
  assert.equal(small.input.length,11)
  assert.equal(small.input[0].content,'q7')
  assert.equal(small.input.at(-1).content,'next')
  assert.equal(small.max_output_tokens,800)
  assert.ok(!JSON.stringify(small.input).includes('profile'))
  const large=prompt('ა'.repeat(1200),turns.map(t=>({...t,answer:'დ'.repeat(1600)})),'ka')
  assert.ok(Buffer.byteLength(large.instructions+JSON.stringify(large.input))<=12000)
  assert.equal(large.input.length%2,1)
  assert.equal(large.input.at(-2).role,'assistant')
})

test('a pending request reserves budget before another visitor can spend it',async()=>{
  let finish
  const waiting=new Promise(resolve=>{finish=resolve})
  let calls=0
  const {run,props}=fixture(async()=>{calls++;await waiting;return {answer:'Done',cost:1000}})
  const ask={action:'ask',question:'office ventilation',account:''}
  props['cost-2026-12']='4880000'
  const first=run(ask)
  assert.equal((await run(ask)).value.error,'budget')
  assert.equal(calls,1)
  finish()
  assert.equal((await first).status,200)
  assert.equal(props['cost-2026-12'],'4881000')
})

test('password setup requires recent verification, reset is single-use and revokes old sessions',async()=>{
  const {run,send,rows,advance,mail}=fixture(async()=>({answer:'ok',cost:900}))
  const email='verified@example.org'
  const password='a really long test passphrase'
  const replacement='სრულიად ახალი საცდელი პაროლი'
  const login={action:'passwordLogin',email,password}
  const create={action:'createPassword',password}
  assert.equal((await run({action:'passwordLookup',email})).status,400)
  assert.equal((await run(create)).status,401)
  const missing=await run(login)
  assert.equal(missing.value.error,'credentials')
  const signed=await run({action:'verify',email,code:await send(email)})
  const first=signed['Set-Cookie'].split(';')[0]
  assert.equal(signed.value.canCreatePassword,true)
  assert.deepEqual((await run(login)).value,missing.value)
  assert.equal((await run({...create,password:'short'},first)).status,400)
  const saved=await run(create,first)
  assert.equal(saved.value.hasPassword,true)
  assert.equal(saved.value.canCreatePassword,false)
  assert.match(rows[1][7],/^pbkdf2-sha256:600000:[a-f0-9]{32}:[a-f0-9]{64}$/)
  assert.ok(!JSON.stringify(saved).includes('pbkdf2'))
  assert.ok(!JSON.stringify(rows).includes(password))
  assert.equal((await run(create,first)).value.error,'reverify')
  assert.deepEqual((await run({...login,password:replacement})).value,missing.value)
  const ask=await run({action:'ask',account:'',question:'Office ventilation'})
  const guest=ask['Set-Cookie'][0].split(';')[0]
  const second=await run(login,guest)
  assert.equal(second.value.id,signed.value.id)
  const cookie=second['Set-Cookie'][0].split(';')[0]
  assert.equal((await run({action:'chat'},cookie)).value.thread,ask.value.thread)
  advance(61000)
  const reset={action:'resetPassword',email,password:replacement,code:await send(email)}
  assert.equal((await run(reset)).value.error,'code')
  advance(61000)
  const request={action:'sendReset',email,lang:'en'}
  assert.equal((await run(request)).status,200)
  assert.equal((await run(request)).status,429)
  assert.match(mail.at(-1).subject,/reset/)
  reset.code=mail.at(-1).body.match(/\b\d{6}\b/)[0]
  assert.equal((await run({action:'verify',email,code:reset.code})).value.error,'code')
  assert.equal((await run(reset)).status,200)
  assert.equal((await run(reset)).value.error,'code')
  for(const stale of [cookie,first]) assert.equal((await run({action:'chat'},stale)).status,401)
  assert.equal((await run(login)).value.error,'credentials')
  const fresh=await run({...login,password:replacement})
  assert.equal(fresh.value.id,signed.value.id)
  assert.equal((await run({action:'chat'},fresh['Set-Cookie'].split(';')[0])).value.thread,ask.value.thread)
  assert.equal(rows.length,2)
})

test('expired enrollment and recovery, unknown emails, rate limits and OTP fallback',async()=>{
  const {run,send,rows,advance,mail}=fixture()
  const email='other@example.org', password='sample test only password'
  await run({action:'sendReset',email})
  const code=mail.at(-1).body.match(/\b\d{6}\b/)[0]
  assert.equal((await run({action:'resetPassword',password,email,code})).value.error,'code')
  assert.equal(rows.length,1)
  advance(61000)
  const session=await run({action:'verify',email,code:await send(email)})
  advance(600001)
  assert.equal((await run({action:'createPassword',password},session['Set-Cookie'])).value.error,'reverify')
  await run({action:'sendReset',email})
  const expired=mail.at(-1).body.match(/\b\d{6}\b/)[0]
  advance(600001)
  assert.equal((await run({action:'resetPassword',password,email,code:expired})).value.error,'code')
  for(let i=0;i<8;i++)assert.equal((await run({action:'passwordLogin',email,password})).status,401)
  assert.equal((await run({action:'passwordLogin',email,password})).status,429)
  assert.equal((await run({action:'verify',email,code:await send(email)})).status,200)
})

test('registration activates only with the emailed code, then the password signs in',async()=>{
  const {run,rows,mail,advance}=fixture()
  const email='new@example.org', password='registration passphrase'
  const code=()=>mail.at(-1).body.match(/\b\d{6}\b/)[0]
  const start={action:'sendRegister',email}
  const started=await run(start)
  assert.deepEqual([started.status,started.value,started['Set-Cookie']],[200,{},undefined])
  assert.equal(rows.length,1)
  assert.equal((await run({action:'passwordLogin',email,password})).status,401)
  const register={action:'register',email,password,code:code()}
  assert.equal((await run({...register,password:'5char'})).status,400)
  assert.equal((await run({...register,password:'sixsix',code:register.code==='000000'?'000001':'000000'})).value.error,'code')
  assert.equal((await run({action:'verify',email,code:register.code})).value.error,'code')
  assert.equal((await run({action:'resetPassword',email,password,code:register.code})).value.error,'code')
  assert.equal(rows.length,1)
  const active=await run(register)
  assert.equal(active.value.hasPassword,true)
  assert.match(active['Set-Cookie'],/Max-Age=34560000/)
  assert.equal((await run(register)).value.error,'code')
  assert.ok(!JSON.stringify(rows).includes(password))
  const signed=await run({action:'passwordLogin',email,password})
  assert.equal(signed.value.id,active.value.id)
  const old=signed['Set-Cookie'].split(';')[0]
  advance(61000)
  await run(start)
  const again=await run({...register,password:'a different passphrase',code:code()})
  assert.equal(again.value.id,active.value.id)
  assert.equal(rows.length,2)
  assert.deepEqual((await run({action:'current'},old)).value,{})
  assert.equal((await run({action:'passwordLogin',email,password})).status,401)
})

test('returning visitors stay signed in until they sign out',async()=>{
  const {run,send,advance}=fixture()
  const email='stay@example.org'
  const signed=await run({action:'verify',email,code:await send(email)})
  const cookie=signed['Set-Cookie'].split(';')[0]
  for(const action of ['current','chat','current']) {
    advance(300*86400000)
    const visit=await run({action},cookie)
    assert.equal(visit.status,200)
    assert.ok(visit['Set-Cookie'].startsWith(cookie+'; Max-Age=34560000'))
  }
  assert.equal((await run({action:'logout'},cookie)).status,200)
  assert.deepEqual((await run({action:'current'},cookie)).value,{})
})

test('a phone number is normalized, stored as text on its own account and loses verification when changed',async()=>{
  for(const text of ['555 12 34 56','995555123456','+995 (555) 12-34-56','00995555123456']) assert.equal(mobile(text),'+995555123456')
  assert.equal(mobile('+44 7911 123456'),'+447911123456')
  for(const text of ['','32 2 123456','+995322123456','55512345','=1+1','+995555123456x',5]) assert.equal(mobile(text),'')
  const {run,send,rows,formulas}=fixture()
  const email='phone@example.org'
  const signed=await run({action:'verify',email,code:await send(email)})
  const cookie=signed['Set-Cookie'].split(';')[0]
  assert.equal(signed.value.phone,'')
  const save={action:'phone',phone:'555123456',account:signed.value.id}
  assert.equal((await run(save)).status,401)
  assert.equal((await run({...save,phone:'123'},cookie)).value.error,'phone')
  assert.equal((await run({...save,account:'other'},cookie)).value.error,'session')
  assert.equal((await run({...save,account:undefined},cookie)).status,400)
  const done=await run(save,cookie)
  assert.deepEqual([done.value.phone,done.value.phoneVerified],['+995555123456',false])
  assert.equal(rows[0][8],'ტელეფონი')
  assert.deepEqual(formulas,[])
  rows[1][9]='2026-12-28T00:00:00.000Z'
  assert.equal((await run(save,cookie)).value.phoneVerified,true)
  const edit={action:'save',account:signed.value.id,name:'ანა',services:[]}
  assert.equal((await run(edit,cookie)).value.phone,'+995555123456')
  const changed=await run({...save,phone:'599000000'},cookie)
  assert.deepEqual([changed.value.phone,changed.value.phoneVerified],['+995599000000',false])
  assert.equal((await run({action:'current'},cookie)).value.phone,'+995599000000')
  // A number saved before the fix lost its plus. Saving it again keeps the verification.
  rows[1][8]=995599000000
  rows[1][9]='2026-12-28T00:00:00.000Z'
  const older=await run({...save,phone:'599000000'},cookie)
  assert.deepEqual([older.value.phone,older.value.phoneVerified],['+995599000000',true])
})

test('only an administrator edits prices, and estimates need a phone number',async()=>{
  const {run,send,rows,sheets}=fixture()
  const join=async email=>{
    const signed=await run({action:'verify',email,code:await send(email)})
    return {cookie:signed['Set-Cookie'].split(';')[0],account:signed.value.id,admin:signed.value.admin}
  }
  const owner=await join('owner@example.org'), visitor=await join('visitor@example.org')
  assert.equal(owner.admin,false)
  rows[1][10]='admin'
  assert.equal((await run({action:'current'},owner.cookie)).value.admin,true)
  assert.equal((await run({action:'current'},visitor.cookie)).value.admin,false)
  assert.equal((await run({action:'prices'})).status,401)
  assert.equal((await run({action:'prices'},visitor.cookie)).status,403)
  const start=(await run({action:'prices'},owner.cookie)).value
  assert.equal(start.version,0)
  const items=[...start.items.map(item=>({...item,price:item.rule==='percent'?null:77})),
    {name:'კედლის პანელი, სტანდარტული, 80 მმ',en:'Wall panel, standard, 80 mm',rule:'panel',when:'all',size:80,price:77,type:'wall',grade:'standard'}]
  const save={action:'savePrices',items,version:0}
  assert.equal((await run({...save,admin:true},visitor.cookie)).status,403)
  assert.equal(sheets.Prices,undefined)
  assert.equal((await run({...save,items:[{name:'x'}]},owner.cookie)).status,400)
  const saved=await run(save,owner.cookie)
  assert.equal(saved.status,200)
  assert.equal((await run(save,owner.cookie)).value.error,'stale')
  assert.deepEqual((await run({action:'prices'},owner.cookie)).value,{items,version:saved.value.version,solar:solarDefaults})

  const room={L:5,W:4,H:3,prod:'mix',ti:3,tp:10,stock:12000,day:1200,mm:80,run:16,to:32,sun:false,door:2,floor:true,hrs:24,man:2,lit:4,safe:10}
  const ask={action:'estimate',room,account:visitor.account}
  assert.equal((await run(ask)).status,401)
  assert.equal((await run(ask,visitor.cookie)).value.error,'phone')
  await run({action:'phone',phone:'599123456',account:visitor.account},visitor.cookie)
  assert.equal((await run({...ask,room:{...room,L:'5'}},visitor.cookie)).status,400)
  const result=await run(ask,visitor.cookie)
  assert.ok(result.value.estimate.total>0)
  assert.ok(!JSON.stringify(result.value.estimate).includes('77'))
  for(let i=1;i<30;i++) await run(ask,visitor.cookie)
  assert.equal((await run(ask,visitor.cookie)).value.error,'limit')
})

const lead={action:'request',kind:'quote',service:'ventilacia',city:'თბილისი',phone:'+995 555 12-34-56',building:'ოფისი',estimate:'ფართობი — 80 მ²',notes:'=1+1',lang:'ka',website:''}
const waiting=sheet=>sheet.slice(1).filter(row=>!row[9]).length
const table=sheets=>sheets.Requests.getRange(1,1,sheets.Requests.getLastRow(),10).getValues()

test('a request is stored, emailed once and never needs an account',async()=>{
  const {run,sheets,mail,formulas,advance}=fixture()
  const sent=await run(lead)
  assert.deepEqual([sent.status,sent.value,sent['Set-Cookie']],[200,{},undefined])
  assert.equal(mail.length,1)
  assert.equal(mail[0].to,'info@smartcon.ge')
  assert.equal(mail[0].subject,'ახალი მოთხოვნა: ვენტილაცია · თბილისი')
  assert.equal(table(sheets)[1][5],'+995555123456')
  for(const text of ['ტელეფონი: +995555123456','ფართობი — 80 მ²','=1+1','ოფისი']) assert.ok(mail[0].body.includes(text))
  assert.deepEqual(formulas,[])
  // A visitor who lost the answer sends the same text again.
  assert.equal((await run(lead)).status,200)
  assert.equal(table(sheets).length,2)
  assert.equal(mail.length,1)
  advance(25*3600000)
  await run(lead)
  assert.equal(table(sheets).length,3)
  await run({...lead,kind:'call',service:'advice',lang:'en',estimate:'',notes:'',building:''})
  assert.match(mail.at(-1).body,/^ზარის მოთხოვნა \(ინგლისური გვერდი\) · კონსულტაცია/)
})

test('a request survives a failed email and the retry sends it',async()=>{
  const {run,sheets,mail,post,retry}=fixture()
  post.down=true
  assert.equal((await run(lead)).status,200)
  assert.equal((await run({...lead,city:'ბათუმი'})).status,200)
  assert.equal(waiting(table(sheets)),2)
  // A failing trigger makes Google notify the script's owner.
  assert.throws(retry,/Mail is down/)
  assert.equal(mail.length,0)
  assert.equal(waiting(table(sheets)),2)
  post.down=false
  retry()
  assert.equal(mail.length,1)
  assert.match(mail[0].subject,/: 2$/)
  assert.ok(mail[0].body.includes('თბილისი') && mail[0].body.includes('ბათუმი'))
  assert.equal(waiting(table(sheets)),0)
  retry()
  assert.equal(mail.length,1)
})

test('requests leave mail for sign-in codes and are limited per source and per day',async()=>{
  const {run,send,sheets,mail,post,advance,retry}=fixture()
  post.quota=50
  await run(lead)
  assert.equal(mail.length,0)
  assert.equal(waiting(table(sheets)),1)
  await send('a@example.com')
  assert.equal(mail.length,1)
  post.quota=1500
  let stored=1
  for(let i=1;i<10;i++) assert.equal((await run({...lead,notes:'n'+i})).status,(stored++,200))
  assert.equal((await run({...lead,notes:'too many'})).status,429)
  for(let i=0;stored<200;i++) assert.equal((await run({...lead,notes:'m'+i},undefined,undefined,'10.0.0.'+i)).status,(stored++,200))
  assert.equal((await run({...lead,notes:'over'},undefined,undefined,'10.1.0.1')).status,429)
  assert.equal(table(sheets).length,201)
  assert.equal(mail.length,1+20)
  retry()
  assert.equal(mail.length,1+20)
  advance(3600000)
  retry();retry()
  assert.equal(mail.length,1+21)
  assert.match(mail.at(-1).subject,/: 10$/)
  assert.equal((await run({...lead,notes:'again'})).status,429)
  advance(24*3600000)
  assert.equal((await run({...lead,notes:'again'})).status,200)
})

test('malformed, oversized and automated requests are refused',async()=>{
  const {run,sheets,mail}=fixture()
  for(const change of [{website:'http://spam.example'},{website:undefined},{kind:'other'},{service:'constructor'},{service:'ventilation'},
    {city:' '},{city:5},{phone:'12345'},{phone:'+99555512345x'},{notes:'ა'.repeat(3001)},{estimate:'ა'.repeat(1501)},{building:undefined}])
    assert.equal((await run({...lead,...change})).status,400,JSON.stringify(change).slice(0,60))
  assert.equal((await run(lead,undefined,'https://evil.example')).status,403)
  assert.equal(sheets.Requests,undefined)
  assert.equal(mail.length,0)
  const clean=request({...lead,city:'თბილისი\nBcc: x',notes:'ერთი\r\nორი\u000bსამი'})
  assert.equal(clean.city,'თბილისი Bcc: x')
  assert.equal(clean.notes,'ერთი\nორი სამი')
})

test('only an administrator edits the knowledge base, and the chat gets only fitting topics',async()=>{
  const prompts=[]
  const {run,send,rows,sheets,formulas,advance}=fixture(async body=>{prompts.push(body);return {answer:'ok',cost:900}})
  const join=async email=>{
    const signed=await run({action:'verify',email,code:await send(email)})
    return signed['Set-Cookie'].split(';')[0]
  }
  const owner=await join('owner@example.org'), visitor=await join('visitor@example.org')
  rows[1][10]='admin'
  const save={action:'knowledgeSave',title:'გარანტია კონდიციონერზე',text:'=მონტაჟზე გარანტია ორი წელია.'}
  assert.equal((await run({action:'knowledge'})).status,401)
  assert.equal((await run({action:'knowledge'},visitor)).status,403)
  assert.equal((await run(save,visitor)).status,403)
  assert.equal(sheets.Knowledge,undefined)
  assert.deepEqual((await run({action:'knowledge'},owner)).value.items,[])
  assert.equal((await run({...save,text:' '},owner)).status,400)
  assert.equal((await run({...save,text:'ა'.repeat(2001)},owner)).status,400)
  const first=(await run(save,owner)).value.item
  assert.equal(first.text,save.text)
  const phone=(await run({action:'knowledgeSave',title:'სამუშაო საათები',text:'+995 555 000 000, ორშაბათიდან პარასკევამდე 10:00-18:00.'},owner)).value.item
  assert.deepEqual((await run({action:'knowledge'},owner)).value.items,[first,phone].map(({id,title,text,updated})=>({id,title,text,updated})))
  assert.deepEqual(formulas,[])

  const ask=async question=>{advance(1000);assert.equal((await run({action:'ask',question,account:rows[2][5]},visitor)).status,200);return prompts.at(-1).instructions}
  const warranty=await ask('რამდენი წლის გარანტიას იძლევით?')
  assert.ok(warranty.includes('ორი წელია') && !warranty.includes('10:00'))
  assert.ok((await ask('ra garantia aqvs?')).includes('ორი წელია'))
  assert.ok((await ask('რომელ საათებში მუშაობთ?')).includes('10:00'))
  assert.ok(!(await run({action:'chat'},visitor)).value.notes)

  advance(1000)
  const edited=(await run({...save,...first,text:'გარანტია სამი წელია.',action:'knowledgeSave'},owner)).value.item
  assert.equal(edited.id,first.id)
  assert.equal(sheets.Knowledge.getLastRow(),3)
  assert.equal((await run({...first,action:'knowledgeSave'},owner)).value.error,'stale')
  assert.equal((await run({action:'knowledgeDelete',id:first.id,updated:first.updated},owner)).value.error,'stale')
  assert.equal((await run({action:'knowledgeDelete',id:edited.id,updated:edited.updated},visitor)).status,403)
  assert.equal((await run({action:'knowledgeDelete',id:edited.id,updated:edited.updated},owner)).status,200)
  assert.deepEqual((await run({action:'knowledge'},owner)).value.items.map(item=>item.id),[phone.id])
})

test('company notes stay inside the reserved request size and out of unrelated questions',()=>{
  const notes=Array.from({length:200},(_,i)=>({title:'ვენტილაცია '+i,text:'ვენტილაციის აღწერა '+'დ'.repeat(700)}))
  const turns=Array.from({length:5},()=>({question:'q',answer:'დ'.repeat(1600)}))
  const full=prompt('ვენტილაცია '+'ა'.repeat(1180),turns,'ka',notes)
  assert.ok(full.instructions.includes('ვენტილაცია'))
  assert.ok(Buffer.byteLength(full.instructions+JSON.stringify(full.input))<=20000)
  const none=prompt('გამარჯობა',[],'ka',notes)
  assert.equal(none.instructions,prompt('გამარჯობა',[],'ka').instructions)
  const follow=prompt('რა ღირს?',[{question:'სამაცივრე საკანი მინდა',answer:'კარგი'}],'ka',[...notes,{title:'სამაცივრე საკნები',text:'პატარა საკანი 5000 ლარიდან.'}])
  assert.ok(follow.instructions.includes('5000'))
})
