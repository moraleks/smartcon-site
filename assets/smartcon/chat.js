const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const accountPath = en ? '/en/account' : '/account'
const title = 'SmartAI'
const suggestions = [
  t('როგორ შევარჩიო კონდიციონერი?','How do I choose an AC unit?'),
  t('როგორი ვენტილაცია სჭირდება ოფისს?','What ventilation does my office need?'),
  t('რა სიმძლავრის მზის სადგური მჭირდება?','How large a solar system do I need?')
]
const errors = {
  full:t('საუბარი დასრულებულია. დაიწყეთ ახალი ჩატი.', 'This conversation is full. Start a new chat.'),
  budget:t('ამ თვის AI ლიმიტი ამოიწურა. მოგვწერეთ info@smartcon.ge-ზე.', 'Monthly AI limit reached. Contact info@smartcon.ge.'),
  quota:t('ამ თვის კითხვების ლიმიტი ამოიწურა.', 'You have used this month\'s questions.'),
  busy:t('პასუხი მზადდება. ცოტა ხანში სცადეთ ხელახლა.', 'A reply is in progress. Please try again shortly.'),
  missing:t('საუბარი ვერ მოიძებნა.', 'Conversation unavailable.'),
  limit:t('გთხოვთ, ცოტა ხანში სცადოთ ხელახლა.', 'Please wait before trying again.'),
  unavailable:t('სერვისი დროებით მიუწვდომელია. სცადეთ მოგვიანებით.', 'Service temporarily unavailable. Try again later.')
}

let widget
export function openChat(trigger) {
  widget ??= createChat()
  widget.open(trigger)
}
// In the cabinet the chat stays beside the page. On narrow screens it opens as a popup from the trigger.
export function dockChat(parent, trigger, onToggle) {
  widget ??= createChat({parent,onToggle})
  widget.dock(trigger)
}
const dockWidth = matchMedia('(min-width:1180px)')
export function closeChat() {
  widget?.destroy()
  widget = null
}

// Never restore a previous account's messages from a cached page or another tab.
window.addEventListener('pagehide', closeChat)
// Account pages manage the chat themselves: this event also reaches the page that sent it,
// where it would close the cabinet's new chat right after sign-in.
if (typeof BroadcastChannel === 'function' && !document.body.classList.contains('account-page')) {
  const accountEvents = new BroadcastChannel('smartcon-account')
  accountEvents.onmessage = closeChat
}

function createChat({parent,onToggle} = {}) {
  const host = document.createElement('div')
  host.id = 'smartcon-consultant'
  host.hidden = true
  host.toggleAttribute('docked',!!parent)
  const root = host.attachShadow({mode:'open'})
  const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${path}"/></svg>`
  const resetLabel = t('ახალი ჩატი','New chat')
  const closeLabel = t('ჩატის დახურვა','Close chat')
  root.innerHTML = `<link rel="stylesheet" href="/assets/smartcon/chat.css">
    <div class="window" role="dialog" aria-label="${title}">
      <div class="top">
        <div class="avatar">${icon('M10 2c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8ZM19 14v7m-3.5-3.5h7M19 2v4m-2-2h4')}</div>
        <div class="identity"><strong>${title}</strong><span>${t('თქვენი ინჟინერი ასისტენტი','Your engineering assistant')}</span></div>
        <button id="new" title="${resetLabel}" aria-label="${resetLabel}">${icon('M3 4v6h6M3 10a9 9 0 1 1 2 9')}</button>
        <button id="close" title="${closeLabel}" aria-label="${closeLabel}">${icon('M5 5l14 14M19 5 5 19')}</button>
      </div>
      <div class="tools">
        <button id="history" aria-controls="threads" aria-expanded="false">${icon('M3 5h18M3 12h18M3 19h12')}${t('ჩემი საუბრები','My chats')}</button>
        <a id="account"></a>
      </div>
      <div class="body">
        <div id="log" role="log" aria-label="${t('მიმოწერა','Conversation')}"></div>
        <div id="threads" hidden></div>
      </div>
      <div id="status" role="status"></div>
      <div id="invite" hidden><span></span><a class="register" href="${accountPath}#register">${t('რეგისტრაცია','Register')}</a></div>
      <div id="quota" hidden><span></span><button>${t('მეტის მოთხოვნა','Ask for more')}</button></div>
      <button id="retry" hidden>${t('ხელახლა ცდა','Retry')}</button>
      <div class="bottom">
        <form>
          <textarea rows="1" maxlength="1200" required aria-label="${t('თქვენი კითხვა','Your question')}" placeholder="${t('დაწერეთ კითხვა…','Ask a question…')}"></textarea>
          <button type="submit" aria-label="${t('გაგზავნა','Send')}" disabled>${icon('M4 12h16m-7-7 7 7-7 7')}</button>
        </form>
        <p>${t('საუბარი ინახება და მისი ნახვა Smartcon-ის ადმინისტრატორს შეუძლია. OpenAI იღებს კითხვასა და ამ საუბრის ბოლო შეტყობინებებს. ნუ დაწერთ პირად მონაცემებს. ტექნიკური გადაწყვეტილება გადაამოწმეთ ინჟინერთან.', 'Conversations are saved and Smartcon\'s administrator can read them. OpenAI receives your question and recent messages in this chat. Avoid personal data. Confirm technical decisions with an engineer.')}</p>
      </div>
    </div>`
  const get = selector => root.querySelector(selector)
  const input = get('textarea'), log = get('#log'), list = get('#threads')
  const status = get('#status'), history = get('#history'), account = get('#account')
  const reset = get('#new'), close = get('#close'), retry = get('#retry')
  const invite = get('#invite'), quota = get('#quota')
  const form = get('form'), send = get('[type=submit]')
  let trigger, data, busy = false, loaded = false, destroyed = false
  // Employees have a monthly number of questions.
  const spent = () => !!data?.quota && data.quota.used >= data.quota.limit
  const focus = el => el?.focus({preventScroll:true})
  function controls() {
    send.disabled = busy || !data || spent() || !input.value.trim()
    reset.disabled = history.disabled = busy || !data
    input.readOnly = busy && !!data
    account.toggleAttribute('inert', busy)
  }
  function toggleHistory(show) {
    history.setAttribute('aria-expanded',String(show))
    list.hidden = !show
    log.hidden = show
  }
  function button(parent,text,click) {
    const item = document.createElement('button')
    item.textContent = text
    item.onclick = click
    parent.append(item)
    return item
  }
  function bubble(text,user=false) {
    const item = document.createElement('div')
    item.className = user ? 'outgoing' : 'incoming'
    item.textContent = text
    log.append(item)
    return item
  }
  function render(result) {
    data = result
    toggleHistory(false)
    log.replaceChildren()
    list.replaceChildren()
    account.href = accountPath + (data.account ? '#profile' : '#signin')
    account.textContent = data.account ? t('ჩემი პროფილი','My profile') : t('შესვლა და შენახვა','Sign in to save')
    for (const item of data.threads) {
      const link = button(list,item.title,()=>request('chat',{thread:item.id}))
      if (item.id === data.thread) link.setAttribute('aria-current','true')
      const date = document.createElement('small')
      date.textContent = new Date(item.time).toLocaleDateString(en?'en-GB':'ka-GE')
      link.append(date)
    }
    if (!data.threads.length) list.textContent = t('ჯერ არ გაქვთ საუბრები.','No conversations yet.')
    invite.hidden = data.left === undefined
    if (!invite.hidden) invite.firstChild.textContent = data.left
      ? t(`რეგისტრაციამდე დარჩენილია ${data.left} პასუხი. `,`${data.left} ${data.left === 1 ? 'answer' : 'answers'} left before you register. `)
      : t('უფასო პასუხები ამოიწურა. ','You have used your free answers. ')
    quota.hidden = !data.quota
    if (data.quota) {
      const {used,limit,asked,declined} = data.quota, left = Math.max(0,limit - used)
      quota.classList.toggle('empty',!left)
      quota.lastChild.hidden = left > 0 || asked || declined
      quota.firstChild.textContent = left ? t(`ამ თვეში დარჩენილია ${left} კითხვა ${limit}-დან.`,`${left} of ${limit} questions left this month.`)
        : t('ამ თვის კითხვები ამოიწურა. ','You have used this month\'s questions. ') + (asked ? t('მოთხოვნა ადმინისტრატორს გაეგზავნა.','Your request was sent to the administrator.')
        : declined ? t('ადმინისტრატორმა ამ თვეში ლიმიტი აღარ გაზარდა.','The administrator did not add more this month.') : '')
    }
    if (!data.turns.length) {
      const welcome = bubble('')
      welcome.innerHTML = `<strong>${t('გამარჯობა!','Hello!')} 👋</strong> ${t('მე ვარ SmartAI, სმარტკონის AI ასისტენტი. მზად ვარ, დაგეხმაროთ საინჟინრო გადაწყვეტილებებში.','I’m SmartAI, Smartcon’s AI assistant. I’m ready to help you with engineering decisions.')}<br><br>${t('მომწერეთ თქვენი კითხვა და რა გჭირდებათ, და გიპასუხებთ.','Send me your question and what you need, and I’ll reply.')}`
      for (const text of suggestions) button(log,text,()=>{input.value=text;input.oninput();focus(input)})
    }
    for (const turn of data.turns) {
      bubble(turn.question,true)
      bubble(turn.answer)
    }
    log.scrollTop = data.turns.length ? log.lastElementChild.offsetTop - 14 : 0
    controls()
  }
  async function request(action,payload={}) {
    if (busy) return
    busy = true
    retry.hidden = true
    controls()
    const asking = action === 'ask'
    status.textContent = asking ? t('SmartAI პასუხობს…','Preparing your reply…') : t('იტვირთება…','Loading…')
    status.className = ''
    if (asking) {
      toggleHistory(false)
      bubble(payload.question,true)
      log.scrollTop = log.scrollHeight
    }
    try {
      const response = await fetch('/api/account',{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...payload})})
      const result = await response.json()
      if (destroyed) return
      if (!response.ok) {
        if (result.error === 'session') {
          data = null
          log.replaceChildren()
          list.replaceChildren()
          account.removeAttribute('href')
          account.textContent = ''
          input.value = ''
        }
        throw new Error(result.error)
      }
      status.textContent = ''
      if (action === 'talkAsk') return render({...data,quota:result.quota})
      if (asking || data) input.value = ''
      render(result)
      if (asking && !host.hidden && matchMedia('(pointer:fine)').matches) focus(input)
    } catch (err) {
      if (destroyed) return
      // Answer every further guest question with the invitation, without calling the AI.
      if (asking && data && err.message === 'register') {
        status.textContent = input.value = ''
        render({...data,left:0})
        bubble(payload.question,true)
        const answer = bubble(t('პასუხების მისაღებად დარეგისტრირდით ჩვენს ვებგვერდზე. საუბარს პირად კაბინეტში გააგრძელებთ.','To get more answers, register on our website. You can continue this conversation in your account.'))
        const link = document.createElement('a')
        link.className = 'register'
        link.href = accountPath + '#register'
        link.textContent = t('რეგისტრაცია','Register')
        link.onclick = () => hide()
        answer.append(link)
        log.scrollTop = log.scrollHeight
        return
      }
      if (asking && data) log.lastElementChild?.remove()
      status.className = 'error'
      status.textContent = errors[err.message] || errors.unavailable
      retry.hidden = !!data
    } finally {
      busy = false
      controls()
    }
  }
  function hide() {
    host.hidden = true
    trigger?.setAttribute('aria-expanded','false')
    onToggle?.(false)
    focus(trigger)
  }
  function fit() {
    const vv = window.visualViewport
    if (!vv || host.hidden) return
    host.style.setProperty('--view-height',vv.height+'px')
    host.style.setProperty('--keyboard',Math.max(0,window.innerHeight-vv.height-vv.offsetTop)+'px')
  }
  const beside = () => !!parent && dockWidth.matches
  function reveal(quiet) {
    if (!loaded || destroyed || !trigger) return
    host.hidden = false
    trigger.setAttribute('aria-expanded','true')
    onToggle?.(true)
    fit()
    if (!quiet) focus(matchMedia('(pointer:fine)').matches ? input : close)
  }
  close.onclick = hide
  account.onclick = invite.lastChild.onclick = () => hide()
  history.onclick = () => toggleHistory(list.hidden)
  reset.onclick = () => {
    input.value = status.textContent = ''
    render({...data,thread:'',turns:[]})
    focus(input)
  }
  quota.lastChild.onclick = () => request('talkAsk',{account:data.account})
  retry.onclick = () => request('chat')
  input.oninput = controls
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) {
      e.preventDefault()
      if (!send.disabled) form.requestSubmit()
    }
  }
  form.onsubmit = e => {
    e.preventDefault()
    if (!send.disabled) request('ask',{account:data.account,thread:data.thread,question:input.value.trim(),lang:en?'en':'ka'})
  }
  const escape = e => {
    if (host.hidden || e.key !== 'Escape' || e.defaultPrevented || (beside() && list.hidden)) return
    if (!list.hidden) {toggleHistory(false);focus(history)}
    else hide()
  }
  document.addEventListener('keydown',escape)
  window.visualViewport?.addEventListener('resize',fit)
  window.visualViewport?.addEventListener('scroll',fit)
  // Crossing the breakpoint shows the panel beside the page, or tucks the popup away.
  const resized = () => {
    if (beside()) return trigger && widget?.dock(trigger)
    host.hidden = true
    trigger?.setAttribute('aria-expanded','false')
    onToggle?.(false)
  }
  if (parent) dockWidth.addEventListener('change',resized)
  let quiet = false
  get('link').onload = () => {loaded = true;if (!quiet || beside()) reveal(quiet)}
  ;(parent || document.body).append(host)
  return {
    open(el) {
      trigger = el
      quiet = false
      reveal()
      // The administrator may have added questions since.
      if (!data || spent()) request('chat',{thread:data?.thread || ''})
    },
    dock(el) {
      trigger = el
      quiet = true
      if (!beside()) return
      reveal(true)
      if (!data) request('chat')
    },
    destroy() {
      destroyed = true
      dockWidth.removeEventListener('change',resized)
      document.removeEventListener('keydown',escape)
      window.visualViewport?.removeEventListener('resize',fit)
      window.visualViewport?.removeEventListener('scroll',fit)
      trigger?.setAttribute('aria-expanded','false')
      host.remove()
    }
  }
}
