import {cpSync, mkdirSync} from 'node:fs'

// Keep Workspace scripts, local tests and tooling outside the web root.
mkdirSync('dist', {recursive:true})
for (const item of ['index.html','favicon.svg','robots.txt','sitemap.xml','assets','account','blog','en','news','services']) {
  cpSync(item, 'dist/'+item, {recursive:true})
}
