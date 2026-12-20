import { createHmac, randomBytes, randomInt } from 'node:crypto'

const services = new Set(['kondicireba','ventilacia','samacivro','eleqtroba','saxandzro','qselebi','videokamerebi','mzis-sadgurebi'])
const cookie = '__Host-smartcon'
const errors = { invalid:400, code:400, session:401, limit:429, unavailable:503 }
const origins = ['https://smartcon.ge', 'https://www.smartcon.ge']
// Let a protected, staged production build test its own same-origin requests.
if (process.env.VERCEL_URL && process.env.VERCEL_ENV === 'production') {
  origins.push('https://' + process.env.VERCEL_URL)
}

async function workspace(body) {
  const url = process.env.SMARTCON_WORKSPACE_URL?.trim()
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) throw Error('Missing endpoint')
  const response = await fetch(url, {
    method:'POST', body:JSON.stringify(body), headers:{'Content-Type':'application/json'},
    signal:AbortSignal.timeout(22000)
  })
  if (!response.ok) throw Error('Workspace unavailable')
  return response.json()
}

export function handler(call, key) {
  return async (req, res) => {
    res.setHeader('Cache-Control','private, no-store')
    const reply = (status, data) => res.status(status).json(data)
    const invalid = () => reply(400, {error:'invalid'})
    const setSession = token => res.setHeader('Set-Cookie',
      `${cookie}=${token}; Max-Age=${token ? 604800 : 0}; Path=/; HttpOnly; Secure; SameSite=Lax`)
    const origin = req.headers.origin
    if (req.method !== 'POST' || !origins.includes(origin) || origin !== 'https://'+req.headers.host ||
        !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return reply(403, {error:'invalid'})

    try {
      const payload = req.body
      if (!payload || typeof payload !== 'object' || JSON.stringify(payload).length > 2048) return invalid()
      const {action, name, services:choices, account} = payload
      const token = req.headers.cookie?.match(/(?:^|;\s*)__Host-smartcon=([0-9a-f]{64})(?:;|$)/)?.[1]
      if (!token && action === 'current') return reply(200, {})
      if (!key || key.length < 64) throw Error('Missing key')
      const digest = text => createHmac('sha256', key).update(text).digest('hex')
      const data = {action, key}
      let next
      if (action === 'send' || action === 'verify') {
        if (typeof payload.email !== 'string') return invalid()
        const email = payload.email.trim().toLowerCase()
        if (email.length > 254 || !/^[a-z0-9_][a-z0-9._%+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) || email.includes('..')) return invalid()
        data.email = email
        const code = action === 'send' ? String(randomInt(1000000)).padStart(6,'0') : payload.code
        if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return invalid()
        data.proof = digest('code:'+email+':'+code)
        if (action === 'send') {
          data.code = code
          data.lang = payload.lang === 'en' ? 'en' : 'ka'
          data.source = digest('ip:'+(req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress))
        } else {
          next = randomBytes(32).toString('hex')
          data.session = digest('session:'+next)
        }
      } else if (['current','save','logout'].includes(action)) {
        if (!token) return reply(401,{error:'session'})
        data.session = digest('session:'+token)
        if (action === 'save') {
          if (typeof name !== 'string' || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name) ||
              !Array.isArray(choices) || choices.length > services.size || !choices.every(id => services.has(id)) ||
              typeof account !== 'string') return invalid()
          Object.assign(data, {name:name.trim(), services:[...new Set(choices)], account})
        }
      } else return invalid()

      const result = await call(data)
      if (result.error) {
        if (result.error === 'session' && action !== 'save') setSession('')
        if (result.error === 'session' && action === 'current') return reply(200,{})
        return reply(errors[result.error] || 503, {error:result.error})
      }
      if (result.ok !== true) throw Error('Unexpected response')
      if (action === 'logout') setSession('')
      if (action === 'logout' || action === 'send') return reply(200,{})
      const {email, id, services:saved, name:display} = result
      if (!id || !email || !Array.isArray(saved) || (next && data.email !== email)) throw Error('Invalid profile')
      if (next) setSession(next)
      return reply(200,{id, email, name:display, services:saved})
    } catch {
      return reply(503,{error:'unavailable'})
    }
  }
}

export default handler(workspace, process.env.SMARTCON_WORKSPACE_KEY?.trim())
