// SmartAI conversations for the administrator: who asked, how much, about what, every question with its answer,
// and the monthly limits of employees. The server checks the role on every request.
import {escape} from './documents.js'
const en = document.documentElement.lang === 'en'
const t = (ka, english) => en ? english : ka
const kinds = {staff:t('თანამშრომელი','Employee'),customer:t('მომხმარებელი','Customer'),guest:t('სტუმარი','Guest'),admin:t('ადმინისტრატორი','Administrator')}
const topics = {
  kondicireba:t('გათბობა და კონდიცირება','Heating and air conditioning'), ventilacia:t('ვენტილაცია','Ventilation'),
  samacivro:t('სამაცივრე სისტემები','Refrigeration'), eleqtroba:t('ელექტროობა','Electrical systems'),
  'saxandzro-qselebi':t('სახანძრო სიგნალიზაცია და ქსელები','Fire alarms and networks'),
  videokamerebi:t('ვიდეომეთვალყურეობა და უსაფრთხოება','CCTV and security'), 'mzis-sadgurebi':t('მზის ელექტროსადგურები','Solar power'),
  'chkviani-shenobebi':t('ჭკვიანი შენობები','Smart buildings'), other:t('სხვა თემა','Other')
}
// Written the same way in both languages, because not every browser knows Georgian dates.
const time = ms => new Date(ms).toLocaleString('en-GB',{timeZone:'Asia/Tbilisi',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).replaceAll('/','.').replace(',','')
const dollars = micro => '$' + (micro / 1e6).toFixed(2)
const title = person => person.name || person.email || `${kinds[person.kind]} ${person.id.slice(2,6)}`
const waits = person => person.quota?.asked

export function talksPage(render, request, message) {
  let data, filter = 'all', search = ''
  render(`<h2>${t('SmartAI საუბრები','SmartAI conversations')}</h2><div id="talks"></div>`)
  const root = document.getElementById('talks')
  const load = (action, payload, done) => request(action, payload, answer => {
    if (!root.isConnected) return
    data = answer
    done()
  })
  load('talks', {}, list)

  function list() {
    const asking = data.people.filter(waits)
    const has = kind => data.people.some(person => person.kind === kind)
    if (filter !== 'all' && !has(filter)) filter = 'all'
    root.innerHTML = `${asking.length ? `<div class="ready talk-asks"><h3>${t('ითხოვენ დამატებით კითხვებს','Asking for more questions')}</h3><ul class="docs">${asking.map(person =>
        `<li data-id="${escape(person.id)}"><span class="doc-name"><b>${escape(title(person))}</b><small>${t('ამ თვეში გამოიყენა','Used this month')}: ${person.quota.used} / ${person.quota.limit}</small></span>${more(true)}</li>`).join('')}</ul></div>` : ''}
      <div class="ready"><div class="talk-sums"><p><small>${t('კითხვები ამ თვეში','Questions this month')}</small><b>${data.people.reduce((sum,person) => sum + person.month,0)}</b></p>
        <p><small>${t('ხარჯი ამ თვეში, ყველა ერთად','Cost this month, everyone')}</small><b>${dollars(data.spent)} <span>/ ${dollars(data.budget)}</span></b></p></div>
        <form id="talk-default" class="talk-form" novalidate><label>${t('თანამშრომლის თვიური ლიმიტი, კითხვა','Monthly questions for each employee')}<input name="limit" inputmode="numeric" maxlength="4" value="${data.limit}"></label>
        <button class="btn">${t('შენახვა','Save')}</button></form>
        <p class="hint">${t('ლიმიტი თვის პირველ რიცხვში ახლდება. ცალკეულ თანამშრომელს სხვა ლიმიტი მის გვერდზე ეძლევა.','The count starts again on the first of the month. Open an employee to give them a different limit.')}</p></div>
      <div class="login-method" role="group" aria-label="${t('ვინ','Who')}">${['all','staff','customer','guest','admin'].filter(kind => kind === 'all' || has(kind)).map(kind =>
        `<button type="button" data-kind="${kind}" aria-pressed="${kind === filter}">${kind === 'all' ? t('ყველა','All') : {staff:t('თანამშრომლები','Employees'),customer:t('მომხმარებლები','Customers'),guest:t('სტუმრები','Guests'),admin:t('ადმინისტრატორები','Administrators')}[kind]}</button>`).join('')}</div>
      <input type="search" id="talk-search" aria-label="${t('ძებნა სახელით ან ელფოსტით','Search by name or email')}" placeholder="${t('ძებნა სახელით ან ელფოსტით','Search by name or email')}">
      <ul class="talk-people"></ul>
      <p class="hint">${t('სტუმრების საუბრები 24 საათის შემდეგ იშლება. თემა სიტყვების მიხედვით დგინდება და შეიძლება არაზუსტი იყოს.','Guest conversations are deleted after 24 hours. Topics are worked out from the words used and may be inexact.')}</p>`
    const box = document.getElementById('talk-search')
    box.value = search
    box.oninput = () => { search = box.value; people() }
    root.querySelectorAll('[data-kind]').forEach(button => button.onclick = () => {
      filter = button.dataset.kind
      root.querySelectorAll('[data-kind]').forEach(other => other.setAttribute('aria-pressed',String(other === button)))
      people()
    })
    root.querySelectorAll('.talk-asks li').forEach(row => answers(row,row.dataset.id,list))
    limitForm(document.getElementById('talk-default'),false,limit => load('talkLimit',{limit},() => {
      list()
      message(t('ლიმიტი შენახულია.','Limit saved.'))
    }))
    people()
  }

  function people() {
    const words = search.trim().toLowerCase()
    const shown = data.people.filter(person => (filter === 'all' || person.kind === filter) && `${title(person)} ${person.email}`.toLowerCase().includes(words))
    const rows = root.querySelector('.talk-people')
    rows.innerHTML = shown.map(person => {
      const about = Object.entries(person.topics).filter(([id]) => id !== 'other').sort((a,b) => b[1] - a[1]).slice(0,3).map(([id]) => topics[id]).join(', ')
      return `<li><button type="button" data-id="${escape(person.id)}"><span><b>${escape(title(person))}</b><small>${kinds[person.kind]}${person.name && person.email ? ' · ' + escape(person.email) : ''}</small>${about ? `<small>${about}</small>` : ''}</span>
        <span class="talk-count"><b class="${person.quota && person.quota.used >= person.quota.limit ? 'late' : ''}">${person.month}${person.quota ? ' / ' + person.quota.limit : ''}</b><small>${t('ამ თვეში','this month')} · ${t('სულ','total')} ${person.total}</small><small>${person.time ? time(person.time) : t('ჯერ არ უკითხავს','No questions yet')}</small></span></button></li>`
    }).join('') || `<li class="none">${t('ვერავინ მოიძებნა.','Nobody found.')}</li>`
    rows.querySelectorAll('button').forEach(button => button.onclick = () => open(button.dataset.id))
  }

  function open(id) {
    request('talks', {person:id}, ({threads}) => {
      if (!root.isConnected) return
      show(id,threads)
      document.getElementById('talk-back').scrollIntoView({block:'center'})
    })
  }

  function show(id, threads) {
    const person = data.people.find(one => one.id === id)
    if (!person) return list()
    const {quota} = person
    root.innerHTML = `<button type="button" class="text-button" id="talk-back">← ${t('ყველა საუბარი','All conversations')}</button>
      <div class="ready"><h3>${escape(title(person))}</h3><p>${kinds[person.kind]}${person.email ? ' · ' + escape(person.email) : ''}</p>
        <p>${t('კითხვები ამ თვეში','Questions this month')}: <b>${person.month}${quota ? ' / ' + quota.limit : ''}</b> · ${t('სულ','Total')}: <b>${person.total}</b> · ${t('ხარჯი ამ თვეში','Cost this month')}: <b>${dollars(person.cost)}</b></p>
        ${quota ? `${quota.extra ? `<p>${t('ამ თვეში დამატებულია','Added this month')}: <b>${quota.extra}</b></p>` : ''}${quota.asked ? `<p class="late">${t('ითხოვს დამატებით კითხვებს.','Asks for more questions.')}</p>` : ''}
        <h4>${t('მხოლოდ ამ თვეში დამატება','Add for this month only')}</h4>${more(quota.asked)}
        <form class="talk-form" novalidate><label>${t('ამ თანამშრომლის თვიური ლიმიტი','Monthly limit for this employee')}<input name="limit" inputmode="numeric" maxlength="4" value="${quota.own ?? ''}" placeholder="${t('საერთო','Common')}: ${data.limit}"></label>
        <button class="btn">${t('შენახვა','Save')}</button></form><p class="hint">${t('ცარიელი ველი საერთო ლიმიტს ნიშნავს, ნული კი სრულად თიშავს.','Empty means the common limit. Zero turns SmartAI off.')}</p>` : ''}</div>
      <div id="talk-threads">${threads.map(thread => `<details class="note" data-id="${escape(thread.id)}"><summary><span>${escape(thread.title)}<small>${topics[thread.topic]} · ${t('კითხვა','questions')}: ${thread.count} · ${time(thread.time)}</small></span></summary><div class="talk-turns"></div></details>`).join('')
        || `<p>${t('საუბრები ჯერ არ არის.','There are no conversations yet.')}</p>`}</div>`
    document.getElementById('talk-back').onclick = () => { message(); list() }
    if (quota) {
      const again = () => show(id,threads)
      answers(root.querySelector('.ready'),id,again)
      limitForm(root.querySelector('.talk-form'),true,limit => load('talkLimit',{person:id,limit},() => {
        again()
        message(t('ლიმიტი შენახულია.','Limit saved.'))
      }))
    }
    root.querySelectorAll('details').forEach(row => row.ontoggle = () => {
      const turns = row.querySelector('.talk-turns')
      if (!row.open || turns.childElementCount) return
      request('talks', {person:id,thread:row.dataset.id}, answer => {
        for (const turn of answer.turns) {
          const pair = document.createElement('div')
          pair.innerHTML = `<small>${time(turn.time)}</small><p class="asked-text"></p><p class="answer-text"></p>`
          pair.querySelector('.asked-text').textContent = turn.question
          pair.querySelector('.answer-text').textContent = turn.answer
          turns.append(pair)
        }
      }, () => { row.open = false }) // a second press tries again
    })
  }

  function more(asked) {
    return `<span class="talk-more">${[20,50,100].map(amount => `<button type="button" class="btn soft" data-more="${amount}">+${amount}</button>`).join('')}${asked ? `<button type="button" class="text-button remove" data-more="0">${t('უარი','Decline')}</button>` : ''}</span>`
  }
  function answers(box, person, done) {
    box.querySelectorAll('[data-more]').forEach(button => button.onclick = () => {
      const amount = Number(button.dataset.more)
      load('talkMore', {person,amount}, () => {
        done()
        message(amount ? t(`დაემატა ${amount} კითხვა.`,`Added ${amount} questions.`) : t('მოთხოვნა უარყოფილია.','Request declined.'))
      })
    })
  }
  function limitForm(form, empty, save) {
    form.onsubmit = event => {
      event.preventDefault()
      const field = form.elements.limit, text = field.value.trim()
      if ((!text && empty) || (/^\d{1,4}$/.test(text) && Number(text) <= 1000)) return save(text ? Number(text) : null)
      field.setAttribute('aria-invalid','true')
      field.focus()
      message(t('ჩაწერეთ რიცხვი 0-დან 1000-მდე.','Enter a number from 0 to 1000.'),true)
    }
  }
}
