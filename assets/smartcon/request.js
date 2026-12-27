// Sends the quote and call-back forms. Loaded before the homepage and service scripts.
const requestText = document.documentElement.lang === 'en' ? {
  sending:'Sending…', sent:'Request received', close:'Close',
  thanks:'We will contact you on the phone number you provided.',
  failed:'We could not confirm that your request was sent. Please try again in a few minutes or write to ',
  privacy:'Smartcon receives the details you enter so that we can contact you. <a href="/en/privacy" target="_blank">Privacy</a>',
  city:'Enter your city or district.', phone:'Enter a phone number with 9–15 digits.',
  drawing:'Have a drawing or photo? Email it to '
} : {
  sending:'იგზავნება…', sent:'მოთხოვნა მიღებულია', close:'დახურვა',
  thanks:'დაგიკავშირდებით მითითებულ ტელეფონის ნომერზე.',
  failed:'გაგზავნა ვერ დადასტურდა. სცადეთ რამდენიმე წუთში ან მოგვწერეთ: ',
  privacy:'შევსებულ მონაცემებს მიიღებს Smartcon, რომ დაგიკავშირდეთ. <a href="/konfidencialuroba" target="_blank">კონფიდენციალურობა</a>',
  city:'მიუთითეთ ქალაქი ან რაიონი.', phone:'მიუთითეთ ტელეფონის ნომერი, 9–15 ციფრი.',
  drawing:'გაქვთ ნახაზი ან ფოტო? გამოგზავნეთ ელფოსტაზე: '
}
const requestMail = '<a href="mailto:info@smartcon.ge">info@smartcon.ge</a>'

// Notes, the hidden field for spam programs and the place for errors, put above the submit button.
function prepareRequest(form) {
  form.querySelector('button:not([type=button])').insertAdjacentHTML('beforebegin',
    '<p class="quiet">' + requestText.drawing + requestMail + '</p><p class="quiet">' + requestText.privacy + '</p>' +
    '<div class="trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>' +
    '<p class="error" role="alert" hidden></p>')
  form.addEventListener('input', event => event.target.setCustomValidity?.(''))
}

// The same rules as on the server, so that a mistake is shown at its field.
function validContact(form, city, tel) {
  city.setCustomValidity(city.value.trim() ? '' : requestText.city)
  tel.setCustomValidity(/^\+?\d{9,15}$/.test(tel.value.replace(/[\s().-]/g,'')) ? '' : requestText.phone)
  return form.reportValidity()
}

// Resolves to true only when the server confirms that the request is stored.
async function sendRequest(form, data) {
  const button = form.querySelector('button:not([type=button])'), error = form.querySelector('[role=alert]')
  if (button.disabled) return false
  const label = button.innerHTML
  button.disabled = true
  button.textContent = requestText.sending
  error.hidden = true
  try {
    const response = await fetch('/api/account', {
      method:'POST', headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(30000),
      body:JSON.stringify({action:'request', kind:'quote', building:'', estimate:'', notes:'', lang:document.documentElement.lang,
        website:form.elements.website.value, ...data})
    })
    if (response.ok) return true
  } catch {
    // No answer. Sending the same text again within a day does not create a second request.
  } finally {
    button.disabled = false
    button.innerHTML = label
  }
  error.innerHTML = requestText.failed + requestMail
  error.hidden = false
  return false
}

// The request form of a service page. collect() returns {service, estimate}, or null while a calculation is unfinished.
function serviceRequest(collect) {
  const byId = id => document.getElementById(id)
  const form = byId('order'), modal = byId('modal'), city = byId('city'), tel = byId('tel')
  prepareRequest(form)
  form.onsubmit = async event => {
    event.preventDefault()
    if (!validContact(form, city, tel)) return
    const data = collect()
    if (!data) return
    if (await sendRequest(form, {...data, city:city.value, phone:tel.value, building:byId('building').value, notes:byId('notes').value})) {
      byId('notes').value = ''
      modal.showModal()
    }
  }
  byId('dialogTitle').textContent = requestText.sent
  byId('thanks').textContent = requestText.thanks
  byId('close').onclick = byId('done').onclick = () => modal.close()
  modal.onclick = event => { if (event.target === modal) modal.close() }
}
