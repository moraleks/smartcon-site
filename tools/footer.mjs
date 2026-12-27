// The footer shared by every page. The build puts it in place of <!-- footer -->.
const words = {
  ka: {
    home: '', lead: 'საინჟინრო სისტემების პროექტირება, მონტაჟი და სერვისი სახლისა და ბიზნესისთვის.',
    services: 'მომსახურება',
    company: 'კომპანია', about: 'ჩვენ შესახებ', projects: 'პროექტები', blog: 'ბლოგი', news: 'სიახლეები',
    online: 'ონლაინ', tools: 'კალკულატორები', coldroom: 'სამაცივრო საკნის კალკულატორი', chat: 'SmartAI კონსულტანტი', account: 'პირადი კაბინეტი',
    contact: 'კონტაქტი', quote: 'ფასის მოთხოვნა', call: 'კონსულტაცია', faq: 'ხშირად დასმული კითხვები',
    rights: 'ყველა უფლება დაცულია.', privacy: ['/konfidencialuroba', 'კონფიდენციალურობა'], note: 'ფოტოები და პროექტები საილუსტრაციოა', top: 'ზემოთ'
  },
  en: {
    home: '/en', lead: 'Design, installation and servicing of engineering systems for homes and businesses.',
    services: 'Services',
    company: 'Company', about: 'About us', projects: 'Projects', blog: 'Blog', news: 'News',
    online: 'Online', tools: 'Calculators', coldroom: 'Cold-room calculator', chat: 'SmartAI consultant', account: 'My account',
    contact: 'Contact', quote: 'Request a quote', call: 'Consultation', faq: 'Frequently asked questions',
    rights: 'All rights reserved.', privacy: ['/en/privacy', 'Privacy'], note: 'Photos and projects are for illustration only', top: 'Back to top'
  }
}

// Reads the services from the page's own main menu, so the two lists always match.
function services(html) {
  const menu = html.match(/<div class="dropdown" id="drop"[^>]*>(.*?)<\/div>/s)?.[1] ?? ''
  const links = [...menu.matchAll(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/gs)]
    .map(([, href, label]) => [href, label.replace(/<[^>]+>/g, '').trim()])
  if (!links.length || links.some(([, name]) => !name)) throw new Error('Cannot read the services in the main menu')
  return links
}

const column = (title, links, extra = '') => `<div${extra}><h2>${title}</h2><ul>${
  links.map(([href, name]) => `<li><a href="${href}">${name}</a></li>`).join('')}</ul></div>`

export function footer(html) {
  const t = words[html.match(/<html lang="(\w+)"/)[1]]
  const section = id => `${t.home || '/'}#${id}`
  // Service pages have a request form of their own.
  const quote = html.includes('id="quote"') ? '#quote' : section('quote')
  // The account pages use the address hash for their own sections.
  const top = html.includes('id="home"') ? `<a href="#home">${t.top}</a>` : ''
  return `<footer class="site-footer"><div class="wrap">
<div class="footer-top"><a class="logo" href="${t.home || '/'}"><svg viewBox="0 0 46 46" aria-hidden="true"><path fill="#4c9cf5" d="M22 1 42 12 34 17 22 10 11 16 33 28 25 33 2 20 2 12Z"/><path fill="#fff" d="m24 45-20-11 8-5 12 7 11-6L13 18l8-5 23 13v8Z"/></svg>Smartcon</a><p>${t.lead}</p></div>
<div class="footer-links">
${column(t.services, services(html), ' class="footer-services"')}
${column(t.company, [[section('about'), t.about], [section('projects'), t.projects], [t.home + '/blog', t.blog], [t.home + '/news', t.news]])}
${column(t.online, [[section('tools'), t.tools], [t.home + '/account#coldroom', t.coldroom], [t.home + '/account#chat', t.chat], [t.home + '/account', t.account]])}
${column(t.contact, [[quote, t.quote], [section('contact'), t.call], [section('faq'), t.faq], ['mailto:info@smartcon.ge', 'info@smartcon.ge']])}
</div>
<div class="footer-end"><span>© ${new Date().getFullYear()} Smartcon. ${t.rights}</span><a href="${t.privacy[0]}">${t.privacy[1]}</a><span>${t.note}</span>${top}</div>
</div></footer>`
}
