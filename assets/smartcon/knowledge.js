// Knowledge base editor for the administrator. The server checks the role on every request.
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
// Unsaved edits survive moving between cabinet sections.
let items = null
const changed = () => items?.some(item => item.draft)
export const forgetKnowledge = () => { items = null }
addEventListener('beforeunload', event => { if (changed()) event.preventDefault() })

export function knowledgePage(render, request, message) {
  render(`<h2>${t('ცოდნის ბაზა','Knowledge base')}</h2><div id="knowledge"></div>`)
  if (changed()) show()
  else request('knowledge', {}, data => { items = data.items; show() })

  function show() {
    const root = document.getElementById('knowledge')
    if (!root) return
    root.innerHTML = `<p>${t('ჩაწერეთ, რა უნდა იცოდეს SmartAI-მ კომპანიის შესახებ. ერთ ჩანაწერში ერთი თემა ან ერთი ხშირი კითხვა და პასუხი ჩაწერეთ.','Write what SmartAI should know about the company. Keep one topic, or one common question and its answer, in each entry.')}</p>
      <p class="caution">${t('ამ ტექსტს SmartAI მომხმარებლებს უზიარებს, ამიტომ შიდა ინფორმაცია აქ ნუ ჩაწერთ.','SmartAI shares this text with visitors, so leave out internal information.')}</p>
      <button type="button" class="btn" id="note-add">+ ${t('ახალი ჩანაწერი','New entry')}</button><div id="notes"></div>`
    const list = document.getElementById('notes')
    const empty = document.createElement('p')
    empty.textContent = t('ჩანაწერები ჯერ არ არის.','There are no entries yet.')
    list.append(empty)
    const count = () => { empty.hidden = items.length > 0 }
    items.forEach(item => list.append(card(item)))
    count()
    document.getElementById('note-add').onclick = () => {
      const item = {id:'',title:'',text:'',updated:'',draft:{title:'',text:''}}
      items.unshift(item)
      const row = card(item)
      list.prepend(row)
      count()
      row.querySelector('input').focus()
    }

    function card(item) {
      const row = document.createElement('details')
      row.className = 'note'
      row.open = !!item.draft
      row.innerHTML = `<summary><span></span></summary><form novalidate>
        <label>${t('თემა ან კითხვა','Topic or question')}<input name="title" maxlength="120" autocomplete="off"></label>
        <label>${t('ტექსტი','Text')}<textarea name="text" rows="7" maxlength="2000"></textarea></label>
        <div class="note-actions"><button class="btn">${t('შენახვა','Save')}</button>
        <button type="button" class="text-button remove">${t('წაშლა','Delete')}</button></div></form>`
      const title = row.querySelector('input'), text = row.querySelector('textarea'), remove = row.querySelector('.remove')
      const name = () => { row.querySelector('summary span').textContent = (item.draft || item).title.trim() || t('ახალი ჩანაწერი','New entry') }
      title.value = (item.draft || item).title
      text.value = (item.draft || item).text
      name()
      row.oninput = event => {
        event.target.removeAttribute('aria-invalid')
        item.draft = {title:title.value,text:text.value}
        name()
      }
      const drop = () => {
        items.splice(items.indexOf(item),1)
        row.remove()
        count()
      }
      row.querySelector('form').onsubmit = event => {
        event.preventDefault()
        const wrong = [title,text].filter(field => !field.value.trim())
        wrong.forEach(field => field.setAttribute('aria-invalid','true'))
        if (wrong.length) {
          wrong[0].focus()
          return message(t('შეავსეთ თემა და ტექსტი.','Fill in the topic and the text.'),true)
        }
        const sent = {title:title.value,text:text.value}
        request('knowledgeSave', {id:item.id,updated:item.updated,...sent}, saved => {
          Object.assign(item,saved.item)
          // Keep anything typed while the entry was being saved.
          if (title.value === sent.title && text.value === sent.text) {
            delete item.draft
            row.open = false
          }
          name()
          message(t('ჩანაწერი შენახულია. SmartAI მას უკვე იყენებს.','Entry saved. SmartAI uses it from now on.'))
        })
      }
      // The first press asks, the second one deletes.
      remove.onclick = () => {
        if (!item.id && !title.value.trim() && !text.value.trim()) return drop()
        if (!remove.dataset.sure) {
          remove.dataset.sure = '1'
          remove.textContent = t('ნამდვილად წაიშალოს?','Delete for good?')
          setTimeout(() => { delete remove.dataset.sure; remove.textContent = t('წაშლა','Delete') },4000)
          return
        }
        if (!item.id) return drop()
        request('knowledgeDelete', {id:item.id,updated:item.updated}, () => {
          drop()
          message(t('ჩანაწერი წაიშალა.','Entry deleted.'))
        })
      }
      return row
    }
  }
}
