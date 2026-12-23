import {STLLoader} from 'three/addons/loaders/STLLoader.js'
import {Vector3} from 'three'
import {parse} from 'opentype.js'

const {min,max,sqrt,cos,sin,PI}=Math
const pocket=.8,footHeight=5
const directions=Array.from({length:96},(_,i)=>[cos(i*PI/48),sin(i*PI/48)])

export function loadMaster(lib,buffer) {
  let g
  try { g=new STLLoader().parse(buffer) }
  catch { throw Error('Could not read the STL. Choose a binary or ASCII STL file.') }
  const v=g.attributes.position.array
  if(!v.length || v.length%9 || !v.every(Number.isFinite)) throw Error('Empty or invalid triangle data.')
  g.computeBoundingBox()
  const b=g.boundingBox, d=b.getSize(new Vector3()).toArray()
  g.translate(-(b.max.x+b.min.x)/2,-(b.max.y+b.min.y)/2,-b.min.z)
  const points=[],index=new Map(),faces=new Uint32Array(v.length/3)
  for(let i=0;i<v.length;i+=3){
    const key=v[i]+','+v[i+1]+','+v[i+2]
    if(!index.has(key)){index.set(key,points.length/3);points.push(v[i],v[i+1],v[i+2])}
    faces[i/3]=index.get(key)
  }
  const mesh=new lib.Mesh({vertProperties:Float32Array.from(points),triVerts:faces,numProp:3})
  let model
  try { model=new lib.Manifold(mesh) }
  catch { try{model=new lib.Manifold(mesh.merge())} catch {throw Error('Open or inconsistent mesh. Repair the STL to make one watertight solid.')} }
  if(model.volume()<0){
    for(let i=0;i<faces.length;i+=3) [faces[i],faces[i+1]]=[faces[i+1],faces[i]]
    model=new lib.Manifold(mesh.merge())
  }
  if(!(model.volume()>0) || model.decompose().length!==1)throw Error('Choose a single closed solid with consistent face orientation.')
  return {model,d}
}

// Keep the uploaded vertical axis. Rotate and recentre the actual solid so
// the preview, the recess and every export share the same split.
function orient(model,[,,h]){
  const angle=suggestedAngle(bands(model.getMesh(),h,stepSize(h)))
  const rotated=model.rotate(0,0,angle)
  const {min:a,max:b}=rotated.boundingBox()
  return {angle,body:rotated.translate(-(a[0]+b[0])/2,-(a[1]+b[1])/2,0)}
}

const stepSize=h=>max(.6,min(1.6,h/48),h/140)

function addFoot({CrossSection:C},body,[width,depth,h]){
  // Follow the flat contact patch. On a rounded heel, extend the foot
  // into a low section of the body to give it a solid connection.
  let shape=body.slice(0),join=0
  if(shape.area()<width*depth*.04){
    join=min(2,h*.2)
    shape=body.slice(join)
  }
  const pad=shape.offset(-.25,'Round',2,16).simplify(.05).decompose()
    .sort((a,b)=>b.area()-a.area())[0]
  if(!pad)throw Error('The underside is too thin for a keyed foot. Upload a solid with a wider base facing down.')
  const {min:[x0,y0],max:[x1,y1]}=pad.bounds()
  const x=(x0+x1)/2,cut=min(3.5,(x1-x0)*.2,(y1-y0)*.2)
  const front=pad.intersect(C.square([.01,y1-y0+2]).translate(x-.005,y0-1)).bounds().min[1]
  // Stop the V at the plate surface so it leaves no imprint in the casting.
  const key=C.evenOdd([[[x,front+cut],[x-2*cut,front-cut],[x+2*cut,front-cut]]]).extrude(pocket)
  const foot=pad.extrude(footHeight+join).subtract(key)
  const model=body.translate(0,0,footHeight).add(foot)
  if(model.decompose().length!==1)throw Error('Could not attach the foot. Upload the STL with the base facing down.')
  return {model,profile:foot.slice(0)}
}

// Each band bounds every triangle in it. Include edge crossings so even a
// long, sparsely triangulated face contributes at every intervening height.
function bands({vertProperties:p,triVerts:f},h,step){
  const slices=Array.from({length:Math.ceil(h/step)+1},()=>new Float64Array(96).fill(-Infinity))
  function add(j,x,y){
    const s=slices[j]
    for(let i=0;i<96;i++) s[i]=max(s[i],directions[i][0]*x+directions[i][1]*y)
  }
  for(let i=0;i<p.length;i+=3)if(p[i+2]<=h)add(Math.floor(max(0,p[i+2])/step),p[i],p[i+1])
  for(let i=0;i<f.length;i++){
    const a=3*f[i],b=3*f[i%3===2?i-2:i+1]
    if(p[b+2]<=p[a+2])continue
    for(let j=Math.floor(max(0,p[a+2])/step)+1;j*step<=min(h,p[b+2]);j++){
      const t=(j*step-p[a+2])/(p[b+2]-p[a+2])
      const x=p[a]+t*(p[b]-p[a]),y=p[a+1]+t*(p[b+1]-p[a+1])
      add(j,x,y); add(j-1,x,y)
    }
  }
  return slices
}

// Sweep a rolling clearance ball over the support planes. Extend the top
// into an open pouring rim. Limit outward draft to support upright printing.
function profiles(slices,step,h,gap,H){
  const n=Math.ceil(H/step), layers=[]
  for(let k=0;k<=n;k++){
    const z=k*H/n, s=new Float64Array(96).fill(-Infinity)
    const target=min(h,z)
    slices.forEach((sl,j)=>{
      const dz=max(0,Math.abs((j+.5)*step-target)-step)
      if(dz>gap)return
      const dr=sqrt(gap*gap-dz*dz)+.35
      for(let i=0;i<96;i++)s[i]=max(s[i],sl[i]+dr)
    })
    layers.push({z,s})
  }
  for(let k=n-1;k>=0;k--){
    const {s,z}=layers[k],next=layers[k+1]
    for(let i=0;i<96;i++)s[i]=max(s[i],next.s[i]-(next.z-z))
  }
  return openSides(layers)
}

function openSides(layers){
  // Bring both Y extrema to the split plane. The two sides can now
  // separate along +/-X without the rigid mould curling behind the liner.
  for(const {s} of layers){
    for(let i=0;i<96;i++)s[i]=max(s[i],directions[i][1]*s[24],-directions[i][1]*s[72])
  }
  return layers
}

// Keep the outside printable. Only the cavity follows the narrow foot.
// Check the underside of the shoulder in 3D so a horizontal offset alone
// cannot leave a paper-thin membrane beneath a flared or overhanging body.
function slimFoot(mesh,layers,h,gap,clearance,end){
  const step=.2
  const fine=bands(mesh,min(h,end+gap),step)
  const inner=[]
  for(let k=0;k<layers.length;k++){
    const layer=layers[k]
    if(layer.z>=end){inner.push(layer);continue}
    const next=layers[k+1],count=Math.ceil((next.z-layer.z)/.5)
    for(let n=0;n<count;n++){
      const t=n/count,z=layer.z+t*(next.z-layer.z),target=z
      const s=new Float64Array(96).fill(-Infinity)
      const j0=max(0,Math.floor((target-clearance)/step)-2)
      const j1=min(fine.length-1,Math.ceil((target+clearance)/step)+2)
      for(let j=j0;j<=j1;j++){
        const dz=max(0,Math.abs((j+.5)*step-target)-step)
        if(dz>clearance)continue
        const reach=(dz===0?gap:sqrt(clearance**2-dz**2))+.25
        for(let i=0;i<96;i++)s[i]=max(s[i],fine[j][i]+reach)
      }
      const u=max(0,min(1,2*z/end-1)),blend=u*u*(3-2*u)
      for(let i=0;i<96;i++){
        const original=layer.s[i]*(1-t)+next.s[i]*t
        // Ease back into the regular cavity. Only trim genuine excess.
        const excess=max(0,original-s[i]-.1)
        s[i]=original-excess*(1-blend)
      }
      inner.push({z,s})
    }
  }
  return openSides(inner)
}

function loft(lib,layers,extra){
  const p=[],N=192
  for(const {s,z} of layers){
    const cy=(s[24]-s[72])/2
    for(let j=0;j<N;j++){
      const x=cos(2*PI*j/N),y=sin(2*PI*j/N)
      let r=Infinity
      for(let i=0;i<96;i++){
        const [u,v]=directions[i],dot=u*x+v*y
        if(dot>1e-8)r=min(r,(s[i]+extra-cy*v)/dot)
      }
      p.push(Math.abs(x)<1e-9?0:x*r,cy+y*r,z)
    }
  }
  return joinRings(lib,p,N)
}

function joinRings(lib,p,N,radial=false){
  const f=[],end=p.length/3-N
  for(let i=0;i<end;i++){
    const j=i%N===N-1?i-N+1:i+1
    f.push(i,j,j+N,i,j+N,i+N)
  }
  if(radial){
    // The recess can be concave. Cap from the common centre of the rays.
    const bottom=p.length/3
    p.push(0,0,p[2],0,0,p.at(-1))
    for(let i=0;i<N;i++)f.push(bottom,(i+1)%N,i,bottom+1,end+i,end+(i+1)%N)
  }else{
    for(let i=1;i<N-1;i++)f.push(0,i+1,i,end,end+i,end+i+1)
  }
  return new lib.Manifold(new lib.Mesh({numProp:3,vertProperties:Float32Array.from(p),triVerts:Uint32Array.from(f)}))
}

// Trace the central void on horizontal sections. A clearance sphere around
// each wall sample limits nearby rings in 3D, including on sloping walls.
function centreInsert(lib,placed,[width,depth,h],floor,gap,H){
  const low=floor-pocket+gap+.3,top=h-pocket
  if(floor<=0 || low>top-3)return
  const frame=lib.CrossSection.square([2*width,2*depth],true)
  const N=192,rays=Array.from({length:N},(_,i)=>[cos(2*PI*i/N),sin(2*PI*i/N)])
  const clearance=gap+.25,step=max(.8,(top-low)/100)
  const layers=Array.from({length:Math.ceil((top-low)/step)},(_,i)=>({
    z:low+i*step,r:new Float64Array(N).fill(Infinity)
  }))
  function limit(x,y,z,start){
    for(let i=0;i<N;i++){
      const [u,v]=rays[i],along=x*u+y*v
      const reach=clearance**2-(x*v-y*u)**2
      if(along<0 || reach<=0)continue
      for(let k=start;k<layers.length;k++){
        const layer=layers[k],dr=reach-(layer.z-z)**2
        if(dr<=0)break
        layer.r[i]=min(layer.r[i],along-sqrt(dr))
      }
    }
  }
  let last=-1
  for(let j=-Math.ceil(clearance/step);j<layers.length;j++){
    const z=max(low-clearance,low+j*step)
    const hole=frame.subtract(placed.slice(z)).decompose().find(s=>s.windingNumber([[0,0]])[0])
    if(!hole || hole.bounds().max[0]>=width)continue
    last=j
    for(const poly of hole.simplify(.02).toPolygons()){
      let [a,b]=poly.at(-1)
      for(const [x,y] of poly){
        const n=Math.ceil(Math.hypot(x-a,y-b)/.7)
        for(let i=0;i<n;i++)limit(a+(x-a)*i/n,b+(y-b)*i/n,z,max(0,j))
        a=x;b=y
      }
    }
  }
  if(last<0 || !layers[last].r.every(Number.isFinite))return
  // Every lower ring must pass through all the rings above it on removal.
  for(let j=last-1;j>=0;j--){
    for(let i=0;i<N;i++)layers[j].r[i]=min(layers[j].r[i],layers[j+1].r[i])
  }
  const rings=layers.slice(0,last+1).filter(({r})=>min(...r)>=5)
  if(!rings.length || rings[0].z>top-3)return
  const p=[]
  rings.push({z:H+4,r:rings.at(-1).r})
  for(const {z,r} of rings){
    for(let i=0;i<N;i++)p.push(rays[i][0]*r[i],rays[i][1]*r[i],z)
  }
  const plug=joinRings(lib,p,N,true).simplify(.025)
  // Check against the original triangles, including features between slices.
  if(plug.minGap(placed,gap)<gap)return
  return plug
}

function inspect({vertProperties:p,triVerts:f}){
  let area=0,floor=0
  for(let i=0;i<f.length;i+=3){
    const a=3*f[i],b=3*f[i+1],c=3*f[i+2],x=p[a],y=p[a+1],z=p[a+2]
    const u=p[b]-x,v=p[b+1]-y,w=p[b+2]-z,r=p[c]-x,s=p[c+1]-y,t=p[c+2]-z
    const cross=u*s-v*r,L=Math.hypot(v*t-w*s,w*r-u*t,cross)
    if(max(z,p[b+2],p[c+2])>=.01 && cross<-.025*L)area-=cross/2
    if(Math.abs(cross)>1e-10){
      const U=(y*r-x*s)/cross,V=(v*x-u*y)/cross
      if(U>=-1e-6&&V>=-1e-6&&U+V<=1.000001)floor=max(floor,z+U*w+V*t)
    }
  }
  return {area,floor}
}

function lettering(lib,fontData,lines,limit){
  const font=parse(fontData)
  const size=min(6,limit/(.6*max(...lines.map(s=>s.length))))
  const polys=[]
  for(let j=0;j<2;j++){
    const line=lines[j],x=-font.getAdvanceWidth(line,size)/2
    let poly=[]
    for(const c of font.getPath(line,x,0,size).commands){
      const y=-c.y+(j===0?.23:-1.0)*size
      if(c.type==='M'||c.type==='L')poly.push([c.x,y])
      if(c.type==='Q'){
        const [a,b]=poly.at(-1)
        for(let i=1;i<=4;i++){
          const t=i/4,q=1-t
          poly.push([q*q*a+2*q*t*c.x1+t*t*c.x,q*q*b+2*q*t*(-c.y1+(j===0?.23:-1)*size)+t*t*y])
        }
      }
      if(c.type==='Z'){polys.push(poly);poly=[]}
    }
  }
  return lib.CrossSection.evenOdd(polys).extrude(.95)
}

// Compare 12 split directions using the support planes already calculated.
// A good split needs little widening to reach both extreme seam points.
function suggestedAngle(slices){
  let best=Infinity,angle=0
  for(let m=0;m<48;m+=4){
    let score=0
    const at=(s,i)=>s[(i+96-m)%96]
    const cx=(max(...slices.map(s=>at(s,0)))-max(...slices.map(s=>at(s,48))))/2
    for(const s of slices){
      if(!Number.isFinite(s[0]))continue
      for(let i=0;i<96;i++){
        const [u,v]=directions[i]
        const extension=cx*u+max(v*at(s,24),-v*at(s,72))-at(s,i)
        score+=max(0,extension)**2
      }
    }
    if(score<best-1e-5){best=score;angle=m*3.75}
  }
  return angle
}

// Recessed marks stay clear of clips, sealing faces and the silicone.
function alignmentMarks({Manifold:M,CrossSection:C},edge,wing,H){
  const star=C.evenOdd([Array.from({length:10},(_,i)=>{
    const r=i%2?1.65:3.6,a=i*PI/5
    return [r*sin(a),r*cos(a)]
  })])
  const moon=C.circle(3.35,48).subtract(C.circle(3,48).translate(1.65,.85))
  const marks=[star,moon].map((s,i)=>[s.extrude(.8),i?1:-1])
  const distance=edge-17.5
  const top=(x,z)=>M.union(marks.map(([m,side])=>m.translate(x,side*distance,z-.6)))
  const wall=M.union(marks.map(([m,side])=>m.rotate(90,0,90).translate(wing-.6,side*distance,H/2)))
  return {distance,plate:top(12,0),core:top(0,H+4),right:wall,left:wall.mirror([1,0,0])}
}

export function generate(lib,source,options,fontData){
  const {gap,wall,engrave,insert}=options
  const {Manifold:M,CrossSection:C}=lib
  const input=loadMaster(lib,source)
  if(min(...input.d)<2 || max(...input.d)>1000)throw Error('Check scale. Each dimension must be between 2 and 1,000 mm.')
  const {body,angle}=orient(input.model,input.d)
  const {min:a,max:b}=body.boundingBox()
  const size=b.map((v,i)=>v-a[i])
  const {model,profile}=addFoot(lib,body,size)
  const d=[size[0],size[1],size[2]+footHeight]
  const placed=model.translate(0,0,-pocket)
  const [width,depth]=d,h=Math.fround(d[2]-pocket),mesh=placed.getMesh(),{area,floor}=inspect(body.getMesh())
  function data(solid){
    const {vertProperties,triVerts}=solid.getMesh()
    return {vertProperties,triVerts}
  }
  const info={d,angle,wall,gap,base:profile.area(),release:area>max(.25,width*depth*.0001),area}
  const box=(x,y,z,X,Y,Z)=>M.cube([X-x,Y-y,Z-z]).translate(x,y,z)
  const step=stepSize(h)
  const slices=bands(mesh,h,step)
  const H=h+gap+.35
  const layers=profiles(slices,step,h,gap,H)
  const outside=loft(lib,layers,wall+.12)
  const slimEnd=footHeight-pocket+min(size[2]*.35,3.5*gap)
  const canSlim=area>.25 && h>gap*2 && slices.some((s,j)=>
    j*step<slimEnd && s.some((d,i)=>d>slices[0][i]+1))
  const slim=options.slim!==false && canSlim
  const clearance=min(gap,max(5,gap*.75))
  const cavity=loft(lib,slim?slimFoot(mesh,layers,h,gap,clearance,slimEnd):layers,0)
  info.canSlim=canSlim
  info.footClearance=slim?clearance:null
  const wing=3.4,edge=depth/2+gap+wall+(engrave?(H<36?62:34):28)
  const marks=alignmentMarks(lib,edge,wing,H)
  const bounds=outside.boundingBox(),R=max(-bounds.min[0],bounds.max[0])+4
  const blank=outside.add(box(-wing,-edge,0,wing,edge,H))
  const cast=placed.trimByPlane([0,0,1],0)
  const concrete=volume(cast)
  let liner=cavity.subtract(placed)
  if(Math.abs(cavity.volume()-liner.volume()-cast.volume())>.1)throw Error('Shell clearance check failed. Check the STL and try a larger silicone thickness.')
  const plug=centreInsert(lib,placed,d,floor>0?floor+footHeight:0,gap,H)
  const canInsert=!!plug,core=canInsert&&insert
  const boundsPlug=plug?.boundingBox()
  const insertSize=boundsPlug?.max.slice(0,2).map((v,i)=>v-boundsPlug.min[i])
  const parts={master:data(placed)}
  if(core){
    liner=liner.subtract(plug)
    const bridge=box(-R,-wing*2,H,R,wing*2,H+4).add(box(-wing*2,-edge-3,H,wing*2,edge+3,H+4))
    const stop=box(-wing*2,-edge-3,H-4,wing*2,-edge-.25,H+4)
    const tab=box(wing+.32,-edge-.5,H-4,wing*2,-edge+2,H+4)
    const guide=M.union([stop,tab,tab.mirror([1,0,0])])
    const guides=[guide,guide.mirror([0,1,0])]
    parts.core=data(M.union([plug,bridge,...guides]).subtract(marks.core))
  }
  const silicone=volume(liner)
  parts.liner=data(liner)
  // Two 8 mm clips and their recesses need 9 mm between centres.
  const count=H<29?1:max(2,Math.ceil(H/56))
  const clipZ=Array.from({length:count},(_,i)=>count===1?H/2:10+i*(H-20)/(count-1))
  const clipW=min(8,H*.66)
  const cutters=[]
  for(const z of clipZ)for(const y of [-edge+8,edge-8]){
    cutters.push(box(wing-.9,y-2.6,z-clipW*.55,wing+.1,y+2.6,z+clipW*.55))
  }
  const shell=blank.subtract(cavity)
  const slots=M.union(cutters)
  let right=shell.trimByPlane([1,0,0],0).subtract(slots).subtract(marks.right)
  const left=shell.trimByPlane([-1,0,0],0).subtract(slots.mirror([1,0,0])).subtract(marks.left)
  if(engrave){
    const lines=['SIL '+silicone+' mL','CON '+concrete+' mL']
    let mark
    if(H>=36){
      mark=lettering(lib,fontData,lines,H-5).rotate(0,-90,0).rotate(0,0,180)
        .translate(wing-.64,-edge+27.5,H/2)
    }else{
      // On very short pieces the lettering runs horizontally on a wider tab.
      mark=lettering(lib,fontData,lines,min(36,(H-2)*3)).rotate(90,0,90).translate(wing-.64,-edge+41,H/2)
    }
    right=right.subtract(mark)
  }
  parts.right=data(right);parts.left=data(left)
  const jaw=[[0,5.6],[13,5.6],[13,4.35],[11.3,3.55],[9.6,3.55],[9,2.85],[7,2.85],[6.4,3.55],[0,3.55]]
  const poly=[[-2.8,-5.6],...jaw.slice(1).map(([a,b])=>[a,-b]),...jaw.slice().reverse(),[-2.8,5.6]]
  const clip=C.evenOdd([poly]).extrude(clipW).rotate(0,0,90)
  parts.clip=data(clip)
  const seat=profile.offset(.2,'Round',2,16).extrude(pocket+.1).translate(0,0,-pocket)
  const lipHeight=min(2,H*.12)
  const footprint=blank.trimByPlane([0,0,-1],-lipHeight).project().simplify(.03)
  const tabs=C.square([34,2*(edge-12)],true)
  const outline=C.hull([footprint.offset(3.2,'Round',2,24),tabs])
  const plate=outline.extrude(3.5).translate(0,0,-3.5).subtract(seat).subtract(marks.plate)
  const lip=footprint.offset(2.5,'Round',2,24).subtract(footprint.offset(.36,'Round',2,24)).extrude(lipHeight)
  parts.plate=data(plate.add(lip))
  return {...info,parts,edge,H,markY:marks.distance,clipZ,clips:2*count,concrete,silicone,canInsert,core,insertSize,R}
}

function volume(solid){
  const ml=solid.volume()/1000
  return ml<10?Number(ml.toFixed(2)):Math.round(ml)
}
