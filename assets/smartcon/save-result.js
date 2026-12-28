// The "save to a project" part of a calculator page.
import {customerData, addProject, showProject, texts} from './documents.js'
import {saveResult} from './results.js'
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const problems = {
  ...texts,
  full:t('ადგილი აღარ არის. წაშალეთ ძველი შედეგები ან პროექტები.','There is no space left. Delete old results or projects.'),
  stale:t('ფასი მოძველდა. შეცვალეთ რომელიმე მონაცემი და ფასი თავიდან დათვალეთ.','The price is out of date. Change an input and calculate the price again.')
}
export const saveHtml = `<div class="save"><h3>${t('შედეგის შენახვა','Save the result')}</h3>
  <button type="button" class="btn save-open">${t('პროექტში შენახვა','Save to a project')}</button>
  <form hidden><label class="save-choice">${t('პროექტი','Project')}<select></select></label>
  <label class="save-name">${t('ახალი პროექტის სახელი','New project name')}<input maxlength="80" autocomplete="off"></label>
  <button class="btn">${t('შენახვა','Save')}</button></form>
  <p class="save-status" role="status"></p></div>`

// make() returns {calculator, input, estimate, seal} for the result on the page at that moment.
export function bindSave(parent, make, signedOut) {
  const box = parent.querySelector('.save'), form = box.querySelector('form'), start = box.querySelector('.save-open')
  const choice = form.querySelector('select'), name = form.querySelector('input'), status = box.querySelector('.save-status')
  const failed = error => {
    if (!box.isConnected) return
    if (error.message === 'session') return signedOut()
    status.textContent = problems[error.message] || texts.unavailable
  }
  const pick = () => {
    const fresh = !choice.value
    form.querySelector('.save-name').hidden = !fresh
    name.required = fresh
  }
  const busy = async (button, work) => {
    button.disabled = true
    status.textContent = t('დაელოდეთ…','Please wait…')
    try { await work() } catch (error) { failed(error) } finally { button.disabled = false }
  }
  choice.onchange = pick
  start.onclick = () => busy(start, async () => {
    const {projects} = await customerData()
    choice.replaceChildren(...projects.slice().reverse().map(p => new Option(p.name,p.id)),new Option(t('ახალი პროექტი','New project'),''))
    form.querySelector('.save-choice').hidden = !projects.length
    pick()
    status.textContent = ''
    form.hidden = false
    start.hidden = true
    ;(projects.length ? choice : name).focus()
  })
  form.onsubmit = event => {
    event.preventDefault()
    const entry = make()
    if (entry) busy(form.querySelector('.btn'), async () => {
      const {account} = await customerData()
      let project = choice.value
      if (!project) {
        const added = await addProject(name.value)
        // Keep the new project chosen, so a retry does not add it again.
        choice.prepend(new Option(added.name,added.id))
        choice.value = project = added.id
        form.querySelector('.save-choice').hidden = false
        name.value = ''
        pick()
      }
      await saveResult({account,project,...entry})
      showProject(project)
      form.hidden = true
      status.innerHTML = `✓ ${t('შედეგი შენახულია.','The result is saved.')} <a href="#documents">${t('პროექტის ნახვა','See the project')} →</a>`
    })
  }
  // Called whenever the result changes.
  return {show(visible) {
    box.hidden = !visible
    if (form.hidden) {
      start.hidden = false
      status.textContent = ''
    }
  }}
}
