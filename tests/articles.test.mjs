import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, globSync, readFileSync} from 'node:fs'
import {articleSlider, readArticles} from '../tools/articles.mjs'
import {clientStrip, clients} from '../tools/clients.mjs'

const services = globSync('{services,en/services}/*/index.html')
const pages = ['index.html', 'en/index.html', ...services]

test('the homepage and every service page show all articles in its own language', () => {
  assert.equal(services.length, 16)
  for (const page of pages) {
    const home = page.startsWith('en') ? 'en/' : ''
    const blog = readFileSync(home + 'blog/index.html', 'utf8')
    const published = globSync(home + 'blog/*/index.html').length
    const slider = articleSlider(readFileSync(page, 'utf8'), blog)
    const links = [...slider.matchAll(/class="slide" href="([^"]+)"/g)].map(match => match[1])
    assert.equal(new Set(links).size, published, page)
    assert.equal(links.length, published, page)
    for (const href of links) {
      assert.ok(href.startsWith(`/${home}blog/`), href)
      assert.ok(existsSync(`.${href}/index.html`), href)
    }
    for (const [, src] of slider.matchAll(/<img src="([^"]+)"/g)) assert.ok(existsSync('.' + src), src)
  }
})

test('articles named first on a page lead the slider', () => {
  const blog = readFileSync('blog/index.html', 'utf8')
  const last = readArticles(blog).at(-1).slug
  assert.match(articleSlider(`<html lang="ka"><!-- articles: ${last} -->`, blog), new RegExp(`^.*?class="slide" href="/blog/${last}"`, 's'))
  assert.throws(() => articleSlider('<html lang="ka"><!-- articles: missing -->', blog), /Unknown article/)
})

test('the client strip appears only with real clients', () => {
  const page = '<html lang="en">'
  assert.equal(clientStrip(page, []), '')
  const strip = clientStrip(page, [{ka: 'ა', en: 'A', logo: '/a.svg'}, {ka: 'ბ', en: 'B', logo: '/b.svg'}])
  // Each client is announced once; the repeats are for the moving loop only.
  assert.equal(strip.match(/<li>/g).length, 2)
  for (const {ka, en, logo} of clients) {
    assert.ok(ka && en && existsSync('.' + logo), ka)
  }
})
