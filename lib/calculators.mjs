import { createHmac, timingSafeEqual } from 'node:crypto'
import coldroom from '../assets/smartcon/coldroom.js'
import solar from '../assets/smartcon/solar.js'

// Calculators whose results can be saved. clean() returns only the known inputs, in a fixed order, or null.
// load() repeats the calculation here, so the saved figures never come from the page.
export const calculators = {
  coldroom:{
    clean(x) {
      if (!coldroom.valid(x) || typeof x.prod !== 'string') return null
      const room = Object.fromEntries(['prod',...Object.keys(coldroom.limits),'to','sun','door','mm','floor'].map(id => [id,x[id]]))
      // Pages opened before the grade could be chosen do not send it.
      return {...room,grade:x.grade ?? 'standard'}
    },
    load:coldroom.load
  },
  solar:{
    clean:x => solar.valid(x) ? Object.fromEntries([...Object.keys(solar.choices),...Object.keys(solar.limits)].map(id => [id,x[id]])) : null,
    load:solar.load
  }
}

// The page sends a price back when a result is saved. The seal proves that this server gave that price
// to this account for these inputs, today or yesterday.
const day = time => new Date(time).toISOString().slice(0,10)
export function seal({calculator, input, estimate, account}, key, date = day(Date.now())) {
  return createHmac('sha256',key).update('estimate:'+JSON.stringify([calculator,calculators[calculator].clean(input),estimate,account,date])).digest('hex')
}
export function sealed(offer, value, key) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) && [0,86400000].some(age =>
    timingSafeEqual(Buffer.from(value),Buffer.from(seal(offer,key,day(Date.now()-age)))))
}
