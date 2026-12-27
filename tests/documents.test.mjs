import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import {handler,CHUNK} from '../api/documents.mjs'
import {workspace,key} from './workspace.mjs'

function fixture() {
  const space = workspace()
  let broken = 0
  const api = handler(space.call,key,(...args) => broken-- > 0 ? Promise.reject(Error('Network')) : space.send(...args))
  function join(email, role = '') {
    const token = randomBytes(32).toString('hex'), id = crypto.randomUUID()
    const session = createHmac('sha256',key).update('session:'+token).digest('hex')
    space.sheets.Accounts.push([email,'','','','',id,JSON.stringify([{hash:session,expires:Date.UTC(2028,1,1)}]),'','+995555123456','',role])
    return {account:id,cookie:'__Host-smartcon='+token}
  }
  async function run(method, who, {body,url = '/api/documents',headers = {},origin = 'https://smartcon.ge'} = {}) {
    const out = {headers:{},bytes:[]}
    await api({method,url,body,headers:{origin:method === 'GET' ? undefined : origin,host:'smartcon.ge',cookie:who?.cookie,'content-type':'application/json',...headers}},
      {setHeader:(k,v) => out.headers[k]=v,status:status => ({json:value => Object.assign(out,{status,value})}),
        write:b => out.bytes.push(b),end(){out.status=200},destroy(){out.status='cut'}})
    out.bytes = Buffer.concat(out.bytes)
    return out
  }
  const post = (who, body, more) => run('POST',who,{body:{account:who?.account,...body},...more})
  const put = (who, ticket, from, bytes) => run('PUT',who,{body:bytes,headers:{'content-type':'application/octet-stream','x-upload':ticket,'x-from':String(from)}})
  const get = (who, id) => run('GET',who,{url:'/api/documents?id='+id})
  const project = async (who, name) => (await post(who,{action:'addProject',name})).value.project.id
  async function upload(who, name, bytes, where) {
    const started = await post(who,{action:'start',project:where,name,size:bytes.length})
    if (started.status !== 200) return started
    let from = 0, answer
    do {
      answer = await put(who,started.value.ticket,from,bytes.subarray(from,from+CHUNK))
      from = answer.value.next
    } while (from)
    return answer
  }
  return {...space,join,post,put,get,project,upload,breakNext:n => broken = n}
}
const pdf = size => Buffer.concat([Buffer.from('%PDF-1.7\n'),randomBytes(size-9)])

test('a large drawing goes up in pieces into the project folder and comes back unchanged, for its owner only',async() => {
  const {join,post,get,project,upload,drive} = fixture()
  const a = join('a@example.com'), b = join('b@example.com'), admin = join('owner@example.com','admin')
  const home = await project(a,'სახლი')
  const bytes = pdf(2*CHUNK+777)
  const done = await upload(a,'გეგმა (1).pdf',bytes,home)
  assert.equal(done.status,200)
  const id = done.value.file.id
  const stored = [...drive.values()].find(f => f.bytes)
  const folder = drive.get(stored.parents[0]), customer = drive.get(folder.parents[0])
  assert.deepEqual([stored.name,folder.name,customer.name],['გეგმა (1).pdf','სახლი','a@example.com'])
  assert.ok(drive.get(customer.parents[0]).name.startsWith('Smartcon'))
  const back = await get(a,id)
  assert.ok(back.bytes.equals(bytes))
  assert.match(back.headers['Content-Disposition'],/^attachment; filename="document\.pdf"; filename\*=UTF-8''%[\w%.]+$/)
  assert.equal(back.headers['Content-Type'],'application/octet-stream')
  assert.equal((await get(b,id)).status,404)
  assert.equal((await get(null,id)).status,401)
  assert.equal((await get(a,'../x')).status,400)
  assert.ok((await get(admin,id)).bytes.equals(bytes))
  assert.deepEqual((await post(b,{action:'list'})).value.files,[])
  assert.equal((await post(b,{action:'deleteFile',file:id})).status,404)
  assert.equal((await post(b,{action:'start',project:home,name:'x.pdf',size:10})).status,404)
  assert.equal((await post(b,{action:'deleteProject',project:home})).status,404)
  assert.equal((await post(a,{action:'deleteFile',file:id,account:b.account})).status,401)
  assert.equal((await post(a,{action:'all'})).status,403)
  const all = (await post(admin,{action:'all'})).value.customers
  assert.deepEqual(all.map(c => [c.email,c.projects[0].name,c.files[0].name]),[['a@example.com','სახლი','გეგმა (1).pdf']])
  assert.ok(!JSON.stringify([all,done.value,(await post(a,{action:'list'})).value]).match(/drive-|google/))
})

test('an interrupted upload continues, and a ticket works only for its own session and size',async() => {
  const {join,post,put,project,breakNext} = fixture()
  const a = join('a@example.com'), b = join('b@example.com')
  const where = await project(a,'ოფისი'), bytes = pdf(CHUNK+500)
  const {ticket} = (await post(a,{action:'start',project:where,name:'p.pdf',size:bytes.length})).value
  assert.ok(!Buffer.from(ticket,'base64url').includes('googleapis'))
  assert.equal((await put(b,ticket,0,bytes.subarray(0,CHUNK))).status,404)
  assert.equal((await put(a,ticket.slice(0,-3)+'AAA',0,bytes.subarray(0,CHUNK))).status,404)
  assert.equal((await put(a,ticket,0,bytes.subarray(0,5))).status,400)
  assert.equal((await put(a,ticket,0,bytes.subarray(0,CHUNK))).value.next,CHUNK)
  breakNext(1)
  assert.equal((await put(a,ticket,CHUNK,bytes.subarray(CHUNK))).status,503)
  assert.equal((await put(a,ticket,0,Buffer.alloc(0))).value.next,CHUNK)
  assert.equal((await put(a,ticket,CHUNK,bytes.subarray(CHUNK))).value.file.name,'p.pdf')
  // The answer can get lost after the last piece, so asking again gives the same file.
  assert.equal((await put(a,ticket,0,Buffer.alloc(0))).value.file.name,'p.pdf')
  assert.equal((await post(a,{action:'list'})).value.files.length,1)
})

test('types, names, sizes and totals are limited',async() => {
  const {join,post,project,upload,advance} = fixture()
  const a = join('a@example.com'), where = await project(a,'=1+1')
  assert.equal((await upload(a,'page.html',Buffer.from('<html>'),where)).value.error,'type')
  assert.equal((await upload(a,'photo.jpg',Buffer.from('<script>x'),where)).value.error,'type')
  assert.equal((await upload(a,'plan.dwg',Buffer.from('AC1032....'),where)).status,200)
  const start = {action:'start',project:where,name:'big.pdf',size:50*1048576}
  assert.equal((await post(a,{...start,size:start.size+1})).status,413)
  for (const name of ['a/b.pdf','x\u202efdp.exe.pdf','','\n.pdf']) assert.equal((await post(a,{...start,name})).status,400)
  assert.equal((await post(a,{action:'addProject',name:'=1+1'})).value.error,'exists')
  assert.equal((await post(a,{...start,project:undefined})).status,400)
  assert.equal((await post(a,start,{origin:'https://other.example'})).status,403)
  for (let i = 0; i < 9; i++) assert.equal((await post(a,start)).status,200)
  assert.equal((await post(a,start)).value.error,'full')
  // Unfinished uploads stop counting after a day.
  advance(25*3600000)
  for (let i = 0; i < 9; i++) assert.equal((await post(a,start)).status,200)
  for (const f of (await post(a,{action:'list'})).value.files) await post(a,{action:'deleteFile',file:f.id})
})

test('the daily limit counts deleted uploads too',async() => {
  const {join,post,project} = fixture()
  const a = join('a@example.com'), where = await project(a,'x')
  let last
  for (let i = 0; i < 21; i++) {
    last = await post(a,{action:'start',project:where,name:'b.pdf',size:50*1048576})
    if (last.status === 200) assert.equal((await post(a,{action:'deleteFile',file:last.value.file})).status,200)
  }
  assert.equal(last.value.error,'limit')
})

test('deleting moves files to the Drive trash, also when an upload finishes late',async() => {
  const {join,post,put,get,project,upload,drive} = fixture()
  const a = join('a@example.com'), where = await project(a,'ბინა'), bytes = pdf(100)
  const id = (await upload(a,'one.pdf',bytes,where)).value.file.id
  const second = (await upload(a,'two.pdf',bytes,where)).value.file.id
  assert.equal((await post(a,{action:'deleteFile',file:id})).status,200)
  assert.equal((await get(a,id)).status,404)
  assert.equal([...drive.values()].find(f => f.name === 'one.pdf').trashed,true)
  assert.equal((await post(a,{action:'renameProject',project:where,name:'აგარაკი'})).value.project.name,'აგარაკი')
  assert.ok([...drive.values()].some(f => f.name === 'აგარაკი'))
  const late = (await post(a,{action:'start',project:where,name:'late.pdf',size:100})).value
  assert.equal((await post(a,{action:'deleteProject',project:where})).status,200)
  assert.equal((await put(a,late.ticket,0,bytes)).status,404)
  assert.equal([...drive.values()].find(f => f.name === 'late.pdf').trashed,true)
  assert.equal((await get(a,second)).status,404)
  const list = (await post(a,{action:'list'})).value
  assert.deepEqual([list.projects,list.files,list.used],[[],[],0])
})
