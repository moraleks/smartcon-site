import { createHmac, randomBytes, randomInt, pbkdf2, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(pbkdf2)
const verifierPattern = /^pbkdf2-sha256:600000:([a-f0-9]{32}):([a-f0-9]{64})$/
async function verifier(password, salt = randomBytes(16).toString('hex')) {
  const hash = await derive(password.normalize('NFC'), Buffer.from(salt,'hex'), 600000, 32, 'sha256')
  return 'pbkdf2-sha256:600000:'+salt+':'+hash.toString('hex')
}
import { consult, prompt } from '../lib/consultant.mjs'
import { note } from '../lib/knowledge.mjs'
import { topic, main } from '../lib/topics.mjs'
import { estimate, clean, defaults } from '../lib/estimate.mjs'
import { solarEstimate, solarDefaults, businessTariff } from '../lib/solar-price.mjs'
import { calculators, seal } from '../lib/calculators.mjs'

const services = new Set(['kondicireba','ventilacia','samacivro','eleqtroba','saxandzro-qselebi','videokamerebi','mzis-sadgurebi','chkviani-shenobebi'])
// Fire alarms and networks were separate services. Older profiles and open pages still hold their IDs.
const merged = {saxandzro:'saxandzro-qselebi', qselebi:'saxandzro-qselebi'}
const current = ids => [...new Set(ids.map(id => Object.hasOwn(merged,id) ? merged[id] : id))]
// Georgian mobiles may omit the country code; other countries need it.
export function mobile(text) {
  if (typeof text !== 'string' || text.length > 24) return ''
  const number = text.trim().replace(/[\s().-]/g,'').replace(/^00/,'+').replace(/^5(?=\d{8}$)/,'+9955').replace(/^995(?=5\d{8}$)/,'+995')
  return /^\+(?:9955\d{8}|(?!995)[1-9]\d{7,14})$/.test(number) ? number : ''
}
// Names the company reads in the email and the Requests tab, whatever language the visitor used.
const requestServices = {
  kondicireba:'გათბობა და კონდიცირება', ventilacia:'ვენტილაცია', samacivro:'სამაცივრე სისტემები', eleqtroba:'ელექტროობა',
  'saxandzro-qselebi':'სახანძრო სიგნალიზაცია და ქსელები', videokamerebi:'ვიდეომეთვალყურეობა და უსაფრთხოება',
  'mzis-sadgurebi':'მზის ელექტროსადგურები', 'chkviani-shenobebi':'ჭკვიანი შენობები',
  several:'რამდენიმე სისტემა', advice:'კონსულტაცია'
}
// Returns the cleaned text of a public form, or null when something is missing or too long.
export function request(form) {
  const line = (value, max) => typeof value === 'string' && value.length <= max ? value.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g,' ').trim() : null
  const block = (value, max) => typeof value === 'string' && value.length <= max
    ? value.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,' ').trim() : null
  // People leave the hidden "website" field empty. Programs that fill every field do not.
  if (form.website !== '' || !['quote','call'].includes(form.kind) || !Object.hasOwn(requestServices,form.service)) return null
  const phone = line(form.phone,24)?.replace(/[\s().-]/g,'')
  const data = {
    kind:(form.kind === 'call' ? 'ზარის მოთხოვნა' : 'ფასის მოთხოვნა') + (form.lang === 'en' ? ' (ინგლისური გვერდი)' : ''),
    service:requestServices[form.service], city:line(form.city,80), phone,
    building:line(form.building,60), estimate:block(form.estimate,1500), notes:block(form.notes,3000)
  }
  return data.city && /^\+?\d{9,15}$/.test(phone) && Object.values(data).every(v => v !== null) ? data : null
}
export const cookie = '__Host-smartcon'
const guestAnswers = 5 // answers before a visitor has to register
const sessionAge = 400*86400 // the longest browsers allow; renewed on each authenticated request
export const errors = { invalid:400, code:400, phone:400, credentials:401, reverify:403, session:401, limit:429, budget:429, quota:403, admin:403, confirm:403, stale:409, missing:404, exists:409, size:413, type:415, full:409, busy:409, unavailable:503 }
export const origins = ['https://smartcon.ge', 'https://www.smartcon.ge', 'https://staff.smartcon.ge']
// Employees have their own address. Its sessions are separate, because the cookies belong to one host.
export const staffHost = host => host === 'staff.smartcon.ge' || (!!process.env.VERCEL_URL && host === process.env.VERCEL_URL)
// Let a protected, staged production build test its own same-origin requests.
if (process.env.VERCEL_URL && process.env.VERCEL_ENV === 'production') {
  origins.push('https://' + process.env.VERCEL_URL)
}

export async function workspace(body) {
  const url = process.env.SMARTCON_WORKSPACE_URL?.trim()
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) throw Error('Missing endpoint')
  const response = await fetch(url, {
    method:'POST', body:JSON.stringify(body), headers:{'Content-Type':'application/json'},
    signal:AbortSignal.timeout(22000)
  })
  if (!response.ok) throw Error('Workspace unavailable')
  return response.json()
}

export function handler(call, key, model = consult) {
  return async (req, res) => {
    res.setHeader('Cache-Control','private, no-store')
    const reply = (status, data) => res.status(status).json(data)
    const invalid = () => reply(400, {error:'invalid'})
    const guest = req.headers.cookie?.match(/(?:^|;\s*)__Host-smartcon-guest=([0-9a-f]{64})(?:;|$)/)?.[1]
    const guestCookie = value => `${cookie}-guest=${value}; Max-Age=${value ? 86400 : 0}; Path=/; HttpOnly; Secure; SameSite=Lax`
    const sessionCookie = token => `${cookie}=${token}; Max-Age=${token ? sessionAge : 0}; Path=/; HttpOnly; Secure; SameSite=Lax`
    const setSession = token => {
      const value = sessionCookie(token)
      res.setHeader('Set-Cookie', guest ? [value,guestCookie('')] : value)
    }
    const origin = req.headers.origin
    if (req.method !== 'POST' || !origins.includes(origin) || origin !== 'https://'+req.headers.host ||
        !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return reply(403, {error:'invalid'})

    try {
      const payload = req.body
      if (!payload || typeof payload !== 'object' || JSON.stringify(payload).length > (payload.action === 'savePrices' ? 24000 : 8192)) return invalid()
      const {action, name, services:choices, account} = payload
      const token = req.headers.cookie?.match(/(?:^|;\s*)__Host-smartcon=([0-9a-f]{64})(?:;|$)/)?.[1]
      if (!token && action === 'current') return reply(200, {})
      if (!key || key.length < 64) throw Error('Missing key')
      const digest = text => createHmac('sha256', key).update(text).digest('hex')
      const data = {action, key}
      if (action === 'chat' || action === 'ask') {
        const {thread = '', question} = payload
        if (typeof thread !== 'string' || (thread && !/^[a-f0-9-]{36}$/.test(thread))) return invalid()
        if (action === 'ask' && (typeof question !== 'string' || !question.trim() || question.length > 1200)) return invalid()
        // A signed count of answers this browser has had. The per-address daily limit in Code.gs covers cleared cookies.
        const seen = req.headers.cookie?.match(/(?:^|;\s*)__Host-smartcon-asked=(\d)\.([0-9a-f]{64})(?:;|$)/)
        const asked = seen && seen[2] === digest('asked:'+seen[1]) ? Number(seen[1]) : 0
        const left = token ? undefined : Math.max(0,guestAnswers - asked)
        if (!token && action === 'ask' && !left) return reply(403,{error:'register'})
        if (!token && action === 'chat' && !guest) return thread ? reply(404,{error:'missing'}) : reply(200,{threads:[],turns:[],thread:'',account:'',left})
        let newGuest = ''
        data.thread = thread
        if (token) data.session = digest('session:'+token)
        else {
          const id = guest || randomBytes(32).toString('hex')
          data.guest = digest('guest:'+id)
          if (!guest) res.setHeader('Set-Cookie', newGuest = guestCookie(id))
        }
        if (action === 'ask') {
          if (model === consult && !process.env.OPENAI_API_KEY?.trim()) throw Error('Missing configuration')
          data.account = account
          data.source = digest('chat-ip:'+(req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress))
        }
        let result = await call(data)
        if (action === 'ask' && result.ok === true && result.ticket) {
          const {answer,cost} = await model(prompt(question.trim(),result.turns,payload.lang,result.notes))
          result = await call({...data,action:'finish',ticket:result.ticket,thread:result.thread,
            question:question.trim(),answer,cost,topic:topic(question)})
        }
        if (result.error === 'limit' && !token && action === 'ask') return reply(403,{error:'register'})
        if (result.error === 'session' && action === 'chat') setSession('')
        if (result.error) return reply(errors[result.error] || 503,{error:result.error})
        if (!result.ok || !Array.isArray(result.threads) || !Array.isArray(result.turns)) throw Error()
        if (token) res.setHeader('Set-Cookie', sessionCookie(token))
        else if (action === 'ask') {
          const value = `${cookie}-asked=${asked + 1}.${digest('asked:'+(asked + 1))}; Max-Age=${sessionAge}; Path=/; HttpOnly; Secure; SameSite=Lax`
          res.setHeader('Set-Cookie', newGuest ? [newGuest,value] : value)
        }
        return reply(200,{threads:result.threads,turns:result.turns,thread:result.thread,account:result.account,quota:result.quota,
          left:left === undefined || action === 'chat' ? left : left - 1})
      }
      if (action === 'request') {
        const form = request(payload)
        if (!form) return invalid()
        const result = await call({...data,...form,id:digest('request:'+JSON.stringify(form)),
          source:digest('request-ip:'+(req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress))})
        if (result.error) return reply(errors[result.error] || 503,{error:result.error})
        if (result.ok !== true) throw Error()
        return reply(200,{})
      }
      if (['estimate','tariff','prices','savePrices'].includes(action)) {
        if (!token) return reply(401,{error:'session'})
        const items = action === 'savePrices' ? clean(payload.items) : undefined
        const calculator = payload.calculator === 'solar' ? 'solar' : 'coldroom'
        if (action === 'estimate' && (!calculators[calculator].clean(payload.room) || typeof account !== 'string')) return invalid()
        if (action === 'tariff' && typeof account !== 'string') return invalid()
        if (action === 'savePrices' && (!items || !Number.isSafeInteger(payload.version))) return invalid()
        // The Workspace script checks the administrator role stored with the account.
        // For the script reading the tariff is an estimate: any customer may ask, and it counts towards the daily limit.
        const result = await call({...data,action:action === 'tariff' ? 'estimate' : action,session:digest('session:'+token),account,items,version:payload.version})
        if (result.error) return reply(errors[result.error] || 503,{error:result.error})
        if (result.ok !== true || !Number.isSafeInteger(result.version)) throw Error()
        res.setHeader('Set-Cookie', sessionCookie(token))
        if (action === 'savePrices') return reply(200,{version:result.version})
        const list = result.items ? clean(result.items) : defaults
        if (!list) throw Error()
        if (action === 'prices') return reply(200,{items:list,version:result.version,solar:solarDefaults})
        // Tetri per kWh. It is a public tariff, unlike the other prices.
        if (action === 'tariff') return reply(200,{tariff:businessTariff(list)})
        // The price list stays here. The visitor gets item names, quantities and the total.
        const offer = (calculator === 'solar' ? solarEstimate : estimate)(payload.room,list)
        return reply(200,{estimate:offer,seal:seal({calculator,input:payload.room,estimate:offer,account},key)})
      }
      if (['talks','talkLimit','talkMore','talkAsk'].includes(action)) {
        if (!token) return reply(401,{error:'session'})
        const {person = '', limit, amount} = payload
        if (typeof person !== 'string' || (person && !/^(u:[a-f0-9-]{36}|g:[a-f0-9]{64})$/.test(person)) ||
            typeof (payload.thread ?? '') !== 'string' || (action === 'talkAsk' && typeof account !== 'string')) return invalid()
        // The Workspace script checks the administrator role stored with the account.
        const result = await call({...data,person,thread:payload.thread,limit,amount,account,session:digest('session:'+token)})
        if (result.error) return reply(errors[result.error] || 503,{error:result.error})
        if (result.ok !== true) throw Error()
        res.setHeader('Set-Cookie', sessionCookie(token))
        const threads = result.threads?.map(({topics,...thread}) => ({...thread,topic:main(topics,thread.title)}))
        return reply(200,{quota:result.quota,people:result.people,limit:result.limit,spent:result.spent,budget:result.budget,threads,turns:result.turns})
      }
      if (['knowledge','knowledgeSave','knowledgeDelete'].includes(action)) {
        if (!token) return reply(401,{error:'session'})
        const item = action === 'knowledgeSave' ? note(payload) : {id:payload.id,updated:payload.updated}
        if (!item || (action === 'knowledgeDelete' && (typeof item.id !== 'string' || typeof item.updated !== 'string'))) return invalid()
        // The Workspace script checks the administrator role stored with the account.
        const result = await call({...data,...item,session:digest('session:'+token)})
        if (result.error) return reply(errors[result.error] || 503,{error:result.error})
        if (result.ok !== true) throw Error()
        res.setHeader('Set-Cookie', sessionCookie(token))
        return reply(200,{items:result.items,item:result.item})
      }
      let next
      const passwordAction = ['passwordLogin','register','createPassword','resetPassword'].includes(action)
      if (passwordAction) {
        if (typeof payload.password !== 'string' || !payload.password.trim() || payload.password.length > 256) return invalid()
        if (action !== 'passwordLogin' && [...payload.password.normalize('NFC')].length < 6) return invalid()
      }
      if (['send','verify','sendRegister','register','sendReset','resetPassword','passwordLogin','staffCode','staffVerify'].includes(action)) {
        if (typeof payload.email !== 'string') return invalid()
        const email = payload.email.trim().toLowerCase()
        if (email.length > 254 || !/^[a-z0-9_][a-z0-9._%+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) || email.includes('..')) return invalid()
        data.email = email
        if (action.startsWith('staff')) {
          if (!staffHost(req.headers.host)) return reply(403,{error:'invalid'})
          if (!token) return reply(401,{error:'session'})
          data.session = digest('session:'+token)
        }
        const source = digest('ip:'+(req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress))
        if (action === 'passwordLogin') {
          const lookup = await call({action:'passwordLookup',email,key,source})
          if (lookup.error === 'limit') return reply(429,{error:'limit'})
          if (lookup.ok !== true) throw Error()
          const stored = verifierPattern.exec(lookup.verifier || '')
          // Run the same slow check for missing accounts and accounts with no password.
          const candidate = await verifier(payload.password,stored?.[1])
          if (!stored || !timingSafeEqual(Buffer.from(candidate),Buffer.from(stored[0]))) return reply(401,{error:'credentials'})
          data.verifier = candidate
        } else {
          const sending = ['send','sendRegister','sendReset','staffCode'].includes(action)
          const purpose = /register$/i.test(action) ? 'register:' : /^(sendReset|resetPassword)$/.test(action) ? 'reset:' : action.startsWith('staff') ? 'staff:' : 'code:'
          const code = sending ? String(randomInt(1000000)).padStart(6,'0') : payload.code
          if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return invalid()
          data.proof = digest(purpose+email+':'+code)
          if (sending) Object.assign(data,{code,lang:payload.lang === 'en' ? 'en' : 'ka',source})
          if (action === 'register' || action === 'resetPassword') data.verifier = await verifier(payload.password)
        }
        if (['verify','register','passwordLogin'].includes(action)) {
          next = randomBytes(32).toString('hex')
          data.session = digest('session:'+next)
          if (guest) data.guest = digest('guest:'+guest)
        }
      } else if (['current','save','phone','logout','createPassword'].includes(action)) {
        if (!token) return reply(401,{error:'session'})
        data.session = digest('session:'+token)
        if (action === 'createPassword') data.verifier = await verifier(payload.password)
        if (action === 'phone') {
          data.phone = mobile(payload.phone)
          data.account = account
          if (!data.phone) return reply(400,{error:'phone'})
          if (typeof account !== 'string') return invalid()
        }
        if (action === 'save') {
          if (typeof name !== 'string' || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name) ||
              !Array.isArray(choices) || choices.length > services.size + 1 || !current(choices).every(id => services.has(id)) ||
              typeof account !== 'string') return invalid()
          Object.assign(data, {name:name.trim(), services:current(choices), account})
        }
      } else return invalid()

      const result = await call(data)
      if (result.error) {
        if (result.error === 'session' && !['save','phone'].includes(action)) setSession('')
        if (result.error === 'session' && action === 'current') return reply(200,{})
        return reply(errors[result.error] || 503, {error:result.error})
      }
      if (result.ok !== true) throw Error('Unexpected response')
      if (action === 'logout') setSession('')
      if (action === 'resetPassword') res.setHeader('Set-Cookie',cookie+'=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax')
      if (['logout','send','sendRegister','sendReset','resetPassword','staffCode','staffVerify'].includes(action)) return reply(200,{})
      const {email, id, services:saved, name:display} = result
      if (!id || !email || !Array.isArray(saved) || (next && data.email !== email)) throw Error('Invalid profile')
      if (next) setSession(next)
      else res.setHeader('Set-Cookie', sessionCookie(token))
      return reply(200,{id, email, name:display, services:current(saved),
        phone:result.phone,phoneVerified:!!result.phoneVerified,
        admin:result.admin === true,staff:result.staff === true,application:result.application || '',role:result.role || '',hasPassword:!!result.hasPassword,canCreatePassword:!!result.canCreatePassword})
    } catch {
      return reply(503,{error:'unavailable'})
    }
  }
}

export default handler(workspace, process.env.SMARTCON_WORKSPACE_KEY?.trim())
