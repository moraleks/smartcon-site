export function showChat({data, render, t, en, panel, request, display}) {
  const {account, threads = [], thread = '', turns = []} = data
  const suggestions = [
    t('როგორ შევარჩიო კონდიციონერი?','How do I choose an AC unit?'),
    t('როგორი ვენტილაცია სჭირდება ოფისს?','What ventilation does my office need?'),
    t('რა სიმძლავრის მზის სადგური მჭირდება?','How large a solar system do I need?')
  ]
  render(`<div class="history">
      <a class="chat-back" href="${account ? '#profile' : '#signin'}">← ${account ? t('ჩემი პროფილი','My profile') : t('შესვლა და შენახვა','Sign in to save')}</a>
      <button class="btn" id="new-chat">＋ ${t('ახალი ჩატი','New chat')}</button>
      <details open><summary>${t('ჩემი საუბრები','My conversations')} (${threads.length})</summary>
      <div id="chats"></div></details>
    </div>
    <div class="conversation">
      <div class="chat-heading"><div class="ai-badge">AI</div>
        <div><h2>${t('Smartcon-ის კონსულტანტი','Smartcon consultant')}</h2>
        <p>${account ? t('საუბრები ინახება თქვენს კაბინეტში','Chats saved to your account') :
          t('სტუმარი · შესვლისას ბოლო 24 საათის მიმოწერა შეინახება','Guest · Sign in to save the last 24 hours of chat')}</p></div>
      </div>
      <div id="transcript" role="log" aria-label="${t('მიმოწერა','Conversation')}"></div>
      <form id="composer">
        <textarea required maxlength="1200" rows="2" id="question" aria-label="${t('თქვენი კითხვა','Your question')}" placeholder="${t('დაწერეთ კითხვა…','Ask a question…')}"></textarea>
        <button class="btn" aria-label="${t('გაგზავნა','Send')}"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7"/></svg></button>
      </form>
      <p class="chat-note">${t('OpenAI იღებს კითხვასა და ამ საუბრის ბოლო შეტყობინებებს. ნუ დაწერთ პირად მონაცემებს. ტექნიკური გადაწყვეტილება გადაამოწმეთ ინჟინერთან.', 'OpenAI receives your question and recent messages in this chat. Avoid personal data. Confirm technical decisions with an engineer.')}</p>
    </div>`)
  document.querySelector('main').classList.add('consulting')
  const get = id => document.getElementById(id)
  const log = get('transcript')
  const input = get('question')
  const button = (parent, title, onClick) => {
    const item = document.createElement('button')
    item.textContent = title
    item.onclick = onClick
    parent.append(item)
    return item
  }
  panel.querySelector('details').open = !matchMedia('(max-width:800px)').matches
  get('new-chat').onclick = () => {
    display({...data, thread:'',turns:[]})
    get('question').focus()
  }
  for (const item of threads) {
    const link = button(get('chats'), item.title, () => request('chat',{thread:item.id},display))
    if (item.id === thread) link.setAttribute('aria-current','true')
    const date = document.createElement('small')
    date.textContent = new Date(item.time).toLocaleDateString(en?'en-GB':'ka-GE')
    link.append(date)
  }
  function bubble(text, user) {
    const block = document.createElement('div')
    block.className = user ? 'question' : 'answer'
    const label = document.createElement('strong')
    label.textContent = user ? t('თქვენ','You') : 'Smartcon AI'
    block.append(label,text)
    log.append(block)
  }
  if (!turns.length) {
    const welcome = document.createElement('div')
    welcome.className = 'welcome'
    welcome.innerHTML = `<h3>${t('რით დაგეხმაროთ?','How can I help?')}</h3><p>${t('მომწერეთ, რა სივრცისთვის არჩევთ სისტემას და რა გჭირდებათ.', 'Tell me about your space and what you need.')}</p>`
    for (const text of suggestions) button(welcome,text,() => {
      input.value = text
      input.focus()
    })
    log.append(welcome)
  }
  for (const turn of turns) {
    bubble(turn.question,true)
    bubble(turn.answer,false)
  }
  if (turns.length) log.scrollTop = log.lastElementChild.offsetTop - 8
  const form = get('composer')
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !matchMedia('(pointer:coarse)').matches) {
      e.preventDefault()
      form.requestSubmit()
    }
  }
  form.onsubmit = async e => {
    e.preventDefault()
    const question = input.value.trim()
    if (!question || input.readOnly) return
    input.readOnly = true
    try {
      await request('ask',{account,thread,question,lang:en?'en':'ka'},result => {
        display(result)
        if (!matchMedia('(pointer:coarse)').matches) get('question').focus()
      })
    } finally {
      input.readOnly = false
    }
  }
}
