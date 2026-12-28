import { createHmac } from 'node:crypto'
import { workspace, errors, origins, cookie } from './account.mjs'
import { calculators, sealed } from '../lib/calculators.mjs'

const uuid = /^[a-f0-9-]{36}$/

// Saved calculator results. The rules for storage and ownership are in workspace/Results.gs.
export function handler(call, key) {
  return async (req, res) => {
    res.setHeader('Cache-Control','private, no-store')
    const reply = (status, data) => res.status(status).json(data)
    const fail = error => reply(errors[error] || 503,{error})
    const origin = req.headers.origin
    if (req.method !== 'POST' || !origins.includes(origin) || origin !== 'https://'+req.headers.host ||
        !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return reply(403,{error:'invalid'})
    try {
      const token = req.headers.cookie?.match(new RegExp(`(?:^|;\\s*)${cookie}=([0-9a-f]{64})(?:;|$)`))?.[1]
      if (!token) return fail('session')
      if (!key || key.length < 64) throw Error('Missing key')
      const body = req.body
      if (!body || typeof body !== 'object' || JSON.stringify(body).length > 16384) return fail('invalid')
      const {action,account,project,result,calculator} = body
      const names = {list:'calcList',all:'calcAll',save:'calcSave',delete:'calcDelete'}
      if (!Object.hasOwn(names,action)) return fail('invalid')
      const data = {action:names[action],key,session:createHmac('sha256',key).update('session:'+token).digest('hex')}
      if (action === 'save' || action === 'delete') {
        if (typeof account !== 'string') return fail('invalid')
        data.account = account
      }
      if (action === 'delete') {
        if (!uuid.test(result)) return fail('invalid')
        data.result = result
      }
      if (action === 'save') {
        if (!uuid.test(project) || typeof calculator !== 'string' || !Object.hasOwn(calculators,calculator)) return fail('invalid')
        const input = calculators[calculator].clean(body.input)
        if (!input) return fail('invalid')
        // Without an estimate the customer has not asked for a price. null means that an engineer has to price it.
        const {estimate} = body
        if (estimate !== undefined && !sealed({calculator,input,estimate,account},body.seal,key)) return fail('stale')
        Object.assign(data,{project,calculator,data:{input,result:calculators[calculator].load(input),estimate}})
      }
      const answer = await call(data)
      if (answer.error) return fail(answer.error)
      if (answer.ok !== true) throw Error()
      const {ok,...rest} = answer
      return reply(200,rest)
    } catch {
      return fail('unavailable')
    }
  }
}

export default handler(workspace, process.env.SMARTCON_WORKSPACE_KEY?.trim())
