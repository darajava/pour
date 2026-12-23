import Module from 'manifold-3d'
import fs from 'node:fs'
import {unzipSync} from 'fflate'
import {generate,loadMaster} from './geometry.js'
import {bambuProject} from './bambu.js'
import {stl,printSet,masterSTL} from './files.js'
import {softwareRenderer} from './software.js'
import {BoxGeometry,Mesh,MeshBasicMaterial,OrthographicCamera,Plane,Vector3} from 'three'
import assert from 'node:assert/strict'

// Exercise the WebGL-free path with an in-memory canvas.
{
 const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:image=>ctx.image=image}
 const renderer=softwareRenderer({style:{},getContext:type=>type==='2d'?ctx:null})
 const camera=new OrthographicCamera(-2,2,2,-2,.1,10)
 camera.up.set(0,0,1);camera.position.y=-5;camera.lookAt(0,0,0)
 const mesh=new Mesh(new BoxGeometry(2,2,2).toNonIndexed(),new MeshBasicMaterial({color:0xff0000}))
 renderer.setSize(16,16)
 function centre(planes){
   mesh.material.clippingPlanes=planes
   renderer.render(camera,[{mesh}])
   const offset=(16*32+16)*4
   return Array.from(ctx.image.data.slice(offset,offset+4))
 }
 assert(centre([])[0]>0)
 const cut=new Plane(new Vector3(0,1,0),0)
 assert.deepEqual(centre([cut]),[255,0,0,255])
 cut.constant=-2
 assert.deepEqual(centre([cut]),[0,0,0,0])
}
const lib=await Module();lib.setup()
const buf=path=>Uint8Array.from(fs.readFileSync(path)).buffer
const font=buf('public/lettering.woff')
const options={gap:6.5,wall:3,engrave:true,insert:true}
const M=lib.Manifold
const cube=M.cube([45,50,60])
const tests=[['Cloud',buf('public/cloud-holder.stl')],['cube',stl(cube.getMesh()).buffer],['short',stl(M.cylinder(16,10,10,60).getMesh()).buffer],['vase',stl(M.cylinder(90,20,40,64).getMesh()).buffer]]
const block=M.cube([80,60,55]).translate(-40,-30,0)
const oval=M.cylinder(51,15,23,96).scale([1.37,1,1]).translate(-1,1,5)
const neck=M.cylinder(41,24,24,96).translate(0,0,5).add(M.cylinder(20,16,16,96).translate(0,0,44))
for(const [name,recess] of [['oval',oval],['neck',neck]])tests.push([name,stl(block.subtract(recess).getMesh()).buffer])
tests.push(['rounded',stl(M.sphere(18,64).getMesh()).buffer])
if(process.argv[2])tests.splice(0,tests.length,['custom',buf(process.argv[2])])
for(const [name,input] of tests){
 console.time(name)
 const res=generate(lib,input,name==='short'?{...options,engrave:false}:options,font)
 assert(Math.abs(res.d[2]-loadMaster(lib,input).d[2]-5)<.001)
 console.log(name,res.silicone,res.concrete,res.insertSize,res.release,res.d)
 const parts={}
 for(const [key,part] of Object.entries(res.parts)){
   const solid=new M(new lib.Mesh({...part,numProp:3}))
   parts[key]=solid
   assert(solid.volume()>0 && solid.decompose().length===1)
 }
 const {plate,master,left,right,clip,core}=parts
 assert(Math.abs(master.boundingBox().min[2]+.8)<.001)
 // The notch must stop exactly at the plate, including in the printable STL.
 function checkFoot(solid,plateZ){
   const top=solid.slice(plateZ+4.19)
   const inside=solid.slice(plateZ-.01)
   assert(top.area()-inside.area()>.01,'Missing notch inside the seat')
   assert(top.subtract(solid.slice(plateZ+.01)).area()<.001,'Notch extends into the casting')
 }
 checkFoot(master,0)
 // The keyed recess must reject a backwards master even on symmetric bases.
 if(['cube','short','rounded'].includes(name)){
   assert(master.rotate(0,0,180).intersect(plate).volume()>2)
   assert(master.translate(0,0,-.05).intersect(plate).volume()>1)
 }
 // Probe the star centre and the crescent's uncut centre and recessed arc.
 const {edge,H}=res
 function marks(solid,point){
   const probes=[point(-1,0),point(1,0),point(1,-2.6)]
   assert.deepEqual([...solid.windingNumber(probes)],[0,1,0])
 }
 marks(plate,(side,u)=>[12+u,side*(edge-17.5),-.3])
 if(core)marks(core,(side,u)=>[u,side*(edge-17.5),H+3.7])
 for(const [half,x] of [[left,-3.1],[right,3.1]])marks(half,(side,u)=>[x,side*(edge-17.5)+u,H/2])
 if(core)assert(core.minGap(master,options.gap+.1)>=options.gap)
 if(name==='oval'){
   const low=core.slice(18).bounds(),high=core.slice(58).bounds()
   assert(low.max[0]-low.min[0]>low.max[1]-low.min[1]+8)
   assert(Math.abs((low.max[0]+low.min[0])/2+1)<.1)
   assert(high.max[0]>low.max[0]+7 && high.max[1]>low.max[1]+5)
   const without=generate(lib,input,{...options,insert:false},font)
   assert(without.canInsert && !without.parts.core)
   assert(without.silicone>res.silicone && without.concrete===res.concrete)
 }
 if(name==='neck'){
   for(const z of [18,40,54])assert(Math.abs(core.slice(z).bounds().max[0]-(16-options.gap-.25))<.1)
 }
 if(name==='Cloud'){
   assert(core)
   assert.equal(res.angle,75)
   const standard=generate(lib,input,{...options,slim:false,angle:15},font)
   assert.equal(standard.angle,res.angle)
   assert.equal(res.footClearance,5)
   assert.equal(standard.footClearance,null)
   assert.equal(res.concrete,standard.concrete)
   assert(res.silicone<=standard.silicone-18)
   assert.deepEqual(res.parts.plate,standard.parts.plate)
   const liner=parts.liner,old=new M(new lib.Mesh({...standard.parts.liner,numProp:3}))
   for(const z of [.01,3,5,15,30]){
     const a=master.slice(z).bounds(),b=liner.slice(z).bounds(),c=old.slice(z).bounds()
     for(const i of [0,1]){
       if(z<=5){
         assert(b.max[i]-a.max[i]<7 && a.min[i]-b.min[i]<7)
         assert(b.max[i]-a.max[i]>=6.5 && a.min[i]-b.min[i]>=6.5)
       }
       if(z===15)assert(b.max[i]<c.max[i]-3 && b.min[i]>c.min[i]+3)
       if(z===30)assert(Math.abs(b.max[i]-c.max[i])<.001)
     }
   }
   for(const [half,sign] of [[left,-1],[right,1]]){
     assert(half.minGap(master,5.1)>=5)
     for(const dx of [.5,6,30])assert(half.translate(sign*dx,0,0).intersect(liner).volume()<.001)
   }
 }
 if(name==='cube'||name==='short'){
   assert.equal(res.canSlim,false)
   assert.equal(res.canInsert,false)
 }
 const pairs=[[plate,left],[plate,right],[plate,master],[left,right]]
 if(core)pairs.push([master,core],[core,left],[core,right])
 let previous
 for(const z of res.clipZ){
   const placed=clip.translate(0,-res.edge,z-clip.boundingBox().max[2]/2)
   for(const part of [plate,left,right])pairs.push([placed,part])
   if(previous)pairs.push([placed,previous])
   if(core)pairs.push([placed,core])
   previous=placed
 }
 for(const [a,b] of pairs){
   const overlap=a.intersect(b).volume()
   assert(overlap<.001,'part overlap '+overlap+' mm³')
 }
 const project=bambuProject(res)
 const files=unzipSync(project)
 const settings=JSON.parse(new TextDecoder().decode(files['Metadata/project_settings.config']))
 assert.equal(settings.printer_model,'Bambu Lab A1')
 assert.deepEqual(settings.filament_type,['PLA'])
 const modelXML=new TextDecoder().decode(files['3D/3dmodel.model'])
 assert.equal(modelXML.match(/<item /g).length,4+res.clips+Number(res.core))
 assert.equal(modelXML.match(/<mesh>/g).length,4+res.clips+Number(res.core))
 assert(modelXML.includes('name="Master"'))
 if(name==='oval'||name==='custom'){
   if(name==='oval')assert(!new TextDecoder().decode(unzipSync(bambuProject(res,false))['3D/3dmodel.model']).includes('name="Master"'))
   const withMaster=files
   const xml=new TextDecoder().decode(withMaster['3D/3dmodel.model'])
   const config=new TextDecoder().decode(withMaster['Metadata/model_settings.config'])
   assert.equal(xml.match(/<item /g).length,4+res.clips+Number(res.core))
   assert(config.includes('key="name" value="Master"'))
   const mesh=xml.split('name="Master"><mesh>')[1].split('</mesh>')[0]
   assert.equal(mesh.match(/<triangle /g).length,res.parts.master.triVerts.length/3)
   const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
   for(const vertex of mesh.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)){
     for(let i=0;i<3;i++){
       min[i]=Math.min(min[i],+vertex[i+1])
       max[i]=Math.max(max[i],+vertex[i+1])
     }
   }
   assert.deepEqual(min,[0,0,0])
   max.forEach((v,i)=>assert(Math.abs(v-res.d[i])<.001))
 }
 const zip=printSet(res,process.argv[2]?.split('/').pop()||name)
 const archive=unzipSync(zip)
 assert.deepEqual(archive['master.stl'],masterSTL(res))
 assert.match(new TextDecoder().decode(archive['Assembly.txt']),/star to star and crescent to crescent/)
 for(const [key,file] of Object.entries(archive)){
   if(!key.endsWith('.stl'))continue
   try{
   const {model}=loadMaster(lib,file.buffer.slice(file.byteOffset,file.byteOffset+file.length))
   assert(model.volume()>0)
   if(key==='master.stl')checkFoot(model,.8)
   }catch(e){throw Error('reimport failed '+key+': '+e)}
 }
 if(name!=='custom')assert.equal(res.release,['Cloud','vase','neck','rounded'].includes(name))
 if(name==='custom'&&process.argv[3])fs.writeFileSync(process.argv[3],process.argv[3].endsWith('.3mf')?project:zip)
 console.timeEnd(name)
}
