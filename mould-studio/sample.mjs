import Module from 'manifold-3d'
import fs from 'node:fs'
import {STLLoader} from 'three/addons/loaders/STLLoader.js'
import {stl} from './files.js'
const lib=await Module();lib.setup()
const buf=fs.readFileSync('../master/cloud-holder-off-circle.stl')
const pos=new STLLoader().parse(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length)).attributes.position.array
const mesh=new lib.Mesh({numProp:3,vertProperties:pos,triVerts:Uint32Array.from({length:pos.length/3},(_,i)=>i)})
const merged=mesh.merge();console.log(merged.mergeFromVert?.length)
const m=new lib.Manifold(merged)
console.log(m.status(),m.volume(),m.numTri())
const small=m.simplify(.035).trimByPlane([0,0,1],.05)
console.log(small.numTri(),small.volume())
fs.writeFileSync('public/cloud-holder.stl',stl(small.getMesh()))
