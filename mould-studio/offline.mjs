// Bundle the production site into one file that also works from file://.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const text=file=>readFileSync('dist/'+file,'utf8')
const asset=prefix=>'assets/'+readdirSync('dist/assets').find(f=>f.startsWith(prefix))
const embed=(file,type)=>'data:'+type+';base64,'+readFileSync('dist/'+file).toString('base64')
const wasm=asset('manifold-')
const worker=text(asset('worker-')).replaceAll('import.meta.url','self.location.href')
  .replaceAll(wasm.slice(7),'about:blank')
  .replace('locateFile:()=>','wasmBinary:Uint8Array.from(atob("'+readFileSync('dist/'+wasm).toString('base64')+'"),x=>x.charCodeAt(0)),locateFile:()=>')
const page=text('index.html')
const main=text(page.match(/src="\.\/(assets\/index-.*?\.js)"/)[1])
  .replace('./cloud-holder.stl',embed('cloud-holder.stl','application/octet-stream'))
  .replace('./lettering.woff',embed('lettering.woff','font/woff'))
  .replace(/new Worker\(new URL\(.*?import\.meta\.url\),\{type:.*?\}\)/,'new Worker(offlineWorker)')
assert(main.includes('new Worker(offlineWorker)'))
const css=text(page.match(/href="\.\/(assets\/index-.*?\.css)"/)[1])
  .replace(/url\(\.\/(.*?\.(woff2?))\)/g,(_,name,format)=>'url('+embed('assets/'+name,'font/'+format)+')')
const init='const offlineWorker=URL.createObjectURL(new Blob([Uint8Array.from(atob("'+Buffer.from(worker).toString('base64')+'"),x=>x.charCodeAt(0))],{type:"text/javascript"}));'
writeFileSync('Mouldlab.html',page.replaceAll('./mark.svg',embed('mark.svg','image/svg+xml'))
  .replace(/<link rel="stylesheet".*?>/,()=>'<style>'+css+'</style>')
  .replace(/<script type="module".*?<\/script>/,()=>'<script type="module">'+init+main.replaceAll('</script','<\\/script')+'</script>'))
