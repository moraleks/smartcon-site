import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import {handler} from '../api/results.mjs'
import {handler as documents} from '../api/documents.mjs'
import {handler as accounts} from '../api/account.mjs'
import coldroom from '../assets/smartcon/coldroom.js'
import solar from '../assets/smartcon/solar.js'
import {defaults} from '../lib/estimate.mjs'
import {workspace,key} from './workspace.mjs'

const base={L:5,W:4,H:3,prod:'mix'},input={...coldroom.defaults(base),...base}
function fixture() {
  const space=workspace()
  const apis={results:handler(space.call,key),documents:documents(space.call,key),account:accounts(space.call,key)}
  function join(email,role='',phone='+995555123456') {
    const token=randomBytes(32).toString('hex'),id=crypto.randomUUID()
    const session=createHmac('sha256',key).update('session:'+token).digest('hex')
    space.sheets.Accounts.push([email,'','','','',id,JSON.stringify([{hash:session,expires:Date.UTC(2028,1,1)}]),'',phone,'',role])
    return {account:id,cookie:'__Host-smartcon='+token}
  }
  async function post(api,who,body,origin='https://smartcon.ge') {
    const out={}
    await apis[api]({method:'POST',url:'/api/'+api,body:{account:who?.account,...body},headers:{origin,host:'smartcon.ge',cookie:who?.cookie,'content-type':'application/json'}},
      {setHeader(){},status:status=>({json:value=>Object.assign(out,{status,value})})})
    return out
  }
  const project=async(who,name)=>(await post('documents',who,{action:'addProject',name})).value.project.id
  return {...space,join,post,project}
}
const save={action:'save',calculator:'coldroom',input}

test('a result is recalculated on the server and stays with its owner',async()=>{
  const {join,post,project,sheets}=fixture()
  const a=join('a@example.com'),b=join('b@example.com'),admin=join('owner@example.com','admin')
  const home=await project(a,'სახლი')
  const saved=await post('results',a,{...save,project:home,input:{...input,extra:'<b>'},result:{kw:1}})
  assert.equal(saved.status,200)
  assert.equal(saved.value.result.result.kw,coldroom.load(input).kw)
  assert.ok(!JSON.stringify(sheets.Results).includes('<b>'))
  const id=saved.value.result.id
  assert.deepEqual((await post('results',a,{action:'list'})).value.results,[saved.value.result])
  assert.deepEqual((await post('results',b,{action:'list'})).value.results,[])
  assert.equal((await post('results',b,{...save,project:home})).status,404)
  assert.equal((await post('results',b,{action:'delete',result:id})).status,404)
  assert.equal((await post('results',{...b,account:a.account},{action:'delete',result:id})).status,401)
  assert.equal((await post('results',null,{action:'list'})).status,401)
  assert.equal((await post('results',a,{action:'list'},'https://example.com')).status,403)
  assert.equal((await post('results',a,{action:'all'})).status,403)
  const all=(await post('results',admin,{action:'all'})).value.customers
  assert.deepEqual(all.map(c=>[c.email,c.phone,c.projects[0].name,c.results[0].id]),[['a@example.com','+995555123456','სახლი',id]])
})
test('only a price given by the server for the same room can be saved',async()=>{
  const {join,post,project,sheets,call}=fixture()
  const a=join('a@example.com'),b=join('b@example.com'),home=await project(a,'სახლი'),other=await project(b,'სახლი')
  sheets.Prices=[[1,a.account,JSON.stringify([{rule:'panel',type:'wall',grade:'standard',size:80,price:10},...defaults.map((item,i)=>({...item,price:[100,1000,5000,2,300,200,2000,6000,37][i]}))])]]
  const {estimate,seal}=(await post('account',a,{action:'estimate',room:input})).value
  const priced={...save,project:home,estimate,seal}
  const saved=(await post('results',a,priced)).value.result
  assert.deepEqual(saved.estimate,estimate)
  assert.doesNotMatch(JSON.stringify(saved),/price|37%|ფასნამატი/)
  assert.equal((await post('results',a,{...priced,estimate:{...estimate,total:1}})).status,409)
  assert.equal((await post('results',a,{...priced,input:{...input,L:9}})).status,409)
  assert.equal((await post('results',a,{...priced,seal:undefined})).status,409)
  assert.equal((await post('results',b,{...priced,project:other})).status,409)
  // null records that an engineer has to price the room, and leaving the price out is allowed.
  assert.equal((await post('results',a,{...priced,estimate:null})).status,409)
  assert.ok(!('estimate' in (await post('results',a,{...save,project:home})).value.result))
})
test('a customer gets the electricity tariff from the price list and nothing else',async()=>{
  const {join,post,sheets}=fixture()
  const a=join('a@example.com')
  assert.deepEqual((await post('account',a,{action:'tariff'})).value,{tariff:35.26})
  sheets.Prices=[[1,a.account,JSON.stringify([{rule:'solar',id:'businessT',price:40.5},{rule:'solar',id:'panel',price:900}])]]
  assert.deepEqual((await post('account',a,{action:'tariff'})).value,{tariff:40.5})
  assert.equal((await post('account',null,{action:'tariff'})).status,401)
  assert.equal((await post('account',{...a,account:'x'},{action:'tariff'})).status,401)
})
test('deleting a result or its project removes the figures from the sheet',async()=>{
  const {join,post,project,sheets}=fixture()
  const a=join('a@example.com'),one=await project(a,'ერთი'),two=await project(a,'ორი')
  const add=async where=>(await post('results',a,{...save,project:where})).value.result.id
  const first=await add(one),second=await add(one),third=await add(two)
  assert.equal((await post('results',a,{action:'delete',result:first})).status,200)
  assert.equal((await post('results',a,{action:'delete',result:first})).status,404)
  assert.equal((await post('documents',a,{action:'deleteProject',project:one})).status,200)
  assert.deepEqual((await post('results',a,{action:'list'})).value.results.map(r=>r.id),[third])
  assert.deepEqual(sheets.Results.slice(1).map(r=>[r[0],r[5],!!r[6]]),[[first,'deleted',false],[second,'deleted',false],[third,'ready',true]])
  assert.equal((await post('results',a,{...save,project:one})).status,404)
})
test('bad requests, missing phone numbers and too many saves are refused',async()=>{
  const {join,post,project,advance}=fixture()
  const a=join('a@example.com'),home=await project(a,'სახლი')
  for(const bad of [{calculator:'toString'},{calculator:['coldroom']},{input:{...input,L:0}},{input:{...input,prod:['mix']}},{input:null},{project:'x'}])
    assert.equal((await post('results',a,{...save,project:home,...bad})).status,400,JSON.stringify(bad))
  assert.equal((await post('results',a,{action:'toString'})).status,400)
  const quiet=join('c@example.com','','')
  assert.equal((await post('results',quiet,{...save,project:await project(quiet,'სახლი')})).status,400)
  for(let i=0;i<60;i++) assert.equal((await post('results',a,{...save,project:home})).status,200)
  assert.equal((await post('results',a,{...save,project:home})).value.error,'limit')
  advance(25*3600000)
  for(let i=0;i<40;i++) await post('results',a,{...save,project:home})
  assert.equal((await post('results',a,{...save,project:home})).value.error,'full')
})
test('a solar station is priced from the same list and saved with its seal',async()=>{
  const {join,post,project,sheets}=fixture(),a=join('a@example.com'),home=await project(a,'სახლი'),station=solar.defaults({})
  sheets.Prices=[[1,a.account,JSON.stringify(['panel','inverter','pitched','work','project'].map(id=>({rule:'solar',id,price:777})))]]
  const {estimate,seal}=(await post('account',a,{action:'estimate',calculator:'solar',room:station})).value
  assert.ok(estimate.total>0 && !JSON.stringify(estimate).includes('777'))
  const entry={action:'save',calculator:'solar',project:home,input:station,estimate,seal}
  const saved=(await post('results',a,entry)).value.result
  assert.deepEqual([saved.estimate,saved.result.kwp],[estimate,solar.load(station).kwp])
  assert.equal((await post('results',a,{...entry,estimate:{...estimate,total:1}})).status,409)
  assert.equal((await post('account',a,{action:'estimate',calculator:'solar',room:input})).status,400)
})
