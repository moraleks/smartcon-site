// Writes calculator reports as real Word and Excel files, without outside libraries.
// A report is {en, title, date, details, headline, warnings, sections, notes}. See coldroom-report.js.
// Rows are [label, value, unit, kind]: a value is text or a number, kind is '', 'percent' or 'total'.
const FONT = 'Sylfaen' // on every Windows computer and holds both Georgian and Latin letters
const INK = '0A2137', BLUE = '155BB1', PALE = 'F3F7FC', LINE = 'DCE5EF', MUTED = '526577', AMBER = '8A4B00'
const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const site = 'smartcon.ge', mail = 'info@smartcon.ge'
const xml = text => String(text).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,'')
  .replace(/[&<>"]/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])
const day = ({date}) => new Date(date + 4*3600000) // Georgia is UTC+4 all year
const dateText = report => day(report).toISOString().slice(0,10).split('-').reverse().join('.')

export function number(value, en, digits = 1) {
  const text = value.toLocaleString('en-US',{maximumFractionDigits:digits}).replace('-','−')
  return en ? text : text.replace(/,/g,'\u00a0').replace('.',',')
}
const shown = ([, value, , kind], en) => typeof value !== 'number' ? value
  : kind === 'percent' ? Math.round(value*100)+'%' : number(value,en)

// Files are stored without compression, which every program that reads ZIP accepts.
const crcTable = Array.from({length:256},(_,n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1
  return n >>> 0
})
export function zip(files) {
  const encoder = new TextEncoder(), parts = [], directory = []
  let offset = 0
  const block = (size, fields) => {
    const view = new DataView(new ArrayBuffer(size))
    for (const [at,value,wide] of fields) wide ? view.setUint32(at,value,true) : view.setUint16(at,value,true)
    return new Uint8Array(view.buffer)
  }
  for (const [path,content] of Object.entries(files)) {
    const name = encoder.encode(path), data = typeof content === 'string' ? encoder.encode(content) : content
    let crc = 0xffffffff
    for (const byte of data) crc = crcTable[(crc ^ byte) & 255] ^ crc >>> 8
    crc = (crc ^ 0xffffffff) >>> 0
    // Version 2.0, stored, 1 January 2026
    const common = at => [[at,20],[at+8,0x5c21],[at+10,crc,1],[at+14,data.length,1],[at+18,data.length,1],[at+22,name.length]]
    parts.push(block(30,[[0,0x04034b50,1],...common(4)]),name,data)
    directory.push(block(46,[[0,0x02014b50,1],[4,20],...common(6),[42,offset,1]]),name)
    offset += 30+name.length+data.length
  }
  const size = directory.reduce((sum,part) => sum+part.length,0), count = Object.keys(files).length
  const all = [...parts,...directory,block(22,[[0,0x06054b50,1],[8,count],[10,count],[12,size,1],[16,offset,1]])]
  const result = new Uint8Array(offset+size+22)
  let at = 0
  for (const part of all) { result.set(part,at); at += part.length }
  return result
}

const types = (parts) => `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${
  parts.map(([path,type]) => `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-${type}+xml"/>`).join('')}</Types>`
const relations = list => `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${
  list.map(([type,target,external],i) => `<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/${type}" Target="${target}"${external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`
const office = 'officeDocument/2006/relationships/'
const rootRelations = main => relations([[office+'officeDocument',main],['package/2006/relationships/metadata/core-properties','docProps/core.xml']])
const core = report => {
  const time = new Date(report.date).toISOString().slice(0,19)+'Z'
  return `${head}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(report.title)}</dc:title><dc:creator>Smartcon</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${time}</dcterms:created></cp:coreProperties>`
}
const coreType = ['docProps/core.xml','package.core-properties']
const drawing = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
const emu = 9525 // one pixel at 96 dpi
const picture = (tag, w, h) => `<${tag}:nvPicPr><${tag}:cNvPr id="1" name="Smartcon" descr="Smartcon"/><${tag}:cNvPicPr/></${tag}:nvPicPr><${tag}:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></${tag}:blipFill><${tag}:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w*emu}" cy="${h*emu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></${tag}:spPr>`
const LOGO = [152,38]

/* Word */
const run = (text, {size, color, bold} = {}) => `<w:r><w:rPr>${bold ? '<w:b/><w:bCs/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}${size ? `<w:sz w:val="${size*2}"/><w:szCs w:val="${size*2}"/>` : ''}</w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r>`
const paragraph = (content, {style, keep, before = 0, after = 0, align} = {}) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${keep ? '<w:keepNext/>' : ''}${style ? '' : `<w:spacing w:before="${before}" w:after="${after}"/>`}${align ? `<w:jc w:val="${align}"/>` : ''}</w:pPr>${content}</w:p>`
const PAGE = 9638 // A4 less 2 cm margins, in twentieths of a point
const cell = (width, content, {fill, line = true, pad = 70} = {}) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${line ? `<w:tcBorders><w:bottom w:val="single" w:sz="4" w:space="0" w:color="${LINE}"/></w:tcBorders>` : ''}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}<w:tcMar><w:top w:w="${pad}" w:type="dxa"/><w:bottom w:w="${pad}" w:type="dxa"/></w:tcMar><w:vAlign w:val="center"/></w:tcPr>${content}</w:tc>`
const table = (widths, rows) => `<w:tbl><w:tblPr><w:tblW w:w="${PAGE}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.map(row => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${row}</w:tr>`).join('')}</w:tbl>`

export function docx(report, logo) {
  const {en} = report
  const [label,value,unit] = report.headline
  const box = table([PAGE],[cell(PAGE,paragraph(run(label,{size:11,color:'C5D4DF'}))+
    paragraph(run(number(value,en)+' '+unit,{size:26,color:'FFFFFF',bold:true})),{fill:INK,line:false,pad:160})])
  const widths = [6038,3600]
  const section = ({title,rows}) => paragraph(run(title),{style:'Heading1'}) + table(widths,rows.map((row,i) => {
    const total = row[3] === 'total', style = {bold:total,size:total ? 13 : 0}, fill = total ? PALE : ''
    // Rows stay together with the next one, so a short table does not break across pages.
    const keep = rows.length < 10 && i < rows.length-1
    return cell(widths[0],paragraph(run(row[0],style),{keep}),{fill}) +
      cell(widths[1],paragraph(run(shown(row,en)+(row[2] ? '\u00a0'+row[2] : ''),{...style,bold:true}),{keep,align:'right'}),{fill})
  }))
  const body = paragraph(run(report.title),{style:'Title'}) +
    [...report.details,[en ? 'Date' : 'თარიღი',dateText(report)]].map(([name,text]) => paragraph(run(name+': ',{color:MUTED})+run(text,{bold:true}),{after:40})).join('') +
    paragraph('',{after:80}) + box +
    report.warnings.map(text => paragraph(run(text,{color:AMBER,bold:true}),{before:140})).join('') +
    report.sections.map(section).join('') +
    paragraph('',{after:120}) + report.notes.map(text => paragraph(run(text,{size:10,color:MUTED}),{after:80})).join('')
  const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
  const image = `<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${LOGO[0]*emu}" cy="${LOGO[1]*emu}"/><wp:docPr id="1" name="Smartcon" descr="Smartcon"/><a:graphic ${drawing}><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">${picture('pic',...LOGO)}</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
  const right = `<w:tabs><w:tab w:val="right" w:pos="${PAGE}"/></w:tabs>`
  const field = code => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`
  const heading = (id,name,size,before,after,level) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="${after}"/>${level ? '<w:outlineLvl w:val="0"/>' : ''}</w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="${level ? BLUE : INK}"/><w:sz w:val="${size*2}"/><w:szCs w:val="${size*2}"/></w:rPr></w:style>`
  const word = 'officedocument.wordprocessingml.'
  return zip({
    '[Content_Types].xml':types([['word/document.xml',word+'document.main'],['word/styles.xml',word+'styles'],['word/header1.xml',word+'header'],['word/footer1.xml',word+'footer'],coreType]),
    '_rels/.rels':rootRelations('word/document.xml'),
    'docProps/core.xml':core(report),
    'word/document.xml':`${head}<w:document ${ns}><w:body>${body}<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1700" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml':`${head}<w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:eastAsia="${FONT}" w:cs="${FONT}"/><w:color w:val="${INK}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="${en ? 'en-US' : 'ka-GE'}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${heading('Title','Title',20,0,120)}${heading('Heading1','heading 1',14,320,100,true)}</w:styles>`,
    'word/header1.xml':`${head}<w:hdr ${ns}><w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="8" w:color="${LINE}"/></w:pBdr>${right}</w:pPr>${image}<w:r><w:tab/></w:r>${run(`${site}  ·  ${mail}`,{size:10,color:MUTED})}</w:p></w:hdr>`,
    'word/footer1.xml':`${head}<w:ftr ${ns}><w:p><w:pPr>${right}</w:pPr>${run(en ? 'Preliminary estimate' : 'წინასწარი გაანგარიშება',{size:9,color:MUTED})}<w:r><w:tab/></w:r>${field('PAGE')}${run(' / ')}${field('NUMPAGES')}</w:p></w:ftr>`,
    'word/_rels/document.xml.rels':relations([[office+'styles','styles.xml'],[office+'header','header1.xml'],[office+'footer','footer1.xml']]),
    'word/_rels/header1.xml.rels':relations([[office+'image','media/logo.png']]),
    'word/media/logo.png':logo
  })
}

/* Excel */
// Style numbers are positions in cellXfs below.
const styles = {plain:0,title:1,contact:2,name:3,detail:4,date:5,boxLabel:6,boxValue:7,boxUnit:8,warning:9,section:10,
  label:11,text:12,whole:13,decimal:14,percent:15,unit:16,totalLabel:17,total:18,totalUnit:19,note:20}
export function xlsx(report, logo) {
  const {en} = report, rows = [], merges = [], strings = []
  const text = value => { strings.push(value); return strings.length-1 }
  // cells: [value, style] for columns A to C
  const add = (cells, height, merge) => {
    const r = rows.length+1
    rows.push(`<row r="${r}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.map(([value,style],i) => {
      const at = `r="${'ABC'[i]}${r}" s="${styles[style]}"`
      return value === '' ? `<c ${at}/>` : typeof value === 'number' ? `<c ${at}><v>${value}</v></c>` : `<c ${at} t="s"><v>${text(value)}</v></c>`
    }).join('')}</row>`)
    if (merge) merges.push(`${merge}${r}:C${r}`)
  }
  // Excel does not grow merged rows by itself, so long text gets its height here.
  const lines = (value, width) => Math.ceil(value.length/width)
  add([['','plain'],[`${site}  ·  ${mail}`,'contact'],['','contact']],36,'B')
  add([['','plain']],10)
  add([[report.title,'title'],['','title'],['','title']],lines(report.title,48)*28,'A')
  for (const [name,value] of report.details) add([[name,'name'],[value,'detail'],['','detail']],lines(value,34)*19,'B')
  add([[en ? 'Date' : 'თარიღი','name'],[Math.floor(day(report)/86400000)+25569,'date'],['','date']],19,'B')
  add([['','plain']],10)
  const [label,value,unit] = report.headline
  add([[label,'boxLabel'],[value,'boxValue'],[unit,'boxUnit']],44)
  for (const warning of report.warnings) add([[warning,'warning'],['','warning'],['','warning']],lines(warning,80)*18+8,'A')
  for (const {title,rows:list} of report.sections) {
    add([['','plain']],12)
    add([[title,'section'],['','section'],['','section']],24,'A')
    for (const [name,value,unit,kind] of list) {
      const total = kind === 'total'
      const style = total ? 'total' : typeof value !== 'number' ? 'text' : kind === 'percent' ? 'percent' : Number.isInteger(value) ? 'whole' : 'decimal'
      const height = Math.max(lines(name,46),typeof value === 'number' ? 1 : lines(value,22))*(total ? 26 : 20)
      add([[name,total ? 'totalLabel' : 'label'],[value,style],[unit,total ? 'totalUnit' : 'unit']],height)
    }
  }
  add([['','plain']],12)
  for (const note of report.notes) add([[note,'note'],['','note'],['','note']],lines(note,88)*16+4,'A')

  const font = (size, color, bold) => `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="FF${color}"/><name val="${FONT}"/><family val="1"/></font>`
  const fonts = [font(11,INK),font(18,INK,true),font(10,MUTED),font(11,INK,true),font(11,'C5D4DF'),font(24,'FFFFFF',true),font(11,AMBER,true),font(13,BLUE,true),font(13,INK,true)]
  const fill = color => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`
  // font, fill, border, number format, horizontal alignment (a trailing 1 adds an indent)
  const formats = [[0],[1],[2,0,0,0,'right'],[2],[3],[3,0,0,164,'left'],[4,2],[5,2,0,165,'right'],[5,2,0,0,'left 1'],[6],[7,0,2],
    [0,0,1],[3,0,1,0,'right'],[3,0,1,3,'right'],[3,0,1,165,'right'],[3,0,1,9,'right'],[0,0,1,0,'left 1'],[8,3,1],[8,3,1,3,'right'],[8,3,1,0,'left 1'],[2]]
  const xf = ([f,fl = 0,b = 0,n = 0,align]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${fl}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${align ? ` horizontal="${align.split(' ')[0]}"${align.endsWith(' 1') ? ' indent="1"' : ''}` : ''} vertical="center" wrapText="1"/></xf>`
  const border = (style, color) => `<border><left/><right/><top/><bottom style="${style}"><color rgb="FF${color}"/></bottom><diagonal/></border>`
  const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
  const sheet = 'officedocument.spreadsheetml.'
  const name = en ? 'Calculation' : 'გაანგარიშება'
  return zip({
    '[Content_Types].xml':types([['xl/workbook.xml',sheet+'sheet.main'],['xl/worksheets/sheet1.xml',sheet+'worksheet'],['xl/styles.xml',sheet+'styles'],['xl/sharedStrings.xml',sheet+'sharedStrings'],['xl/drawings/drawing1.xml','officedocument.drawing'],coreType]),
    '_rels/.rels':rootRelations('xl/workbook.xml'),
    'docProps/core.xml':core(report),
    'xl/workbook.xml':`${head}<workbook ${main}><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':relations([[office+'worksheet','worksheets/sheet1.xml'],[office+'styles','styles.xml'],[office+'sharedStrings','sharedStrings.xml']]),
    'xl/worksheets/sheet1.xml':`${head}<worksheet ${main}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="1" width="54" customWidth="1"/><col min="2" max="2" width="28" customWidth="1"/><col min="3" max="3" width="13" customWidth="1"/></cols><sheetData>${rows.join('')}</sheetData><mergeCells count="${merges.length}">${merges.map(ref => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells><pageMargins left="0.6" right="0.6" top="0.6" bottom="0.7" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/><headerFooter><oddFooter>&amp;R&amp;P / &amp;N</oddFooter></headerFooter><drawing r:id="rId1"/></worksheet>`,
    'xl/worksheets/_rels/sheet1.xml.rels':relations([[office+'drawing','../drawings/drawing1.xml']]),
    'xl/drawings/drawing1.xml':`${head}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ${drawing}><xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>${4*emu}</xdr:rowOff></xdr:from><xdr:ext cx="${LOGO[0]*emu}" cy="${LOGO[1]*emu}"/><xdr:pic>${picture('xdr',...LOGO)}</xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`,
    'xl/drawings/_rels/drawing1.xml.rels':relations([[office+'image','../media/logo.png']]),
    'xl/media/logo.png':logo,
    'xl/sharedStrings.xml':`${head}<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.map(s => `<si><t xml:space="preserve">${xml(s)}</t></si>`).join('')}</sst>`,
    'xl/styles.xml':`${head}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/><numFmt numFmtId="165" formatCode="#,##0.0"/></numFmts><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill(INK)}${fill(PALE)}</fills><borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border>${border('thin',LINE)}${border('medium',BLUE)}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${formats.length}">${formats.map(xf).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  })
}
