import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import {handler} from '../api/documents.mjs'
import {handler as accountHandler} from '../api/account.mjs'
import {workspace,key} from './workspace.mjs'

function fixture() {
  const space = workspace()
  const files = handler(space.call,key,space.send), accounts = accountHandler(space.call,key)
  function join(email, {role = '',trusted = true} = {}) {
    const token = randomBytes(32).toString('hex'), id = crypto.randomUUID()
    const session = createHmac('sha256',key).update('session:'+token).digest('hex')
    space.sheets.Accounts.push([email,'','','','',id,JSON.stringify([{hash:session,expires:Date.UTC(2028,1,1),...trusted ? {trusted:1} : {}}]),'','+995555123456','',role])
    return {email,account:id,cookie:'__Host-smartcon='+token}
  }
  async function run(api, method, who, {body,url = '/api/documents',headers = {}} = {}) {
    const out = {headers:{},bytes:[]}
    await api({method,url,body,headers:{origin:method === 'GET' ? undefined : 'https://smartcon.ge',host:'smartcon.ge',cookie:who?.cookie,'content-type':'application/json','x-vercel-forwarded-for':'127.0.0.1',...headers}},
      {setHeader:(k,v) => out.headers[k]=v,status:status => ({json:value => Object.assign(out,{status,value})}),
        write:b => out.bytes.push(b),end(){out.status=200},destroy(){out.status='cut'}})
    out.bytes = Buffer.concat(out.bytes)
    return out
  }
  const post = (who, body) => run(files,'POST',who,{body:{account:who?.account,...body}})
  const account = (who, body) => run(accounts,'POST',who,{body})
  const get = (who, id, name = 'staff') => run(files,'GET',who,{url:`/api/documents?${name}=${id}`})
  const card = {action:'staffSave',name:'ნინო მაისურაძე',email:'nino@example.com',phone:'555 11 22 33',position:'ელექტრიკოსი',started:'2026-11-02',status:'active'}
  async function upload(who, staff, bytes, more = {}) {
    const started = await post(who,{action:'staffStart',staff,kind:'contract',until:'',name:'contract.pdf',size:bytes.length,...more})
    if (started.status !== 200) return started
    return run(files,'PUT',who,{body:bytes,headers:{'content-type':'application/octet-stream','x-upload':started.value.ticket,'x-from':'0'}})
  }
  return {...space,join,post,account,get,card,upload}
}
const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'),randomBytes(400)])

test('an employee sees only their own card and documents, kept in their own Drive folder',async() => {
  const {join,post,get,card,upload,account,drive,sheets,staff} = fixture()
  const admin = join('owner@example.com',{role:'admin'}), nino = join('nino@example.com'), gio = join('gio@example.com'), guest = join('customer@example.com')
  const one = (await post(admin,card)).value.employee
  const two = (await post(admin,{...card,name:'გიო',email:'GIO@example.com',phone:''})).value.employee
  assert.equal(one.phone,'+995555112233')
  const id = (await upload(admin,one.id,pdf,{until:'2027-11-02'})).value.file.id

  const stored = [...drive.values()].find(f => f.bytes)
  const folder = drive.get(stored.parents[0]), root = drive.get(folder.parents[0])
  assert.deepEqual([folder.name,root.name,root.parents],['ნინო მაისურაძე','Smartcon - თანამშრომლები',undefined])
  assert.ok([...drive.values()].some(f => f.mimeType.endsWith('spreadsheet') && drive.get(f.parents[0]) === root))
  // Nothing about employees reaches the customer spreadsheet.
  assert.deepEqual(Object.keys(sheets),['Accounts'])

  const mine = (await post(nino,{action:'staffMe'})).value.employee
  assert.deepEqual([mine.name,mine.documents.map(d => [d.id,d.kind,d.until])],['ნინო მაისურაძე',[[id,'contract','2027-11-02']]])
  assert.deepEqual((await post(gio,{action:'staffMe'})).value.employee.documents,[])
  assert.ok((await get(nino,id)).bytes.equals(pdf))
  assert.ok((await get(admin,id)).bytes.equals(pdf))
  assert.equal((await get(gio,id)).status,404)
  assert.equal((await get(guest,id)).status,403)
  assert.equal((await get(null,id)).status,401)
  assert.equal((await get(nino,id,'id')).status,404)
  for (const body of [{action:'staffMe'},{action:'staffAll'}]) assert.equal((await post(guest,body)).status,403)
  for (const body of [{action:'staffAll'},card,{action:'staffInvite',staff:one.id},{action:'staffDelete',staff:one.id},{action:'staffDrop',file:id}]) {
    assert.equal((await post(nino,body)).status,403)
  }
  assert.equal((await upload(nino,one.id,pdf)).status,403)
  assert.deepEqual([nino,guest].map(who => who.email),['nino@example.com','customer@example.com'])
  assert.equal((await account(nino,{action:'current'})).value.staff,true)
  assert.equal((await account(guest,{action:'current'})).value.staff,false)
  assert.deepEqual((await post(admin,{action:'staffAll'})).value.employees.map(e => [e.id,e.registered]),[[one.id,true],[two.id,true]])
  assert.deepEqual(staff.History.slice(1).map(h => h[2]),['add','add','add document','download','download'])
})

test('a new device needs an emailed code, also for the administrator',async() => {
  const {join,post,get,card,account,mail} = fixture()
  const admin = join('owner@example.com',{role:'admin',trusted:false}), other = join('x@example.com')
  assert.equal((await post(admin,{action:'staffAll'})).value.error,'confirm')
  assert.equal((await post(admin,card)).value.error,'confirm')
  assert.equal((await get(admin,crypto.randomUUID())).value.error,'confirm')
  assert.equal((await account(other,{action:'staffCode',email:other.email})).status,403)
  assert.equal((await account(admin,{action:'staffCode',email:other.email})).status,401)
  assert.equal((await account(null,{action:'staffCode',email:admin.email})).status,401)
  assert.equal(mail.length,0)
  assert.equal((await account(admin,{action:'staffCode',email:admin.email})).status,200)
  assert.equal(mail[0].to,admin.email)
  const code = mail[0].body.match(/\b\d{6}\b/)[0], wrong = code === '111111' ? '222222' : '111111'
  assert.equal((await account(admin,{action:'staffVerify',email:admin.email,code:wrong})).value.error,'code')
  // The code is only for this purpose: it cannot sign in or reset a password.
  assert.equal((await account(null,{action:'verify',email:admin.email,code})).value.error,'code')
  assert.equal((await post(admin,{action:'staffAll'})).value.error,'confirm')
  assert.equal((await account(admin,{action:'staffVerify',email:admin.email,code})).status,200)
  assert.equal((await post(admin,{action:'staffAll'})).status,200)
})

test('invitations, changed addresses, ended employment and deletion',async() => {
  const {join,post,get,card,upload,mail,advance,drive,staff} = fixture()
  const admin = join('owner@example.com',{role:'admin'}), nino = join('nino@example.com')
  let one = (await post(admin,card)).value.employee
  const save = async more => {
    const result = await post(admin,{...card,staff:one.id,updated:one.updated,...more})
    if (result.status === 200) one = result.value.employee
    return result
  }
  assert.equal((await post(admin,{action:'staffInvite',staff:one.id})).status,200)
  assert.equal(mail[0].to,'nino@example.com')
  assert.equal((await post(admin,{action:'staffInvite',staff:one.id})).status,429)
  const id = (await upload(admin,one.id,pdf)).value.file.id
  assert.equal((await post(admin,card)).value.error,'exists')
  assert.equal((await post(admin,{...card,staff:one.id,updated:'old'})).value.error,'stale')
  assert.equal((await post(admin,{action:'staffDelete',staff:one.id})).status,400)

  advance(1000)
  await save({email:'new@example.com',name:'ნინო ახალი'})
  assert.ok([...drive.values()].some(f => f.name === 'ნინო ახალი'))
  assert.equal(one.invited,'')
  assert.equal((await post(nino,{action:'staffMe'})).status,403)
  advance(1000)
  await save({})
  assert.equal((await post(nino,{action:'staffMe'})).status,200)
  advance(1000)
  await save({status:'ended'})
  assert.equal((await get(nino,id)).status,403)
  assert.equal((await post(admin,{action:'staffInvite',staff:one.id})).status,400)
  assert.equal((await post(admin,{action:'staffDelete',staff:one.id})).status,200)
  assert.deepEqual((await post(admin,{action:'staffAll'})).value.employees,[])
  assert.equal((await get(admin,id)).status,404)
  assert.ok(!JSON.stringify([staff.Employees,staff.Documents]).match(/ნინო|nino|contract\.pdf/))
  assert.equal((await post(admin,card)).status,200)
})

test('wrong cards and documents are refused',async() => {
  const {join,post,card,upload} = fixture()
  const admin = join('owner@example.com',{role:'admin'})
  for (const more of [{name:''},{name:'a/b'},{email:'x'},{started:'2026-02-30'},{started:'x'},{status:'boss'},{position:5}]) {
    assert.equal((await post(admin,{...card,...more})).status,400,JSON.stringify(more))
  }
  assert.equal((await post(admin,{...card,phone:'12'})).value.error,'phone')
  assert.equal((await post(admin,{...card,account:'x'})).status,401)
  const {id} = (await post(admin,card)).value.employee
  assert.equal((await upload(admin,id,pdf,{kind:'secret'})).status,400)
  assert.equal((await upload(admin,id,pdf,{until:'soon'})).status,400)
  assert.equal((await upload(admin,id,Buffer.from('<html>'))).value.error,'type')
  assert.equal((await upload(admin,crypto.randomUUID(),pdf)).status,404)
  // A customer upload cannot be turned into an employee document.
  assert.equal((await post(admin,{action:'start',staff:id,name:'x.pdf',size:10})).status,400)
})
