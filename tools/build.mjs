import {cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs'
import {footer} from './footer.mjs'

// Keep Workspace scripts, local tests and tooling outside the web root.
mkdirSync('dist', {recursive:true})
for (const item of ['index.html','favicon.svg','robots.txt','sitemap.xml','assets','account','blog','en','news','services']) {
  cpSync(item, 'dist/'+item, {recursive:true})
}
for (const file of readdirSync('dist', {recursive:true})) {
  if (!file.endsWith('.html')) continue
  const html = readFileSync('dist/'+file, 'utf8')
  if (!html.includes('<!-- footer -->')) throw new Error('No footer marker in '+file)
  writeFileSync('dist/'+file, html.replace('<!-- footer -->', () => footer(html)))
}
