// Checks what the employee pages send. The Workspace script checks the roles.
import { mobile } from '../api/account.mjs'

export const kinds = ['contract','annex','order','identity','certificate','safety','other']
export const address = text => {
  const email = typeof text === 'string' ? text.trim().toLowerCase() : ''
  return email.length <= 254 && /^[a-z0-9_][a-z0-9._%+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) && !email.includes('..') ? email : ''
}
// An empty date is allowed. Anything else has to exist in the calendar.
export const date = text => text === '' || (typeof text === 'string' && /^(19|20)\d\d-\d\d-\d\d$/.test(text) &&
  !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().slice(0,10) === text)

// The cleaned card, or the name of the problem.
export function employee(form, label) {
  const email = address(form.email), name = label(form.name,80)
  const phone = form.phone === '' ? '' : mobile(form.phone)
  const position = form.position === '' ? '' : label(form.position,80)
  if (form.phone !== '' && !phone) return 'phone'
  if (!email || !name || (form.position !== '' && !position) || !date(form.started) || !['active','ended'].includes(form.status)) return 'invalid'
  return {address:email,name,phone,position,started:form.started,status:form.status}
}
