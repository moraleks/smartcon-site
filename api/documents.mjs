import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
import { workspace, errors, origins, cookie, staffHost } from './account.mjs'
import { employee, application, kinds, date, changes } from '../lib/staff.mjs'

// Vercel accepts request bodies up to 4.5 MB, and Drive wants pieces in multiples of 256 KB.
export const CHUNK = 4 * 1024 * 1024
const starts = (...options) => bytes => options.some(text => bytes.subarray(0,text.length).equals(Buffer.from(text,'latin1')))
const office = starts('PK\x03\x04'), oldOffice = starts('\xd0\xcf\x11\xe0')
// The extension decides the type, and the first bytes have to agree with it.
const types = {
  pdf:['application/pdf',bytes => bytes.subarray(0,1024).includes('%PDF-')],
  dwg:['image/vnd.dwg',starts('AC1')],
  dxf:['image/vnd.dxf',bytes => starts('AutoCAD Binary DXF')(bytes) || !bytes.subarray(0,4096).includes(0)],
  jpg:['image/jpeg',starts('\xff\xd8\xff')],
  jpeg:['image/jpeg',starts('\xff\xd8\xff')],
  png:['image/png',starts('\x89PNG')],
  webp:['image/webp',bytes => starts('RIFF')(bytes) && bytes.subarray(8,12).equals(Buffer.from('WEBP'))],
  heic:['image/heic',bytes => bytes.subarray(4,8).equals(Buffer.from('ftyp'))],
  doc:['application/msword',oldOffice],
  xls:['application/vnd.ms-excel',oldOffice],
  docx:['application/vnd.openxmlformats-officedocument.wordprocessingml.document',office],
  xlsx:['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',office]
}
const extension = name => name.toLowerCase().match(/\.([a-z]+)$/)?.[1]
const kind = name => Object.hasOwn(types,extension(name) || '') ? types[extension(name)] : null
const uuid = /^[a-f0-9-]{36}$/
const monthly = /^20\d\d-(0[1-9]|1[0-2])$/
const PHOTO = 500000 // bytes, taken and reduced by the page
// Control and direction marks could disguise a name, for example its extension.
const label = (value, max) => typeof value === 'string' && value.trim() && value.length <= max &&
  !/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069/\\]/.test(value) ? value.trim() : ''

// The upload address stays encrypted in the page. It works only for the same session, file and size.
const sealKey = key => createHmac('sha256',key).update('document-upload').digest()
function seal(value, key) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm',sealKey(key),iv)
  const body = Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()])
  return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64url')
}
function unseal(text, key) {
  try {
    const bytes = Buffer.from(text,'base64url')
    const decipher = createDecipheriv('aes-256-gcm',sealKey(key),bytes.subarray(0,12),{authTagLength:16})
    decipher.setAuthTag(bytes.subarray(12,28))
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]))
  } catch { return null }
}

export function handler(call, key, send = fetch) {
  return async (req, res) => {
    res.setHeader('Cache-Control','private, no-store')
    const reply = (status, data) => res.status(status).json(data)
    const fail = error => reply(errors[error] || 503,{error})
    try {
      if (!['GET','POST','PUT'].includes(req.method)) return fail('invalid')
      const origin = req.headers.origin
      if (req.method !== 'GET' && (!origins.includes(origin) || origin !== 'https://'+req.headers.host)) return reply(403,{error:'invalid'})
      const token = req.headers.cookie?.match(new RegExp(`(?:^|;\\s*)${cookie}=([0-9a-f]{64})(?:;|$)`))?.[1]
      if (!token) return fail('session')
      if (!key || key.length < 64) throw Error('Missing key')
      const session = createHmac('sha256',key).update('session:'+token).digest('hex')
      const ask = (action, data) => call({action,key,session,...data})

      if (req.method === 'GET') {
        const query = new URL(req.url,'https://smartcon.ge').searchParams
        // A photo of an attendance mark. It was checked to be a JPEG, so the page may show it.
        const mark = query.get('mark')
        if (mark) {
          if (!uuid.test(mark) || !monthly.test(query.get('month')) || !staffHost(req.headers.host)) return fail('invalid')
          const photo = await ask('staffPhoto',{file:mark,month:query.get('month')})
          if (photo.error) return fail(photo.error)
          if (photo.ok !== true || !photo.data) throw Error()
          res.setHeader('Content-Type','image/jpeg')
          res.setHeader('X-Content-Type-Options','nosniff')
          res.write(Buffer.from(photo.data,'base64'))
          return res.end()
        }
        // An employee's document has its own storage and permissions.
        const staff = query.get('staff'), file = staff || query.get('id')
        if (!uuid.test(file) || (staff && !staffHost(req.headers.host))) return fail('invalid')
        let from = 0, size
        do {
          const part = await ask(staff ? 'staffRead' : 'docRead',{file,from})
          if (part.error && !from) return fail(part.error)
          const bytes = Buffer.from(part.data || '','base64')
          if (part.ok !== true || !bytes.length || from + bytes.length > part.size) throw Error()
          if (!from) {
            size = part.size
            // Always a download: a customer's file never opens as a page of this site.
            res.setHeader('Content-Type','application/octet-stream')
            res.setHeader('X-Content-Type-Options','nosniff')
            res.setHeader('Content-Length',size)
            res.setHeader('Content-Disposition',`attachment; filename="document.${extension(part.name)}"; filename*=UTF-8''${encodeURIComponent(part.name).replace(/['()*]/g,c => '%'+c.charCodeAt(0).toString(16))}`)
          }
          from += bytes.length
          if (!res.write(bytes)) await new Promise((done,failed) => {
            res.once('drain',done)
            res.once('close',() => failed(Error('Closed')))
          })
        } while (from < size)
        return res.end()
      }

      const type = req.headers['content-type'] || ''
      if (req.method === 'PUT') {
        if (type !== 'application/octet-stream') return fail('invalid')
        const ticket = unseal(req.headers['x-upload'] || '',key)
        if (!ticket || ticket.session !== session || !(ticket.expires > Date.now())) return fail('missing')
        const {size,upload,name,file,account,staff} = ticket
        const from = Number(req.headers['x-from'])
        // An empty request asks how much has arrived.
        const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
        if (bytes.length) {
          if (!Number.isSafeInteger(from) || from < 0 || bytes.length !== Math.min(CHUNK,size-from)) return fail('invalid')
          if (!from && !kind(name)[1](bytes)) return fail('type')
        }
        const response = await send(upload,{method:'PUT',redirect:'manual',signal:AbortSignal.timeout(60000),
          headers:{'Content-Range':`bytes ${bytes.length ? from+'-'+(from+bytes.length-1) : '*'}/${size}`},body:bytes})
        if (response.status === 308) return reply(200,{next:Number(response.headers.get('range')?.match(/-(\d+)$/)?.[1] ?? -1)+1})
        if ([404,410].includes(response.status)) return fail('missing')
        if (![200,201].includes(response.status)) throw Error()
        const result = await ask(staff ? 'staffFinish' : 'docFinish',{file,account})
        if (result.error) return fail(result.error)
        if (result.ok !== true) throw Error()
        return reply(200,{file:result.file})
      }

      const body = req.body
      if (!/^application\/json(?:;|$)/i.test(type) || !body || typeof body !== 'object' || JSON.stringify(body).length > (body.action === 'staffMark' ? 700000 : String(body.action).startsWith('staff') ? 24000 : 4096)) return fail('invalid')
      const {action,account,project,file,staff} = body
      if (String(action).startsWith('staff') && !staffHost(req.headers.host)) return reply(403,{error:'invalid'})
      const lists = {list:'docList',all:'docAll',staffMe:'staffMe',staffAll:'staffAll',team:'staffNames'}
      // team is the short list in the administrator's cabinet on the main address: names and positions only.
      if (Object.hasOwn(lists,action)) {
        const result = await ask(lists[action],action === 'staffMe' && uuid.test(staff) ? {staff} : {})
        if (result.error) return fail(result.error)
        if (result.ok !== true) throw Error()
        const {ok,...data} = result
        return reply(200,data)
      }
      if (action === 'staffChat') {
        if (!Number.isSafeInteger(body.since) || body.since < 0) return fail('invalid')
        const result = await ask(action,{since:body.since})
        if (result.error) return fail(result.error)
        if (result.ok !== true) throw Error()
        return reply(200,{messages:result.messages})
      }
      if (action === 'staffDays') {
        if (!monthly.test(body.month) || (staff !== undefined && !uuid.test(staff))) return fail('invalid')
        const result = await ask(action,{month:body.month,staff})
        if (result.error) return fail(result.error)
        if (result.ok !== true) throw Error()
        const {ok,...data} = result
        return reply(200,data)
      }
      if (typeof account !== 'string') return fail('invalid')
      if (project !== undefined && !uuid.test(project)) return fail('invalid')
      const run = async (name, data) => {
        const result = await ask(name,{account,...data})
        if (result.error) return fail(result.error)
        if (result.ok !== true) throw Error()
        return reply(200,result.project ? {project:result.project} : {})
      }
      if (action === 'addProject' || action === 'renameProject') {
        const name = label(body.name,80)
        if (!name || (action === 'renameProject') !== !!project) return fail('invalid')
        return await run(project ? 'docRenameProject' : 'docAddProject',{name,project})
      }
      if (staff !== undefined && !uuid.test(staff) && !(action === 'staffStart' && ['company','tasks'].includes(staff))) return fail('invalid')
      const answer = async (name, data) => {
        const result = await ask(name,{account,...data})
        if (result.error) return fail(result.error)
        if (result.ok !== true) throw Error()
        const {ok,...rest} = result
        return reply(200,rest)
      }
      if (action === 'staffSay') {
        const text = typeof body.text === 'string' && body.text.length <= 2000 ? body.text.trim() : ''
        if (!text || !(['all','office'].includes(body.to) || uuid.test(body.to))) return fail('invalid')
        return await answer(action,{to:body.to,text})
      }
      if (action === 'staffMark') {
        const data = changes.staffMark(body.data), id = body.id
        const photo = typeof body.photo === 'string' ? Buffer.from(body.photo,'base64') : Buffer.alloc(0)
        if (!data || !uuid.test(id) || photo.length > PHOTO || (photo.length && !types.jpg[1](photo))) return fail('invalid')
        const result = await ask(action,{account,id,data,size:photo.length})
        if (result.error) return fail(result.error)
        if (result.ok !== true) throw Error()
        let {item} = result
        if (result.upload || result.lost) {
          // The mark counts from the moment it is saved. A photo that gets lost on the way is only noted.
          const sent = !result.lost && /^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?/.test(result.upload) && await send(result.upload,{method:'PUT',redirect:'manual',signal:AbortSignal.timeout(20000),
            headers:{'Content-Range':`bytes 0-${photo.length - 1}/${photo.length}`},body:photo}).catch(() => null)
          if (!sent || ![200,201].includes(sent.status)) item = (await ask('staffPhotoLost',{account,id,month:item.day.slice(0,7)})).item || item
        }
        return reply(200,{item,noticed:result.noticed})
      }
      if (Object.hasOwn(changes,action)) {
        const {id,updated} = body, data = changes[action](body.data)
        if (!data || (id !== undefined && (!uuid.test(id) || typeof updated !== 'string'))) return fail('invalid')
        return await answer(action,{id,updated,data})
      }
      if (action === 'staffSave') {
        const card = employee(body,label)
        if (typeof card === 'string') return fail(card)
        if (staff && typeof body.updated !== 'string') return fail('invalid')
        return await answer('staffSave',{...card,staff,updated:body.updated})
      }
      if (action === 'staffPosition') {
        const position = body.position === '' ? '' : label(body.position,80)
        if (!staff || (body.position !== '' && !position) || typeof body.was !== 'string') return fail('invalid')
        return await answer(action,{staff,position,was:body.was})
      }
      if (action === 'staffApply') {
        const data = application(body.data,label)
        return typeof data === 'string' ? fail(data) : await answer(action,{data})
      }
      if (['staffApprove','staffDecline'].includes(action) && staff && typeof body.updated === 'string') return await answer(action,{staff,updated:body.updated})
      if (['staffInvite','staffDelete'].includes(action) && staff) return await answer(action,{staff})
      if (action === 'staffDrop' && uuid.test(file)) return await answer(action,{file})
      if (action === 'deleteProject' && project) return await run('docDeleteProject',{project})
      if (action === 'deleteFile' && uuid.test(file)) return await run('docDelete',{file})
      if (action === 'staffStart' ? !staff || !kinds.includes(body.kind) || !date(body.until) || (body.task !== undefined && !uuid.test(body.task)) || (staff === 'tasks') !== (body.kind === 'brief') || (staff === 'tasks' && !body.task) : action !== 'start' || !project) return fail('invalid')
      const name = label(body.name,150), size = body.size
      if (!name || !Number.isSafeInteger(size) || size < 1) return fail('invalid')
      if (!kind(name)) return fail('type')
      const result = await ask(action === 'staffStart' ? action : 'docStart',
        {account,...action === 'staffStart' ? {staff,kind:body.kind,until:body.until,task:body.task} : {project},name,size,type:kind(name)[0]})
      if (result.error) return fail(result.error)
      if (result.ok !== true || !/^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?/.test(result.upload)) throw Error()
      return reply(200,{file:result.file,chunk:CHUNK,
        ticket:seal({upload:result.upload,file:result.file,name,size,account,session,staff:action === 'staffStart',expires:Date.now()+23*3600000},key)})
    } catch {
      if (res.headersSent) return res.destroy()
      return fail('unavailable')
    }
  }
}

export default handler(workspace, process.env.SMARTCON_WORKSPACE_KEY?.trim())
