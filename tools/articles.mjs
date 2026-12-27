// The blog slider on the homepage and service pages. The build puts it in place of
// <!-- articles: slug slug -->, where the slugs are the articles to show first.
import {existsSync} from 'node:fs'

const words = {
  ka: {blog: '/blog', title: 'სასარგებლო სტატიები', all: 'ყველა სტატია', back: 'წინა სტატიები', next: 'შემდეგი სტატიები'},
  en: {blog: '/en/blog', title: 'Helpful articles', all: 'All articles', back: 'Previous articles', next: 'Next articles'}
}
export const marker = /<!-- articles:([^>]*)-->/

// Reads the articles from the blog page itself, so a new article appears in the slider too.
export function readArticles(blogHtml) {
  const cards = [...blogHtml.matchAll(/<a class="(?:feature|story)" href="([^"]+)">(.*?)<\/a>/gs)]
  const articles = cards.map(([, href, card]) => {
    const pick = pattern => card.match(pattern)?.[1]
    return {
      href, slug: href.split('/').pop(),
      image: pick(/<img src="([^"]+)"/), topic: pick(/<strong>(.*?)<\/strong>/s),
      title: pick(/<h2>(.*?)<\/h2>/s), text: pick(/<p>(.*?)<\/p>/s)
    }
  })
  if (!articles.length || articles.some(a => Object.values(a).some(value => !value))) throw new Error('Cannot read the articles on the blog page')
  return articles
}

// Small copies of the article photos. An article without one uses the full photo.
function thumbnail(image) {
  const small = image.replace('/assets/smartcon/', '/assets/smartcon/thumbs/')
  return existsSync('.' + small) ? small : image
}

const arrow = path => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`

export function articleSlider(html, blogHtml) {
  const t = words[html.match(/<html lang="(\w+)"/)[1]]
  const all = readArticles(blogHtml)
  const first = html.match(marker)[1].trim().split(/\s+/).filter(Boolean).map(slug => {
    const article = all.find(a => a.slug === slug)
    if (!article) throw new Error('Unknown article: ' + slug)
    return article
  })
  const cards = [...new Set([...first, ...all])].map(a => `<li><a class="slide" href="${a.href}"><img src="${thumbnail(a.image)}" alt="" width="640" height="360" loading="lazy"><div class="slide-text"><small>${a.topic}</small><h3>${a.title}</h3><p class="slide-lead">${a.text}</p></div></a></li>`)
  return `<section class="block articles" aria-labelledby="articlesTitle"><div class="wrap"><div class="row sectionhead"><h2 id="articlesTitle">${t.title}</h2><div class="articles-nav"><a class="link" href="${t.blog}">${t.all} ${arrow('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>')}</a><button type="button" data-slide="-1" aria-label="${t.back}">${arrow('<path d="m15 18-6-6 6-6"/>')}</button><button type="button" data-slide="1" aria-label="${t.next}">${arrow('<path d="m9 18 6-6-6-6"/>')}</button></div></div>
<ul class="slides">
${cards.join('\n')}
</ul></div></section>`
}
