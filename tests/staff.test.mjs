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
  async function run(api, method, who, {body,url = '/api/documents',headers = {},host = 'staff.smartcon.ge'} = {}) {
    const out = {headers:{},bytes:[]}
    await api({method,url,body,headers:{origin:method === 'GET' ? undefined : 'https://'+host,host,cookie:who?.cookie,'content-type':'application/json','x-vercel-forwarded-for':'127.0.0.1',...headers}},
      {setHeader:(k,v) => out.headers[k]=v,status:status => ({json:value => Object.assign(out,{status,value})}),
        write:b => out.bytes.push(b),end(){out.status=200},destroy(){out.status='cut'}})
    out.bytes = Buffer.concat(out.bytes)
    return out
  }
  const post = (who, body, host) => run(files,'POST',who,{body:{account:who?.account,...body},host})
  const account = (who, body, host) => run(accounts,'POST',who,{body,host})
  const get = (who, id, name = 'staff') => run(files,'GET',who,{url:`/api/documents?${name}=${id}`})
  const card = {action:'staffSave',name:'ნინო მაისურაძე',email:'nino@example.com',phone:'555 11 22 33',position:'ელექტრიკოსი',started:'2026-11-02',status:'active',contract:'',home:'',role:''}
  const form = {name:'ნინო მაისურაძე',phone:'555 11 22 33',contract:'12/2026',home:'თბილისი, საცდელი ქუჩა 1'}
  const apply = (who, more = {}) => post(who,{action:'staffApply',data:{...form,...more}})
  // The employee registers and the administrator approves.
  async function hire(admin, who, more) {
    assert.equal((await apply(who,more)).status,200)
    const {employees} = (await post(admin,{action:'staffAll'})).value
    const one = employees.find(e => e.email === who.email)
    const result = await post(admin,{action:'staffApprove',staff:one.id,updated:one.updated})
    assert.equal(result.status,200,JSON.stringify(result.value))
    space.mail.length = 0
    return result.value.employee
  }
  async function upload(who, staff, bytes, more = {}) {
    const started = await post(who,{action:'staffStart',staff,kind:'contract',until:'',name:'contract.pdf',size:bytes.length,...more})
    if (started.status !== 200) return started
    return run(files,'PUT',who,{body:bytes,headers:{'content-type':'application/octet-stream','x-upload':started.value.ticket,'x-from':'0'}})
  }
  return {...space,join,post,account,get,card,upload,form,apply,hire}
}
const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'),randomBytes(400)])

test('an employee sees only their own card and documents, kept in their own Drive folder',async() => {
  const {join,post,get,card,upload,account,drive,sheets,staff,hire} = fixture()
  const admin = join('owner@example.com',{role:'admin'}), nino = join('nino@example.com'), gio = join('gio@example.com'), guest = join('customer@example.com')
  const one = (await post(admin,card)).value.employee
  const two = (await post(admin,{...card,name:'გიო',email:'GIO@example.com',phone:''})).value.employee
  assert.equal(one.phone,'+995555112233')
  // A card alone gives no access.
  assert.equal((await post(nino,{action:'staffMe'})).status,403)
  await hire(admin,nino)
  await hire(admin,gio)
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
  assert.deepEqual(staff.History.slice(1).map(h => h[2]),['add','add','register','approve','register','approve','add document','download','download'])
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
  const {hire,join,post,get,card,upload,mail,advance,drive,staff} = fixture()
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
  one = await hire(admin,nino)
  assert.equal((await post(nino,{action:'staffMe'})).status,200)
  assert.equal((await post(admin,{action:'staffInvite',staff:one.id})).status,400)
  advance(1000)
  await save({email:'new@example.com',name:'ნინო ახალი'})
  assert.ok([...drive.values()].some(f => f.name === 'ნინო ახალი'))
  assert.equal(one.invited,'')
  assert.equal((await post(nino,{action:'staffMe'})).status,403)
  advance(1000)
  await save({})
  // The address was changed, so its owner has to register again.
  assert.equal((await post(nino,{action:'staffMe'})).status,403)
  one = await hire(admin,nino)
  assert.equal((await post(nino,{action:'staffMe'})).status,200)
  advance(1000)
  await save({status:'ended'})
  assert.equal((await get(nino,id)).status,403)
  assert.equal((await post(admin,{action:'staffInvite',staff:one.id})).status,400)
  assert.equal((await post(admin,{action:'staffDelete',staff:one.id})).status,200)
  assert.deepEqual((await post(admin,{action:'staffAll'})).value.employees,[])
  assert.equal((await get(admin,id)).status,404)
  assert.ok(!JSON.stringify([staff.Employees,staff.Documents]).match(/ნინო|nino|contract\.pdf|საცდელი/))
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

async function team() {
  const space = fixture(), {join,hire} = space
  const admin = join('owner@example.com',{role:'admin'}), nino = join('nino@example.com'), gio = join('gio@example.com')
  nino.id = (await hire(admin,nino)).id
  gio.id = (await hire(admin,gio,{name:'გიორგი ბერიძე'})).id
  const project = {name:'ოფისი',text:'აღწერა',address:'თბილისი',start:'2026-12-01',end:'2027-02-01',status:'active',stages:[{name:'მონტაჟი',until:'2027-01-10',done:false}],members:[nino.id,gio.id],lead:'2',head:'',place:'',from:'',to:'',days:'12345',plan:[{id:crypto.randomUUID(),name:'კაბელი',amount:'100',unit:'მეტრი',date:'2027-01-10'}]}
  const act = async (who, action, item, data) => space.post(who,{action,...item ? {id:item.id,updated:item.updated} : {},data})
  const made = async (...args) => {
    const result = await act(...args)
    assert.equal(result.status,200,JSON.stringify(result.value))
    space.advance(1000)
    return result.value.item
  }
  return {...space,admin,nino,gio,act,made,project,office:await made(admin,'staffProject',null,project),
    task:{staff:nino.id,title:'კაბელის გაყვანა',text:'მეორე სართული',start:'2026-12-29',due:'2027-01-05',pay:'150'},
    see:async who => (await space.post(who,{action:who === admin ? 'staffAll' : 'staffMe'})).value}
}

test('a task goes from offer to approved pay, and only its own employee can answer',async() => {
  const {admin,nino,gio,act,made,office,task,see,mail,upload,get,post} = await team()
  let item = await made(admin,'staffTask',null,{...task,project:office.id})
  assert.equal(item.status,'new')
  assert.equal(mail.at(-1).to,'nino@example.com')
  assert.ok(!mail.at(-1).body.includes('150'))
  assert.notEqual((await act(gio,'staffTaskAnswer',item,{status:'accepted',comment:''})).status,200)
  assert.notEqual((await act(nino,'staffTaskReport',item,{report:'მზადაა',hours:'8'})).status,200)
  assert.equal((await act(nino,'staffTaskAnswer',item,{status:'declined',comment:''})).status,400)
  assert.equal((await act(nino,'staffTaskReview',item,{status:'approved',comment:''})).status,403)
  assert.equal((await upload(nino,nino.id,pdf,{kind:'report',task:item.id})).status === 200,false)
  item = await made(nino,'staffTaskAnswer',item,{status:'accepted',comment:''})
  const photo = await upload(nino,nino.id,pdf,{kind:'report',task:item.id})
  assert.equal(photo.status,200)
  assert.equal((await get(gio,photo.value.file.id)).status,404)
  assert.notEqual((await upload(gio,gio.id,pdf,{kind:'report',task:item.id})).status,200)
  assert.notEqual((await upload(nino,nino.id,pdf)).status,200)
  item = await made(nino,'staffTaskReport',item,{report:'მზადაა',hours:'8'})
  assert.notEqual((await post(nino,{action:'staffDrop',file:photo.value.file.id})).status,200)
  assert.equal((await act(admin,'staffTask',item,{...task,project:office.id,pay:'1'})).value.error,'stale')
  assert.equal((await act(admin,'staffTaskReview',item,{status:'returned',comment:''})).status,400)
  item = await made(admin,'staffTaskReview',item,{status:'returned',comment:'დაამატეთ ფოტო'})
  item = await made(nino,'staffTaskReport',item,{report:'დავამატე',hours:'9'})
  const old = item
  item = await made(admin,'staffTaskReview',item,{status:'approved',comment:''})
  assert.equal((await act(admin,'staffTaskReview',old,{status:'approved',comment:''})).value.error,'stale')
  const mine = await see(nino)
  assert.deepEqual(mine.pay.map(p => [p.kind,p.amount,p.status,p.task]),[['task','150','expected',item.id]])
  const other = await see(gio)
  assert.deepEqual([other.pay,other.tasks],[[],[]])
  // A colleague's calendar shows the work but not its pay or report.
  assert.deepEqual(Object.keys(other.team[0]).sort(),['due','id','project','staff','start','title'])
})

test('changed terms need a new answer',async() => {
  const {admin,nino,act,made,office,task} = await team()
  let item = await made(admin,'staffTask',null,{...task,project:office.id})
  item = await made(nino,'staffTaskAnswer',item,{status:'accepted',comment:''})
  assert.equal((await made(admin,'staffTask',item,{...task,project:office.id})).status,'accepted')
  assert.equal((await made(admin,'staffTask',item,{...task,project:office.id,pay:'90'})).status,'new')
  assert.equal((await act(nino,'staffTaskReport',item,{report:'x',hours:''})).value.error,'stale')
})

test('projects are seen by their members and changed by administrators only',async() => {
  const {admin,nino,gio,act,made,office,project,see} = await team()
  assert.deepEqual((await see(nino)).projects.map(p => p.id),[office.id])
  await made(admin,'staffProject',office,{...project,members:[gio.id]})
  assert.deepEqual((await see(nino)).projects,[])
  assert.equal((await act(gio,'staffProject',null,project)).status,403)
  assert.equal((await act(admin,'staffProject',null,{...project,members:[crypto.randomUUID()]})).status,400)
})

// Gives an employee a role the way the administrator's card does.
async function appoint({admin,post,advance}, who, role) {
  const one = (await post(admin,{action:'staffAll'})).value.employees.find(e => e.id === who.id)
  const {name,email,phone,position,started,status,contract,home} = one
  const result = await post(admin,{action:'staffSave',staff:one.id,updated:one.updated,name,email,phone,position,started,status,contract,home,role})
  assert.equal(result.status,200,JSON.stringify(result.value))
  advance(1000)
}

test('a manager gives tasks to their own people only, and hears the answer',async() => {
  const all = await team(), {admin,nino,gio,join,hire,post,act,made,office,project,task,see,mail,account,upload,get,advance} = all
  const mari = join('mari@example.com')
  mari.id = (await hire(admin,mari,{name:'მარიამი'})).id
  const mine = {...task,project:office.id,pay:''}
  assert.equal((await act(gio,'staffTask',null,mine)).status,403)
  const card = async (who, more) => {
    const {employees} = (await post(admin,{action:'staffAll'})).value, one = employees.find(e => e.id === who.id)
    const {name,email,phone,position,started,status,contract,home,role} = one
    const result = await post(admin,{action:'staffSave',staff:one.id,updated:one.updated,name,email,phone,position,started,status,contract,home,role,...more})
    advance(1000)
    return result
  }
  for (const reports of ['x',['x'],[gio.id],[crypto.randomUUID()]]) assert.equal((await card(gio,{reports})).status,400,JSON.stringify(reports))
  assert.equal((await card(gio,{reports:[nino.id]})).status,200)
  assert.equal((await account(gio,{action:'current'})).value.role,'manager')
  // A page that knows nothing of these rights leaves them alone.
  assert.deepEqual((await card(gio,{})).value.employee.reports,[nino.id])
  assert.equal((await act(gio,'staffTask',null,{...mine,staff:mari.id})).status,403)
  assert.equal((await act(gio,'staffTask',null,{...mine,staff:gio.id})).status,403)
  assert.equal((await act(gio,'staffTask',null,{...mine,pay:'50'})).status,403)
  const far = await made(admin,'staffProject',null,{...project,members:[mari.id]})
  assert.equal((await act(gio,'staffTask',null,{...mine,project:far.id})).status,403)

  let item = await made(gio,'staffTask',null,mine)
  assert.equal(item.by,gio.id)
  const paid = await made(admin,'staffTask',null,{...task,project:office.id})
  await made(admin,'staffTask',null,{...task,staff:mari.id,project:far.id})
  const {crew} = await see(gio)
  assert.deepEqual([crew.tasks.map(x => x.id),crew.projects.map(p => p.id)],[[item.id,paid.id],[office.id]])
  assert.ok(!JSON.stringify(crew).includes('150'))
  assert.equal((await see(nino)).crew,undefined)
  // The administrator's task is only shown.
  assert.equal((await act(gio,'staffTask',paid,mine)).status,403)
  assert.equal((await act(gio,'staffTask',paid,{status:'cancelled'})).status,403)

  mail.length = 0
  item = await made(nino,'staffTaskAnswer',item,{status:'declined',comment:'არ ვარ თავისუფალი'})
  assert.deepEqual(mail.map(m => m.to),['gio@example.com'])
  assert.equal((await see(gio)).crew.tasks[0].comment,'არ ვარ თავისუფალი')
  item = await made(gio,'staffTask',item,{...mine,due:'2027-01-08'})
  item = await made(nino,'staffTaskAnswer',item,{status:'accepted',comment:''})
  const photo = (await upload(nino,nino.id,pdf,{kind:'report',task:item.id})).value.file.id
  item = await made(nino,'staffTaskReport',item,{report:'მზადაა',hours:'8'})
  assert.deepEqual((await see(gio)).crew.files.map(f => f.id),[photo])
  assert.equal((await get(gio,photo)).status,200)
  assert.equal((await get(mari,photo)).status,404)
  assert.equal((await act(mari,'staffTaskReview',item,{status:'approved',comment:''})).status,403)
  const contract = (await upload(admin,nino.id,pdf)).value.file.id
  assert.equal((await get(gio,contract)).status,404)
  assert.equal((await made(gio,'staffTaskReview',item,{status:'approved',comment:''})).status,'approved')
  assert.deepEqual((await see(nino)).pay,[])

  assert.equal((await card(gio,{reports:null})).status,200)
  assert.equal((await account(gio,{action:'current'})).value.role,'')
  assert.equal((await see(gio)).crew,undefined)
  assert.equal((await get(gio,photo)).status,404)
  assert.equal((await act(gio,'staffTask',null,mine)).status,403)
})

test('drawings go with a task to whoever has it',async() => {
  const {admin,nino,gio,join,hire,post,made,office,task,see,mail,upload,get,advance,drive} = await team()
  const mari = join('mari@example.com')
  mari.id = (await hire(admin,mari,{name:'მარიამი'})).id
  const one = (await see(admin)).employees.find(e => e.id === gio.id)
  const {name,email,phone,position,started,status,contract,home} = one
  assert.equal((await post(admin,{action:'staffSave',staff:one.id,updated:one.updated,name,email,phone,position,started,status,contract,home,role:'',reports:[nino.id]})).status,200)
  advance(1000)
  const mine = {...task,project:office.id,pay:''}
  let item = await made(gio,'staffTask',null,mine)
  const other = await made(admin,'staffTask',null,{...mine,staff:mari.id})
  const give = (who, id, more = {}) => upload(who,'tasks',pdf,{kind:'brief',task:id,name:'ნახაზი.pdf',...more})
  const sent = await give(gio,item.id)
  assert.equal(sent.status,200,JSON.stringify(sent.value))
  const file = sent.value.file.id
  const theirs = (await give(admin,other.id)).value.file.id
  assert.ok([...drive.values()].some(f => f.name === 'დავალებების ფაილები'))
  // Only the one who gives the task adds files to it.
  for (const [who,id] of [[nino,item.id],[mari,item.id],[gio,other.id],[gio,crypto.randomUUID()]]) assert.notEqual((await give(who,id)).status,200)
  for (const more of [{kind:'other'},{task:undefined}]) assert.equal((await give(admin,item.id,more)).status,400)
  assert.equal((await upload(admin,nino.id,pdf,{kind:'brief',task:item.id})).status,400)
  assert.deepEqual((await see(nino)).attached.map(f => f.id),[file])
  assert.deepEqual((await see(gio)).attached.map(f => f.id),[file])
  assert.deepEqual((await see(mari)).attached.map(f => f.id),[theirs])
  assert.deepEqual((await see(admin)).attached.map(f => f.id),[file,theirs])
  assert.ok((await get(nino,file)).bytes.equals(pdf))
  assert.deepEqual([(await get(gio,file)).status,(await get(mari,file)).status,(await get(nino,theirs)).status],[200,404,404])
  assert.notEqual((await post(nino,{action:'staffDrop',file})).status,200)

  // Files added after the answer are announced once, and the answer stays.
  advance(11 * 60000)
  item = await made(nino,'staffTaskAnswer',item,{status:'accepted',comment:''})
  mail.length = 0
  await give(gio,item.id)
  await give(gio,item.id)
  assert.deepEqual(mail.map(m => m.to),['nino@example.com'])
  assert.equal((await see(nino)).tasks[0].status,'accepted')
  assert.equal((await post(gio,{action:'staffDrop',file})).status,200)
  assert.equal((await get(nino,file)).status,404)

  // With another employee the files go along.
  await made(admin,'staffTask',item,{...mine,staff:mari.id})
  assert.equal((await see(nino)).attached.length,0)
  assert.equal((await see(mari)).attached.length,3)
  assert.notEqual((await give(gio,item.id)).status,200)
})

test('only an administrator or somebody they trust with it sets a position, never their own',async() => {
  const {admin,nino,gio,post,see,advance,account} = await team()
  const set = (who, staff, position, was = '') => post(who,{action:'staffPosition',staff,position,was})
  assert.equal((await set(nino,nino.id,'დირექტორი')).status,403)
  assert.equal((await set(nino,gio.id,'დირექტორი')).status,403)
  const one = (await see(admin)).employees.find(e => e.id === gio.id)
  const {name,email,phone,started,status,contract,home} = one
  assert.equal((await post(admin,{action:'staffSave',staff:one.id,updated:one.updated,name,email,phone,position:'მენეჯერი',started,status,contract,home,role:'',titles:true})).status,200)
  advance(1000)
  assert.equal((await account(gio,{action:'current'})).value.role,'titles')
  assert.equal((await set(gio,gio.id,'დირექტორი','მენეჯერი')).status,403)
  assert.equal((await set(gio,nino.id,'ელექტრიკოსი')).status,200)
  assert.equal((await see(nino)).employee.position,'ელექტრიკოსი')
  assert.equal((await set(gio,nino.id,'სხვა')).value.error,'stale')
  assert.equal((await set(gio,nino.id,'a/b','ელექტრიკოსი')).status,400)
  assert.equal((await set(admin,gio.id,'','მენეჯერი')).status,200)
  assert.equal((await post(gio,{action:'staffAll'})).status,403)
})

test('a material request goes to the supplier and is compared with the plan',async() => {
  const all = await team(), {admin,nino,gio,act,made,office,see,mail,account} = all
  const [line] = office.plan
  const ask = {project:office.id,plan:line.id,text:'',unit:'',amount:'80',install:'2027-01-10',until:'2027-01-09',hour:'10:00',address:'თბილისი, საცდელი ქუჩა 1'}
  assert.equal((await see(gio)).buying,undefined)
  await appoint(all,gio,'supplier')
  assert.equal((await account(gio,{action:'current'})).value.role,'supplier')
  mail.length = 0
  let item = await made(nino,'staffAsk',null,ask)
  // Two days before the installation, as the project says.
  assert.deepEqual([item.text,item.unit,item.order,item.status],['კაბელი','მეტრი','2027-01-08','requested'])
  assert.deepEqual(mail.map(m => m.to),['gio@example.com'])
  assert.equal((await see(nino)).projects[0].plan[0].asked,80)
  const other = await made(nino,'staffAsk',null,{...ask,plan:'',text:'სამაგრი',unit:'ცალი',amount:'5'})
  for (const more of [{amount:'0'},{amount:'ბევრი'},{until:'2027-01-11'},{address:' '},{install:''},{hour:'25:00'},{plan:'',text:'',unit:'ცალი'}]) {
    assert.equal((await act(nino,'staffAsk',null,{...ask,...more})).status,400,JSON.stringify(more))
  }
  assert.notEqual((await act(nino,'staffAsk',null,{...ask,plan:crypto.randomUUID()})).status,200)
  assert.notEqual((await act(nino,'staffAsk',null,{...ask,project:crypto.randomUUID()})).status,200)
  const {buying} = await see(gio)
  assert.deepEqual([buying.materials.length,buying.projects[0].plan[0].amount],[2,'100'])
  assert.notEqual((await act(nino,'staffGot',item,{})).status,200)
  assert.equal((await act(nino,'staffMaterial',item,{status:'approved',comment:''})).status,403)
  item = await made(gio,'staffMaterial',item,{status:'ordered',comment:'ხვალ მოვა'})
  assert.equal((await act(gio,'staffMaterial',item,{status:'ordered',comment:''})).value.error,'stale')
  item = await made(gio,'staffMaterial',item,{status:'approved',comment:''})
  assert.notEqual((await act(gio,'staffGot',item,{})).status,200)
  assert.equal((await made(nino,'staffGot',item,{})).status,'received')
  assert.equal((await act(gio,'staffMaterial',other,{status:'declined',comment:''})).status,400)
  await made(gio,'staffMaterial',other,{status:'declined',comment:'საწყობშია'})
  // The supplier's role gives nothing else.
  assert.equal((await act(gio,'staffPay',null,{staff:nino.id,date:'2026-12-31',status:'expected',rows:[{kind:'salary',amount:'1',note:''}]})).status,403)
  assert.equal((await see(gio)).payroll,undefined)
  await appoint(all,gio,'')
  assert.equal((await see(gio)).buying,undefined)
  item = (await see(admin)).materials[0]
  assert.equal((await act(gio,'staffMaterial',item,{status:'approved',comment:''})).status,403)
})

test('the accountant enters pay with its purpose, and employees see only their own',async() => {
  const all = await team(), {admin,nino,gio,post,act,made,see,advance} = all
  const pay = {staff:nino.id,date:'2026-12-31',status:'expected',rows:[{kind:'salary',amount:'1000',note:'დეკემბერი'},{kind:'bonus',amount:'500',note:'ვადამდე დასრულება'},{kind:'fine',amount:'200',note:'დაგვიანება'},{kind:'travel',amount:'150',note:'ბათუმი'}]}
  assert.equal((await act(gio,'staffPay',null,pay)).status,403)
  await appoint(all,gio,'accountant')
  for (const rows of [[],[{kind:'salary',amount:'-5',note:''}],[{kind:'salary',amount:'0',note:''}],[{kind:'gift',amount:'5',note:''}],[{kind:'task',amount:'5',note:''}]]) {
    assert.equal((await act(gio,'staffPay',null,{...pay,rows})).status,400,JSON.stringify(rows))
  }
  assert.equal((await act(gio,'staffPay',null,{...pay,date:''})).status,400)
  const {items} = (await act(gio,'staffPay',null,pay)).value
  advance(1000)
  assert.deepEqual((await see(nino)).pay.map(p => [p.kind,p.amount,p.note]),pay.rows.map(({kind,amount,note}) => [kind,amount,note]))
  assert.deepEqual([(await see(nino)).payroll,(await see(gio)).pay.length,(await see(gio)).payroll.length],[undefined,0,4])
  const [salary] = items
  assert.equal((await act(nino,'staffPay',salary,{status:'deleted'})).status,403)
  assert.equal((await made(gio,'staffPay',salary,{staff:nino.id,kind:'salary',amount:'1000',date:'2026-12-31',status:'paid',note:'დეკემბერი'})).status,'paid')
  await made(gio,'staffPay',items[2],{status:'deleted'})
  assert.deepEqual((await see(nino)).pay.map(p => p.kind),['salary','bonus','travel'])
  // The accountant's role gives nothing else.
  assert.equal((await act(gio,'staffTask',null,{})).status === 200,false)
  assert.equal((await post(gio,{action:'staffAll'})).status,403)
  assert.equal((await see(gio)).buying,undefined)
})

test('company documents are for every employee, and only administrators add them',async() => {
  const {admin,nino,gio,upload,get,see,join} = await team()
  assert.notEqual((await upload(nino,'company',pdf)).status,200)
  const {value} = await upload(admin,'company',pdf,{kind:'bulletin'})
  assert.deepEqual((await see(gio)).company.map(d => d.kind),['bulletin'])
  assert.equal((await get(nino,value.file.id)).status,200)
  assert.equal((await get(join('customer@example.com'),value.file.id)).status,403)
})

test('chat messages reach only the people they were sent to',async() => {
  const {admin,nino,gio,post,join,advance,card,see} = await team()
  const say = async (who, to, text) => { const r = await post(who,{action:'staffSay',to,text}); advance(1000); return r }
  const read = async who => (await post(who,{action:'staffChat',since:0})).value.messages?.map(m => m.text)
  assert.equal((await say(nino,'all','სალამი')).status,200)
  assert.equal((await say(nino,gio.id,'პირადი')).status,200)
  assert.equal((await say(gio,'office','კითხვა')).status,200)
  assert.equal((await say(admin,nino.id,'პასუხი')).status,200)
  assert.deepEqual(await read(nino),['სალამი','პირადი','პასუხი'])
  assert.deepEqual(await read(gio),['სალამი','პირადი','კითხვა'])
  assert.deepEqual(await read(admin),['სალამი','კითხვა','პასუხი'])
  for (const [to,text] of [['all','  '],['x','a'],[nino.id,'a'],['all','a'.repeat(2001)]]) assert.equal((await say(nino,to,text)).status,400)
  const guest = join('customer@example.com'), device = join('customer2@example.com',{trusted:false})
  for (const who of [guest,device]) assert.equal((await post(who,{action:'staffChat',since:0})).status,403)
  const own = (await see(admin)).employees.find(e => e.id === gio.id)
  await post(admin,{...card,name:own.name,email:own.email,staff:own.id,updated:own.updated,status:'ended'})
  assert.equal((await post(gio,{action:'staffChat',since:0})).status,403)
})

test('an employee registers with all details and waits for an administrator',async() => {
  const {join,post,account,apply,form,mail,staff,advance,drive} = fixture()
  const admin = join('owner@example.com',{role:'admin'}), nino = join('nino@example.com')
  for (const name of Object.keys(form)) assert.equal((await apply(nino,{[name]:' '})).status,400,name)
  assert.equal((await post(null,{action:'staffApply',data:form})).status,401)
  assert.equal((await apply(admin)).value.error,'exists')
  assert.equal((await apply(nino)).status,200)
  assert.equal((await apply(nino,{name:'სხვა'})).status,200)
  assert.equal(mail.filter(m => m.to === 'info@smartcon.ge').length,1)
  assert.ok(!mail[0].body.match(/ნინო|საცდელი/))
  let me = (await account(nino,{action:'current'})).value
  assert.deepEqual([me.staff,me.application],[false,'pending'])
  assert.equal((await post(nino,{action:'staffMe'})).status,403)
  assert.equal(drive.size ? [...drive.values()].some(f => f.name === form.name) : false,false)
  const waiting = async () => (await post(admin,{action:'staffAll'})).value.employees[0]
  let one = await waiting()
  assert.deepEqual([one.status,one.application],['pending',{...form,phone:'+995555112233'}])
  // Nobody can be given work before the approval.
  assert.deepEqual((await post(admin,{action:'staffAll'})).value.people,[])
  for (const action of ['staffApprove','staffDecline']) {
    assert.equal((await post(nino,{action,staff:one.id,updated:one.updated})).status,403)
    assert.equal((await post(admin,{action,staff:one.id,updated:'old'})).value.error,'stale')
  }
  advance(1000)
  assert.equal((await post(admin,{action:'staffDecline',staff:one.id,updated:one.updated})).value.employee.status,'declined')
  assert.equal((await account(nino,{action:'current'})).value.application,'declined')
  assert.ok(!JSON.stringify(staff.Employees).includes('საცდელი'))
  advance(1000)
  assert.equal((await apply(nino)).status,200)
  one = await waiting()
  const done = (await post(admin,{action:'staffApprove',staff:one.id,updated:one.updated})).value.employee
  assert.deepEqual([done.status,done.contract,done.home,done.registered,done.application],['active','12/2026',form.home,true,null])
  assert.equal(mail.at(-1).to,'nino@example.com')
  me = (await account(nino,{action:'current'})).value
  assert.deepEqual([me.staff,me.application],[true,''])
  assert.equal((await post(nino,{action:'staffMe'})).value.employee.contract,'12/2026')
  assert.equal((await apply(nino)).value.error,'exists')
})

test('employee pages answer only on their own address',async() => {
  const {join,post,account} = fixture()
  const admin = join('owner@example.com',{role:'admin'})
  assert.equal((await post(admin,{action:'staffAll'},'smartcon.ge')).status,403)
  assert.equal((await account(admin,{action:'staffCode',email:admin.email},'smartcon.ge')).status,403)
  assert.equal((await account(admin,{action:'current'},'smartcon.ge')).status,200)
  assert.equal((await post(admin,{action:'staffAll'})).status,200)
})

test('an administrator can look at an employee\'s pages, without the messages',async() => {
  const {admin,nino,gio,post,made,office,task,staff} = await team()
  await made(admin,'staffTask',null,{...task,project:office.id})
  await post(nino,{action:'staffSay',to:gio.id,text:'პირადი'})
  const own = (await post(nino,{action:'staffMe'})).value, view = (await post(admin,{action:'staffMe',staff:nino.id})).value
  assert.deepEqual({...view,account:''},{...own,account:''})
  assert.ok(!JSON.stringify(view).includes('პირადი'))
  assert.equal(staff.History.at(-1)[2],'view')
  // Nobody else can ask for another employee.
  assert.equal((await post(gio,{action:'staffMe',staff:nino.id})).value.employee.id,gio.id)
})

test('the administrator\'s own cabinet lists names and positions, without an emailed code',async() => {
  const {join,post,card,apply} = fixture()
  const admin = join('owner@example.com',{role:'admin',trusted:false}), manager = join('manager@example.com',{role:'admin'})
  const nino = join('nino@example.com'), gio = join('gio@example.com')
  const team = who => post(who,{action:'team'},'smartcon.ge')
  assert.deepEqual((await team(admin)).value.people,[])
  await post(manager,card)
  await apply(gio,{name:'გიორგი ბერიძე'})
  assert.deepEqual((await team(admin)).value,{people:[
    {name:'ნინო მაისურაძე',position:'ელექტრიკოსი',status:'active',role:''},{name:'გიორგი ბერიძე',position:'',status:'pending',role:''}]})
  assert.equal((await team(nino)).status,403)
  assert.equal((await team()).status,401)
  // The full cards still answer only on the employees' address, after the code.
  assert.equal((await post(admin,{action:'staffAll'},'smartcon.ge')).status,403)
  assert.equal((await post(admin,{action:'staffAll'})).value.error,'confirm')
})

test('attendance: marks with place, phone and photo, and a forgotten mark is never an absence',async() => {
  const {join,post,hire,card,get,staff,drive,mail,tick,advance,pending} = fixture()
  const admin = join('owner@example.com',{role:'admin'}), a = join('nino@example.com'), b = join('gio@example.com'), c = join('ana@example.com')
  const nino = await hire(admin,a), gio = await hire(admin,b,{name:'გიო'}), ana = await hire(admin,c,{name:'ანა'})
  const made = await post(admin,{action:'staffProject',data:{name:'ოფისი',text:'',address:'თბილისი',start:'2026-12-01',end:'',status:'active',stages:[],plan:[],lead:'2',
    members:[nino.id,gio.id],head:gio.id,place:'41.7151,44.8271',from:'09:00',to:'18:00',days:'12345'}})
  assert.equal(made.status,200)
  const project = made.value.item.id, phone = crypto.randomUUID(), other = crypto.randomUUID()
  const jpeg = Buffer.concat([Buffer.from([255,216,255]),randomBytes(3000)])
  const mark = (who, data, photo = jpeg, id = crypto.randomUUID()) => post(who,{action:'staffMark',id,photo:photo ? photo.toString('base64') : '',data:{project,...data}})
  const here = {lat:41.7152,lng:44.8272,accuracy:12,device:phone}
  // Nothing is recorded before the employee has read the notice.
  assert.equal((await mark(a,{kind:'in',...here})).status,400)
  for (const who of [a,b]) assert.ok((await mark(who,{kind:'notice'},null)).value.noticed)
  assert.equal((await mark(c,{kind:'notice'},null)).status,200)
  assert.equal((await mark(c,{kind:'in',...here})).status,404) // not on the project

  // 28 December 2026 is a Monday. The clock starts at 04:00 in Tbilisi.
  tick()
  assert.equal(mail.length,0)
  advance(5.3 * 3600000) // 09:18
  tick()
  tick()
  assert.deepEqual(mail.map(m => m.to).sort(),['gio@example.com','nino@example.com']) // once each
  const id = crypto.randomUUID()
  const came = (await mark(a,{kind:'in',...here},jpeg,id)).value.item
  assert.deepEqual([came.day,came.flags,came.photo,Number(came.distance) < 20],['2026-12-28','',true,true])
  assert.equal(came.time.slice(11,16),'05:18') // the server's clock
  // A repeated request adds nothing, a second arrival is refused.
  assert.equal((await mark(a,{kind:'in',...here},jpeg,id)).value.item.id,id)
  assert.equal((await mark(a,{kind:'in',...here})).status,409)
  const far = (await mark(b,{kind:'in',lat:41.73,lng:44.8271,accuracy:20,device:phone},null)).value.item
  assert.deepEqual(far.flags.split(' ').sort(),['far','nophoto','shared'])

  // Photos: the employee and the administrators.
  const photo = (who, mark = id) => get(who,mark+'&month=2026-12','mark')
  assert.ok((await photo(a)).bytes.equals(jpeg))
  assert.ok((await photo(admin)).bytes.equals(jpeg))
  assert.equal((await photo(b)).status,404)

  // The unexpected check comes by email and is answered once.
  mail.length = 0
  for (let i = 0; i < 50; i++) { advance(600000); tick() } // until 17:38
  const asked = (await post(a,{action:'staffMe'})).value.days.marks.filter(m => m.kind === 'ask' && m.staff === nino.id)
  assert.ok(asked.length >= 1 && asked.length <= 2)
  assert.equal(mail.filter(m => m.to === 'nino@example.com' && m.subject.includes('შემოწმება')).length,asked.length)
  assert.equal((await mark(a,{kind:'check',answers:asked[0].id,...here,device:other})).value.item.flags,'newphone')
  assert.equal((await mark(a,{kind:'check',answers:asked[0].id,...here})).status,409)
  assert.equal((await mark(a,{kind:'start',note:'კაბელი',...here},null)).status,200)

  // Forgetting to leave brings a reminder, and the time can be added with a reason.
  mail.length = 0
  for (let i = 0; i < 7; i++) { advance(600000); tick() } // until 18:48
  assert.equal(mail.filter(m => m.to === 'nino@example.com').length,1)
  assert.equal((await mark(a,{kind:'out',stated:'18:05',day:'2026-12-28',note:''},null)).status,400)
  assert.equal((await mark(a,{kind:'out',stated:'23:05',day:'2026-12-28',note:'დამავიწყდა'},null)).status,400) // still ahead
  const left = (await mark(a,{kind:'out',stated:'18:05',day:'2026-12-28',note:'დამავიწყდა'},null)).value.item
  assert.deepEqual([left.flags,left.stated],['late','18:05'])

  // The lead sees the times, not the places, and confirms others but not themselves.
  const seen = (await post(b,{action:'staffDays',month:'2026-12'})).value.marks.filter(m => m.staff === nino.id)
  assert.ok(seen.length && seen.every(m => !('lat' in m) && !m.photo && !('device' in m)))
  const verdict = (who, staff, kind, day = '2026-12-28') => post(who,{action:'staffVerdict',data:{staff,project,day,kind,note:''}})
  assert.equal((await verdict(b,nino.id,'present')).value.item.by,gio.id)
  assert.equal((await verdict(b,gio.id,'present')).status,403)
  assert.equal((await verdict(a,gio.id,'absent')).status,403)
  assert.equal((await verdict(admin,gio.id,'absent','2026-12-30')).status,400)
  assert.equal((await verdict(admin,gio.id,'leave','2026-12-30')).status,200)
  // Other employees see only their own days.
  assert.ok((await post(a,{action:'staffDays',month:'2026-12'})).value.marks.every(m => m.staff === nino.id))
  assert.deepEqual((await post(c,{action:'staffDays',month:'2026-12'})).value.marks,[])
  // No row anywhere calls a missing mark an absence.
  assert.ok(!staff['დასწრება 2026-12'].some(row => row[4] === 'absent'))
  // Leave stops the reminders, and nothing is sent on a public holiday.
  mail.length = 0
  advance(39 * 3600000) // 30 December, 09:48
  tick()
  assert.deepEqual(mail.map(m => m.to),['nino@example.com'])
  advance(48 * 3600000) // 1 January
  tick()
  assert.equal(mail.length,1)
})

test('a photo that does not arrive leaves the mark in place',async() => {
  const {join,post,hire,pending} = fixture()
  const admin = join('owner@example.com',{role:'admin'}), a = join('nino@example.com'), nino = await hire(admin,a)
  const project = (await post(admin,{action:'staffProject',data:{name:'ოფისი',text:'',address:'',start:'',end:'',status:'active',stages:[],plan:[],lead:'2',members:[nino.id],head:'',place:'',from:'',to:'',days:''}})).value.item.id
  const send = (data, photo) => post(a,{action:'staffMark',id:crypto.randomUUID(),photo,data:{project,...data}})
  await send({kind:'notice'},'')
  assert.equal((await send({kind:'in',device:crypto.randomUUID()},Buffer.from('GIF89a').toString('base64'))).status,400)
  const set = pending.set
  pending.set = () => pending // Drive loses the upload
  const {item} = (await send({kind:'in',device:crypto.randomUUID()},Buffer.from([255,216,255,1,2]).toString('base64'))).value
  pending.set = set
  assert.deepEqual([item.flags,item.photo],['nolocation nophoto',false])
  // Google refuses the upload before it begins.
  pending.set = () => { throw Error('no permission') }
  const out = await send({kind:'out',device:item.device || crypto.randomUUID()},Buffer.from([255,216,255,1,2]).toString('base64'))
  pending.set = set
  assert.equal(out.status,200)
  assert.equal(out.value.item.photo,false)
})
