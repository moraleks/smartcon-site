// The list of employees in the administrator's own cabinet: names and positions only.
// Everything else about them stays on staff.smartcon.ge.
import {api} from './documents.js'
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const roles = {accountant:t('ბუღალტერი','Accountant'),supplier:t('მომმარაგებელი','Supplier')}
const states = {active:t('მუშაობს','Employed'),pending:t('ელოდება დადასტურებას','Waiting for approval'),ended:t('აღარ მუშაობს','No longer employed')}
const site = `https://staff.smartcon.ge${en ? '/en' : ''}/work#work-people`

export function teamPage(render, message, signedOut) {
  render(`<h2>${t('თანამშრომლები','Employees')}</h2><div id="team"></div>`)
  const root = document.getElementById('team')
  message(t('დაელოდეთ…','Please wait…'))
  api({action:'team'}).then(({people}) => {
    if (!root.isConnected) return
    message()
    root.innerHTML = `${people.length ? `<div class="ready"><table><thead><tr><th>${t('სახელი და გვარი','Full name')}</th>
      <th>${t('თანამდებობა','Position')}</th><th>${t('სტატუსი','Status')}</th></tr></thead><tbody></tbody></table></div>`
      : `<p>${t('თანამშრომლები ჯერ არ არიან.','There are no employees yet.')}</p>`}
      <a class="btn" href="${site}">${t('ბარათები და დადასტურება','Cards and approvals')} →</a>`
    for (const person of people) {
      const row = document.createElement('tr')
      for (const text of [person.name,person.position || roles[person.role] || '–',states[person.status]]) row.insertCell().textContent = text
      row.lastChild.className = person.status
      root.querySelector('tbody').append(row)
    }
  }).catch(error => {
    if (error.message === 'session') return signedOut()
    if (root.isConnected) message(t('სერვისი დროებით მიუწვდომელია. სცადეთ მოგვიანებით.','Service temporarily unavailable. Try again later.'),true)
  })
}
