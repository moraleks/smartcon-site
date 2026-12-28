import {cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs'
import {articleSlider, marker} from './articles.mjs'
import {clients, clientStrip, samples} from './clients.mjs'
import {footer} from './footer.mjs'

// Keep Workspace scripts, local tests and tooling outside the web root.
mkdirSync('dist', {recursive:true})
for (const item of ['index.html','favicon.svg','robots.txt','sitemap.xml','assets','account','blog','en','news','services','work']) {
  cpSync(item, 'dist/'+item, {recursive:true})
}
for (const file of readdirSync('dist', {recursive:true})) {
  if (!file.endsWith('.html')) continue
  const html = readFileSync('dist/'+file, 'utf8')
  // The employees' pages have their own address and no public footer.
  if (/^(en\/)?work\//.test(file.replaceAll('\\','/'))) continue
  if (!html.includes('<!-- footer -->')) throw new Error('No footer marker in '+file)
  let page = html.replace('<!-- footer -->', () => footer(html))
  if (marker.test(page)) {
    const blog = readFileSync(html.includes('<html lang="en"') ? 'en/blog/index.html' : 'blog/index.html', 'utf8')
    page = page.replace(marker, () => articleSlider(html, blog))
  }
  page = page.replace('<!-- clients -->', () => clientStrip(html, process.env.SAMPLE_CLIENTS ? samples : clients))
  writeFileSync('dist/'+file, page)
}
