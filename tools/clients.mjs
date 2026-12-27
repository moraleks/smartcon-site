// The moving strip of client logos under the blog slider on service pages.
// List only Smartcon's own clients who agreed to be shown. The strip stays off the site while the list is empty.
// Entry: {ka: 'სახელი', en: 'Name', logo: '/assets/smartcon/clients/name.svg'}
export const clients = []

// Stand-ins for looking at the design: SAMPLE_CLIENTS=1 npm run build. Never publish that build.
export const samples = Array.from({length: 8}, (_, i) => ({ka: `ნიმუში ${i + 1}`, en: `Sample ${i + 1}`}))

const words = {
  ka: {title: 'ჩვენი კლიენტები', lead: 'კომპანიები, რომლებთანაც ვმუშაობთ', pause: 'მოძრაობის შეჩერება'},
  en: {title: 'Our clients', lead: 'Companies we work with', pause: 'Pause movement'}
}

export function clientStrip(html, list = clients) {
  if (!list.length) return ''
  const lang = html.match(/<html lang="(\w+)"/)[1]
  const t = words[lang]
  const item = (client, copy) => `<li${copy ? ' class="copy" aria-hidden="true"' : ''}>${
    client.logo ? `<img src="${client.logo}" alt="${copy ? '' : client[lang]}">` : `<span>${client[lang]}</span>`}</li>`
  // Half of the track must be wider than the page, so a short list is repeated. The second half makes the loop seamless.
  const half = Array.from({length: Math.ceil(8 / list.length)}, () => list).flat()
  const items = [...half, ...half].map((client, i) => item(client, i >= list.length)).join('')
  return `<section class="clients" aria-labelledby="clientsTitle"><div class="wrap"><div class="clients-head"><span class="clients-icon"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 21a8 8 0 0 0-16 0"/><circle cx="10" cy="8" r="5"/><path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3"/></svg></span><div><h2 id="clientsTitle">${t.title}</h2><p>${t.lead}</p></div><button type="button" class="clients-pause" aria-label="${t.pause}" aria-pressed="false"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path class="when-moving" d="M9 5v14M15 5v14"/><path class="when-paused" d="m8 5 11 7-11 7z"/></svg></button></div>
<div class="clients-view"><ul style="--time:${half.length * 5}s">${items}</ul></div></div></section>`
}
