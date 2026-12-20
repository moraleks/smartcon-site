import {test} from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import {handler} from '../api/account.mjs'

test('the Georgian and English accounts have the same private page headers',()=>{
  const {headers} = JSON.parse(fs.readFileSync('vercel.json','utf8'))
  const accountHeaders = path => headers.find(rule=>rule.source===path)?.headers
  assert.deepEqual(accountHeaders('/account'),accountHeaders('/en/account'))
  assert.ok(accountHeaders('/account').some(h=>h.key==='Cache-Control' && h.value.includes('no-store')))
  assert.ok(accountHeaders('/account').some(h=>h.key==='Content-Security-Policy' && h.value.includes("frame-ancestors 'none'")))
})

function fixture() {
  const mail = [], rows = [[]], props = {}
  let now = Date.now()
  const sheet = {
    getLastRow: () => rows.length, getMaxRows: () => 1000,
    getRange(r,c,n,w) {
      return {
        setNumberFormat(){return this},
        getValues:()=>[rows[r-1].slice(c-1,c-1+w)],
        setValues([list]){const row=rows[r-1] ||= [];row.splice(c-1,list.length,...list)},
        setValue(v){this.setValues([[v]])},
        setRichTextValue(v){this.setValue(v)},
        createTextFinder(value) {
          return {matchEntireCell(b){this.exact=b;return this},matchCase(){return this},
            findNext(){const i=rows.findIndex((row,j)=>j>0 && (this.exact ? row[c-1]===value : row[c-1].includes(value)))
              return i<0 ? null : {getRow:()=>i+1}}}
        }
      }
    }
  }
  const key = 'a'.repeat(64)
  const source=fs.readFileSync('workspace/Code.gs','utf8').replace('REPLACE_WITH_SHA256_OF_SERVER_KEY',createHash('sha256').update(key).digest('hex'))
  const ctx=vm.createContext({
    Date:class extends Date {static now(){return now}},
    ContentService:{createTextOutput:value=>({setMimeType:()=>JSON.parse(value)}),MimeType:{}},
    Session:{getEffectiveUser:()=>({getEmail:()=>'info@smartcon.ge'})},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    Utilities:{DigestAlgorithm:{},Charset:{},computeDigest:(_,s)=>Array.from(createHash('sha256').update(s).digest()),getUuid:randomUUID},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],getProperties:()=>({...props}),
      setProperty:(k,v)=>props[k]=v,setProperties:v=>Object.assign(props,v),deleteProperty:k=>delete props[k]})},
    MailApp:{sendEmail:m=>mail.push(m),getRemainingDailyQuota:()=>100},
    SpreadsheetApp:{flush(){},openById:()=>({getSheetByName:()=>sheet}),newRichTextValue:()=>({setText:s=>({build:()=>s})})}
  })
  vm.runInContext(source,ctx)
  const call=body=>ctx.doPost({postData:{contents:JSON.stringify(body)}})
  const api=handler(call,key)
  async function run(body,cookie,origin='https://smartcon.ge') {
    const out={}
    await api({method:'POST',body,headers:{origin,host:'smartcon.ge',cookie,'content-type':'application/json','x-vercel-forwarded-for':'127.0.0.1'}},
      {setHeader:(k,v)=>out[k]=v,status:status=>({json:value=>Object.assign(out,{status,value})})})
    return out
  }
  const send=async email=>{
    const result=await run({action:'send',email})
    assert.equal(result.status,200)
    assert.deepEqual(result.value,{})
    return mail.at(-1).body.match(/\b\d{6}\b/)[0]
  }
  return {run,send,rows,call,advance:ms=>now+=ms}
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
  const edit={action:'save',account:first.value.id,name:'ანა',services:['qselebi']}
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
  assert.equal(repeat.value.services[0],'qselebi')
  assert.equal(rows.length,3)
  advance(8*86400000)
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
