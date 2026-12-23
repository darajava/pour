import {zipSync,strToU8} from 'fflate'

export function stl({vertProperties:p,triVerts:f}){
  const data=new Uint8Array(84+50*f.length/3), view=new DataView(data.buffer)
  view.setUint32(80,f.length/3,true)
  let k=84
  for(let i=0;i<f.length;i+=3){
    const a=3*f[i], b=3*f[i+1], c=3*f[i+2]
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
    const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u,L=Math.hypot(X,Y,Z)||1
    for(const n of [X/L,Y/L,Z/L,p[a],p[a+1],p[a+2],p[b],p[b+1],p[b+2],p[c],p[c+1],p[c+2]]){
      view.setFloat32(k,n,true);k+=4
    }
    k+=2
  }
  return data
}

function printable(key,part){
  const p=part.vertProperties.slice()
  const min=[Infinity,Infinity,Infinity]
  for(let i=0;i<p.length;i+=3){
    if(key==='core') {p[i+2]*=-1;p[i]*=-1}
    for(let j=0;j<3;j++) min[j]=Math.min(min[j],p[i+j])
  }
  for(let i=0;i<p.length;i++) p[i]-=min[i%3]
  return {...part,vertProperties:p}
}

export function* printParts(result,includeMaster=true){
  const keys=['left','right','plate','clip','core']
  if(includeMaster)keys.push('master')
  for(const key of keys){
    if(result.parts[key])yield [key,printable(key,result.parts[key])]
  }
}

export function masterSTL(result){
  return stl(printable('master',result.parts.master))
}

export function printSet(result,name){
  const {clips,concrete,silicone,core,angle,gap,wall,release}=result
  const files={}
  for(const [key,part] of printParts(result)){
    files[key+(key==='clip'?'-print-'+clips:'')+'.stl']=stl(part)
  }
  files['Assembly.txt']=strToU8(`Mouldlab  /  ${name}
Units in millimetres. Print at 100%. Use master.stl with its added 5 mm keyed foot.
Silicone cavity  ${silicone} mL    Concrete casting  ${concrete} mL
Allow extra for residue and spillage. Volumes refer to mixed materials.
Silicone target  ${gap} mm    Shell target  ${wall} mm    Split rotation  ${angle}°
${result.footClearance?'Slim liner enabled. Silicone target under the flare is '+result.footClearance+' mm.':'Standard liner.'}
${release?'Undercuts detected. Check the release path and plan for a flexible liner or a controlled parting cut.':'No major vertical undercuts detected. Still check the release path.'}

1. Print one of each part except the clip. Print ${clips} clips in a resilient material such as PETG. Check one clip before printing the rest. Inspect overhangs in your slicer.
2. Dry-fit the master with the V notch facing the star on the plate. Glue the foot into the matching 0.8 mm recess and seal under it. Keep the seal outside the casting detail.
3. Match both shell halves to the plate, star to star and crescent to crescent. Seat them inside the collar. Slide clips over the outer edges of both flanges at each pair of dimples. Secure the shell to the plate with removable tape or clamps. Seal all seams. Leak test, dry fully and test silicone compatibility on a scrap.
4. ${core?'Line up the star and crescent on the insert with the matching marks on the shell. Secure it on top. Fill through the cutouts up to the underside of the crossbar.':'Pour into the open top, including recesses, up to the brim.'} Fill slowly and vent high points. Follow material cure instructions.
5. ${core?'Withdraw the core first. ':''}Release the plate, remove clips, slide the halves apart and carefully peel off the silicone. Plan a keyed slit if needed.
6. Reseat the liner and clip the shell together. ${core?'Match the insert symbols to the shell again and secure it. ':''}Invert onto a level board with the foot opening facing up. Leave the locating plate off. Check support and stability. Pour concrete, allow to cure, then reopen and peel to demould.
`)
  return zipSync(files,{level:1})
}
