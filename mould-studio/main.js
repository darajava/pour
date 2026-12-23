import './style.css'
import {createIcons,Box,Layers3,Slice,FlipVertical2,CircleHelp,Upload,Maximize,Plus,Minus,Scan,RotateCcw,TriangleAlert,ChevronRight,Droplet,Cuboid,Download,X,CheckCircle2} from 'lucide'
import {preview} from './viewer.js'
import {printSet,masterSTL} from './files.js'
import {bambuProject} from './bambu.js'

const $=id=>document.getElementById(id)
const dimensions=size=>size.map(n=>+n.toFixed(1)).join(' × ')+' mm'
const icons={Box,Layers3,Slice,FlipVertical2,CircleHelp,Upload,Maximize,Plus,Minus,Scan,RotateCcw,TriangleAlert,ChevronRight,Droplet,Cuboid,Download,X,CheckCircle2}
createIcons({icons})
const dialog=document.querySelector('dialog')
function modal(title,content){
  $('modalTitle').textContent=title
  $('modalContent').innerHTML=content
  dialog.showModal()
}
$('close').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
async function binary(url){
  if(url.startsWith('data:')){
    const bytes=atob(url.slice(url.indexOf(',')+1))
    return Uint8Array.from(bytes,c=>c.charCodeAt(0)).buffer
  }
  const response=await fetch(url)
  if(!response.ok)throw Error('Could not load '+url)
  return response.arrayBuffer()
}
let preferSlim=true
let input,filename='Cloud holder.stl',result,worker,timer,font,requestId=0,current='exploded',pull=false
let viewer
try{viewer=preview($('canvas'))}
catch(error){
  status('3D preview unavailable. '+error.message)
  throw error
}
const state=()=>({gap:+$('gap').value,wall:+$('wall').value,engrave:$('engrave').checked,slim:preferSlim,insert:$('insert').checked})
function status(text){
  $('status').hidden=!text
  $('status').textContent=text
}
function mode(name){
  current=name;pull=false
  viewer.mode(name)
  document.querySelectorAll('[data-view]').forEach(b=>{
    b.classList.toggle('selected',b.dataset.view===name)
    b.setAttribute('aria-pressed',b.dataset.view===name)
  })
  status()
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>mode(b.dataset.view))
$('fit').onclick=()=>viewer.fit()
$('plus').onclick=()=>viewer.zoom(1.2)
$('minus').onclick=()=>viewer.zoom(1/1.2)
$('expand').onclick=()=>document.body.classList.toggle('wide')
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open){
  document.body.classList.remove('wide');mode(current)
}})
function tint(el){el.style.setProperty('--pos',(el.value-el.min)*100/(el.max-el.min)+'%')}
$('cut').oninput=e=>{tint(e.target);viewer.cut(e.target.value/100)}
tint($('cut'))
function build(reset=false,delay=0){
  if(!input)return
  const id=++requestId
  clearTimeout(timer);worker?.terminate()
  $('masterStl').disabled=$('project').disabled=$('download').disabled=$('warning').disabled=true
  $('filecount').textContent='Checking printable parts…'
  status('Building mould…')
  timer=setTimeout(async()=>{
    try{
      font??=await binary('./lettering.woff')
      if(id!==requestId)return
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
    }catch(error){
      if(id===requestId)failure(error.message)
      return
    }
    worker.onmessage=({data})=>{
      if(id!==requestId)return
      worker.terminate()
      if(data.error)return failure(data.error)
      result=data
      $('canvas').style.visibility='visible'
      $('name').textContent=filename
      $('dimensions').textContent=dimensions(data.d)
      try{
        viewer.show(data,reset)
        if(!reset&&pull)mode(current)
        status()
      }catch(error){
        status('Preview unavailable. '+error.message)
      }
      $('masterStl').disabled=$('project').disabled=$('download').disabled=false
      $('silicone').textContent=data.silicone??'—';$('concrete').textContent=data.concrete??'—'
      $('slim').disabled=!data.canSlim
      $('slim').checked=!!data.footClearance
      $('footDetail').textContent=data.footClearance?data.footClearance+' mm under flare':''
      $('insert').disabled=!data.canInsert
      $('insert').checked=!!data.core
      $('insertDetail').textContent=data.core?dimensions(data.insertSize):''
      $('filecount').textContent='Bambu Lab A1  ·  0.4 mm nozzle  ·  PLA'
      const warn=$('warning')
      warn.disabled=false
      const ok=!data.release
      warn.classList.toggle('good',ok)
      warn.innerHTML='<i data-lucide="'+(ok?'check-circle-2':'triangle-alert')+'"></i><span>'+(data.release?'Undercuts detected':'No major undercuts')+'</span><i data-lucide="chevron-right"></i>'
      createIcons({icons})
    }
    worker.onerror=e=>{if(id===requestId)failure(e.message||'Unable to load the geometry engine.')}
    worker.postMessage({input,options:state(),font})
  },delay)
}
function failure(message){
  $('name').textContent=filename
  $('dimensions').textContent='Generation failed'
  $('canvas').style.visibility='hidden'
  status('Could not generate this setup')
  $('filecount').textContent='Export unavailable'
  $('silicone').textContent=$('concrete').textContent='—'
  modal('Check the model','<p id="reason"></p><button id="example">Restore Cloud example</button>')
  $('reason').textContent=message
  $('example').onclick=example
}
function number(input){
  input.value=Math.min(+input.max,Math.max(+input.min,Math.round((+input.value||0)/input.step)*input.step))
}
for(const k of ['gap','wall']){
  const range=$(k),val=$(k+'Val')
  range.oninput=()=>{val.value=range.value;tint(range);build(false,280)}
  val.onchange=()=>{number(val);range.value=val.value;range.oninput()}
}
$('slim').onchange=()=>{preferSlim=$('slim').checked;build()}
$('insert').onchange=$('engrave').onchange=()=>build()
function defaults(){
  for(const name of ['gap','wall','gapVal','wallVal','cut'])$(name).value=$(name).defaultValue
  for(const k of ['gap','wall','cut'])tint($(k))
  viewer.cut(.5)
  preferSlim=true;$('insert').checked=false;$('engrave').checked=true;$('includeMaster').checked=true
  mode(current);build(true)
}
$('reset').onclick=defaults
async function example(){
  dialog.close()
  const id=++requestId
  try{
    const sample=await binary('./cloud-holder.stl')
    if(id!==requestId)return
    input=sample
    filename='Cloud holder.stl';defaults()
  }catch(error){
    if(id===requestId)failure(error.message)
  }
}
async function load(file){
  if(!file)return
  if(!/\.stl$/i.test(file.name)||file.size>100*1024*1024)return modal('Choose an STL','<p>Select a watertight STL file up to 100 MB, in millimetres.</p>')
  const id=++requestId,bytes=await file.arrayBuffer()
  if(id!==requestId)return
  input=bytes;filename=file.name
  $('name').textContent=filename;$('dimensions').textContent='Checking STL…'
  $('file').value='';defaults()
}
$('upload').onclick=()=>$('file').click()
$('file').onchange=e=>load(e.target.files[0])
window.addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('drag')})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drag')})
window.addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drag');load(e.dataTransfer.files[0])})
function download(bytes,suffix,type){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([bytes],{type}))
  a.download=filename.replace(/\.stl$/i,'')+suffix
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('masterStl').onclick=()=>download(masterSTL(result),'-master.stl','model/stl')
$('download').onclick=()=>download(printSet(result,filename),'-mould.zip','application/zip')
$('project').onclick=()=>{
  try{download(bambuProject(result,$('includeMaster').checked),'-mould-A1-PLA.3mf','model/3mf')}
  catch(error){
    modal('3MF export unavailable','<p id="projectError"></p>')
    $('projectError').textContent=error.message
  }
}
$('help').onclick=()=>{
  modal('How it works',`<p><strong>1. Choose your master.</strong> Upload one watertight STL in millimetres. It stays in your browser. Upload it upright with the underside facing down. Mouldlab compares 12 split directions automatically and adds a keyed 5 mm foot. Use the finished design if you already have a copy with a foot.</p>
  <p><strong>2. Check the fit.</strong> Drag to orbit, scroll to zoom, and click the colour keys to hide parts. Section reveals the silicone. The shell follows rounded horizontal envelopes, bridging recesses so it can open sideways. Use Casting to inspect the inverted opening.</p>
  <p><strong>3. Print and pour upright.</strong> Print the new master with its foot. The STL ZIP and the default 3MF both include it. Open the 3MF as a project in Bambu Studio. It includes the required copies, using Generic PLA on a textured PEI plate, 0.20 mm layers, four walls and 15% gyroid infill. Check overhangs before slicing. Try a single clip before printing the rest. The STL ZIP includes the assembly guide. Point the notch at the star and glue the foot into its matching seat. Match stars at one end and crescents at the other on the plate, both shell halves and the insert. Clip the shell shut, secure the plate and seal the seams. Leak test first. Pour silicone up to the rim.</p>
  <p><strong>4. Turn over to cast.</strong> After curing, remove the plate, shell and master. Reassemble the liner and shell, flip onto a level board and pour through the exposed foot.</p>
  <p>Volumes are net estimates for mixed materials. Allow extra for waste. Check print fit, venting and release on a trial pour.</p>
  <button id="example">Load Cloud example</button>`)
  $('example').onclick=example
}
$('aboutFoot').onclick=()=>{
  modal('Keyed foot','<p>The V notch sits entirely inside the 0.8 mm plate recess. The other 4.2 mm of the foot stays smooth for casting. Save STL downloads just the master with its 5 mm foot. Your original file stays unchanged.</p><p>Point the notch towards the star. Dry-fit the foot, then glue and seal it. Match the stars on the plate, both shell halves and the centre insert. The crescents line up at the opposite end.</p>')
}
$('aboutSlim').onclick=()=>{
  modal('Slim liner','<p>The printed wall thickens inward around the foot, leaving less silicone to fold back when you start peeling. The master, base plate and casting shape stay the same.</p><p>'+(result?.canSlim?'The lip follows your silicone setting. Beneath the flare the gap can narrow to around '+Math.min(result.gap,Math.max(5,result.gap*.75))+' mm. This is a target. Check the transition in Section view. Switch this off to keep more silicone under the flare.':'The liner around this base cannot be reduced further.')+'</p><p>Remove both halves and any centre insert before peeling. A deep undercut may still need a release cut.</p>')
}
$('aboutInsert').onclick=()=>{
  modal('Centre insert','<p>The insert follows the inside walls of your STL, leaving space for the selected silicone thickness. It stays narrow below tight spots so you can pull it straight out.</p><p>'+(result?.canInsert?'The plug measures up to '+dimensions(result.insertSize)+' across. Check the fit in Section view. Secure the crossbar on the rim for the silicone pour. Remove it before peeling the liner and match its star and crescent to the shell again before casting.':'There is no room for a removable insert at these settings. Check that the recess faces up and try a smaller silicone thickness.')+'</p>')
}
$('warning').onclick=()=>{
  modal(result.release?'Undercuts detected':'Release check',`<p>${result.release?'Some surfaces face down above the base. They can catch on a straight pull through the foot. A flexible liner may peel off, or it may need a parting cut.':'No significant downward-facing areas were found above the base.'}</p>
  <p><strong>Red</strong> marks reverse slopes. <strong>Amber</strong> marks walls nearly parallel to the pull. <strong>Green</strong> marks the other surfaces.</p>
  <p>This check considers the upright master. It cannot predict silicone stretch, trapped air or damage during demoulding. It never blocks export.</p>
  <button id="inspect">${pull?'Return to mould':'Show release map'}</button>`)
  $('inspect').onclick=()=>{
    dialog.close()
    if(pull)mode(current)
    else{pull=true;viewer.mode('pull');status('Release map · Select a view to return');$('canvas').scrollIntoView({block:'nearest'})}
  }
}
example()
