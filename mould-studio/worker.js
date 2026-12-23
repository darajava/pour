import Module from 'manifold-3d'
import url from 'manifold-3d/manifold.wasm?url'
import {generate} from './geometry.js'

self.onmessage=async({data:{input,options,font}})=>{
  try{
    const lib=await Module({locateFile:()=>url})
    lib.setup()
    const result=generate(lib,input,options,font)
    for(const [key,part] of Object.entries(result.parts)){
      if(key==='master'||key==='liner')continue
      const solid=new lib.Manifold(new lib.Mesh({...part,numProp:3}))
      if(!(solid.volume()>0)||solid.decompose().length!==1)
        throw Error('Could not form a connected '+key+'. Check the STL and try a thicker wall.')
    }
    self.postMessage(result)
  }catch(error){self.postMessage({error:error.message||'Unable to process this mesh.'})}
}
