import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, globSync, readFileSync} from 'node:fs'
import {footer} from '../tools/footer.mjs'

const pages = ['index.html', ...globSync('{account,blog,en,news,services}/**/*.html').filter(page => page !== 'en/work/index.html')]

test('footer links lead to existing pages and sections', () => {
  for (const page of pages) {
    const html = readFileSync(page, 'utf8')
    for (const [, href] of footer(html).matchAll(/href="([^"]+)"/g)) {
      if (href.startsWith('mailto:')) continue
      const [path, id] = href.split('#')
      const file = path ? `.${path}/index.html`.replace('//', '/') : page
      assert.ok(existsSync(file), `${page}: ${href}`)
      // The homepage and account scripts handle these themselves.
      if (!id || file.includes('account/') || (path && ['quote', 'contact'].includes(id))) continue
      assert.ok(readFileSync(file, 'utf8').includes(`id="${id}"`), `${page}: ${href}`)
    }
  }
})
