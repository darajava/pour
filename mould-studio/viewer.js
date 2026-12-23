import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js'
import {softwareRenderer} from './software.js'

const colors={master:'#f2ae79',shell:'#a79af4',plate:'#cbcddd',core:'#8d94bf',clip:'#6742da',liner:'#60d2bd'}
const axis=document.getElementById('axis')
const labels=['X','Y','Z'],inks=['#d15d68','#4ca37e','#6575dd']
const shadowMap=()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  const grad=ctx.createRadialGradient(128,128,0,128,128,128)
  grad.addColorStop(0,'rgba(41,32,72,0.30)');grad.addColorStop(.42,'rgba(49,42,87,.16)');grad.addColorStop(1,'rgba(41,32,72,0)')
  ctx.fillStyle=grad;ctx.fillRect(0,0,256,256)
  return new T.CanvasTexture(canvas)
}

export function preview(container){
  const canvas=document.createElement('canvas')
  const options={antialias:true,alpha:true,stencil:true}
  const context=canvas.getContext('webgl2',options)
  const renderer=context?new T.WebGLRenderer({canvas,context,...options}):softwareRenderer(canvas)
  if(context){
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
    renderer.localClippingEnabled=true
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
  }
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10000)
  camera.up.set(0,0,1)
  container.append(canvas)
  const controls=new OrbitControls(camera,canvas)
  controls.enableDamping=false
  controls.minZoom=.12;controls.maxZoom=9
  controls.addEventListener('change',draw)
  const light=new T.DirectionalLight(0xfffcf6,2.25)
  light.castShadow=true
  light.shadow.mapSize.set(2048,2048)
  light.shadow.radius=4;light.shadow.bias=-.00045
  const rim=new T.DirectionalLight(0xf7f5ff,1.35)
  rim.position.set(1,2,2)
  scene.add(light,rim,new T.HemisphereLight(0xffffff,0xd4cdf4,1.82))
  const map=shadowMap(),plane=new T.Plane(new T.Vector3(0,1,0),0)
  let result,objects=[],view='exploded',inspection=false,depth=.5,hidden=new Set()
  let animation,scale=100
  const buttons=[...document.querySelectorAll('[data-part]')]
  buttons.forEach(b=>{
    const k=b.dataset.part
    b.style.setProperty('--swatch',colors[k])
    b.onclick=()=>{hidden.has(k)?hidden.delete(k):hidden.add(k);layout(false,false)}
  })

  function draw(){
    if(context)renderer.render(scene,camera)
    else renderer.render(camera,objects)
    const points=labels.map((l,i)=>{
      const v=new T.Vector3().setComponent(i,1).applyQuaternion(camera.quaternion.clone().invert())
      const x=40+v.x*25,y=40-v.y*25
      return {z:v.z,svg:'<line x1="40" y1="40" x2="'+x+'" y2="'+y+'" stroke="'+inks[i]+'"/><text x="'+(40+v.x*36)+'" y="'+(44-v.y*36)+'" fill="'+inks[i]+'" text-anchor="middle">'+l+'</text>'}
    })
    axis.innerHTML='<svg viewBox="0 0 80 80">'+points.sort((a,b)=>a.z-b.z).map(p=>p.svg).join('')+'<circle cx="40" cy="40" r="3" fill="#79788c"/></svg>'
  }
  function size(){
    const w=container.clientWidth,h=container.clientHeight
    renderer.setSize(w,h)
    camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2
    fit(false)
  }
  function fit(reset=true){
    if(!objects.length)return
    if(reset) camera.position.copy(controls.target).add(new T.Vector3(.36,-1,.54).normalize().multiplyScalar(2600))
    camera.lookAt(controls.target)
    const inv=camera.quaternion.clone().invert(),bounds=new T.Box3()
    for(const obj of objects){
      if(!obj.mesh.visible)continue
      const {min,max}=obj.mesh.geometry.boundingBox
      for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
        bounds.expandByPoint(new T.Vector3(x,y,z).applyQuaternion(obj.mesh.quaternion).add(obj.to).applyQuaternion(inv))
      }
    }
    const dim=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3())
    const w=container.clientWidth,h=container.clientHeight,mobile=innerWidth<=900
    const ratio=Math.min((w-(mobile?40:135))/dim.x,(h-(mobile?164:(view==='section'?216:145)))/dim.y)
    camera.zoom=Math.min(9,Math.max(.09,ratio))
    center.y+=((mobile?34:0)-(view==='section'?24:0))/camera.zoom
    center.applyQuaternion(camera.quaternion)
    const delta=center.sub(controls.target)
    camera.position.add(delta);controls.target.add(delta)
    camera.updateProjectionMatrix();controls.update();draw()
  }
  function show(data,reset){
    result=data
    for(const o of objects){
      for(const m of [o.mesh,o.shadow,...o.caps].filter(Boolean)){
        scene.remove(m);m.geometry.dispose();m.material.dispose()
      }
    }
    objects=[]
    if(reset){hidden.clear();inspection=false}
    const {parts,d,edge,H,clipZ}=data
    scale=Math.max(...d,H||0,edge||0)
    light.position.set(-1.3*scale,-1.7*scale,3.8*scale)
    Object.assign(light.shadow.camera,{left:-2.5*scale,right:2.5*scale,top:2.5*scale,bottom:-2.5*scale,near:.1,far:scale*8})
    light.shadow.camera.updateProjectionMatrix()
    light.shadow.normalBias=scale*.008
    for(const [key,part] of Object.entries(parts)){
      const kind=key==='plate'?'plate':key==='right'||key==='left'?'shell':key
      const src=new T.BufferGeometry()
      src.setAttribute('position',new T.BufferAttribute(part.vertProperties,3))
      src.setIndex(new T.BufferAttribute(part.triVerts,1))
      const geo=part.triVerts.length>550000?src.toNonIndexed():toCreasedNormals(src,Math.PI*.20)
      if(!geo.attributes.normal)geo.computeVertexNormals()
      geo.computeBoundingBox()
      if(key==='master')colourPull(geo)
      if(['plate','shell','core'].includes(kind))shadeMarks(geo,kind)
      const entries=key==='clip'?clipZ.flatMap(z=>[[-1,z],[1,z]]):[[0,0]]
      for(const [side,z] of entries){
        const mat=new T.MeshStandardMaterial({color:colors[kind],roughness:.72,metalness:.015,side:T.DoubleSide})
        const mesh=new T.Mesh(geo,mat)
        mat.shadowSide=T.BackSide;mesh.castShadow=mesh.receiveShadow=true
        scene.add(mesh)
        const caps=[]
        // Increment the stencil at back faces, decrement at front faces.
        // Only pixels inside the cut solid receive a flat section face.
        if(context&&key!=='clip'){
          const order=(objects.length+1)*4
          for(const [i,face] of [T.BackSide,T.FrontSide].entries()){
            const op=i?T.DecrementWrapStencilOp:T.IncrementWrapStencilOp
            const m=new T.Mesh(geo,new T.MeshBasicMaterial({side:face,depthTest:false,depthWrite:false,colorWrite:false,stencilWrite:true,stencilZPass:op,stencilZFail:op,stencilFail:op,clippingPlanes:[plane]}))
            m.renderOrder=order+i;scene.add(m);caps.push(m)
          }
          const cap=new T.Mesh(new T.PlaneGeometry(6*scale,6*scale),new T.MeshBasicMaterial({color:colors[kind],side:T.DoubleSide,stencilWrite:true,stencilFunc:T.NotEqualStencilFunc,stencilRef:0,stencilFail:T.ReplaceStencilOp,stencilZPass:T.ReplaceStencilOp,stencilZFail:T.ReplaceStencilOp}))
          cap.rotation.x=Math.PI/2;cap.renderOrder=order+2
          cap.onAfterRender=r=>r.clearStencil()
          scene.add(cap);caps.push(cap)
        }
        let shadow
        if(context&&['left','right','plate','master'].includes(key)){
          shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map,transparent:true,opacity:.85,depthWrite:false}))
          const sz=geo.boundingBox.getSize(new T.Vector3())
          shadow.scale.set(sz.x*1.65,sz.y*1.55,1);scene.add(shadow)
        }
        const origin=new T.Vector3()
        if(side){
          origin.set(0,side*edge,z-geo.boundingBox.max.z/2)
          if(side>0)mesh.rotation.z=Math.PI
        }
        objects.push({kind,key,mesh,shadow,caps,origin,to:origin.clone(),side})
      }
    }
    layout(false,true)
    if(reset)fit(true)
  }
  // Darken the actual engraved faces so the marks read at assembly scale.
  function shadeMarks(geo,kind){
    const p=geo.attributes.position,arr=new Float32Array(p.count*3).fill(1)
    const plane=kind==='plate'?-.6:kind==='core'?result.H+3.4:2.8
    const inside=i=>Math.abs(Math.abs(p.getY(i))-result.markY)<4 &&
      Math.abs((kind==='shell'?Math.abs(p.getX(i)):p.getZ(i))-plane)<.001
    for(let i=0;i<p.count;i+=3){
      if(inside(i)&&inside(i+1)&&inside(i+2))arr.fill(.13,3*i,3*i+9)
    }
    geo.setAttribute('color',new T.BufferAttribute(arr,3))
  }
  function colourPull(geo){
    const p=geo.attributes.position,arr=new Float32Array(p.count*3)
    const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
    for(let i=0;i<p.count;i+=3){
      a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2)
      const nz=T.Triangle.getNormal(a,b,c,new T.Vector3()).z
      const clr=new T.Color(Math.max(a.z,b.z,c.z)<-.79||nz>.025?'#72c6aa':nz<-.025?'#e65351':'#f6c26c')
      for(let j=0;j<3;j++)clr.toArray(arr,(i+j)*3)
    }
    geo.setAttribute('color',new T.BufferAttribute(arr,3))
  }
  function layout(animate=true,refit=true){
    if(!result)return
    cancelAnimationFrame(animation)
    const casting=view==='casting'&&!inspection
    const section=view==='section'&&!inspection, explode=view==='exploded'
    plane.constant=(depth-.5)*(result.d[1]+result.gap*2+result.wall*2)
    for(const b of buttons){
      const k=b.dataset.part
      b.hidden=(k==='liner'&&!section&&!casting)||(k==='core'&&!result.core)||(casting&&(k==='master'||k==='plate'))||(inspection&&k!=='master')
      b.classList.toggle('off',hidden.has(k))
      b.setAttribute('aria-pressed',!hidden.has(k))
    }
    document.getElementById('slice').hidden=!section
    const width=result.d[0]/2+result.gap+result.wall
    for(const o of objects){
      const {kind,key,mesh,to,caps}=o
      o.from=mesh.position.clone();to.copy(o.origin)
      mesh.visible=inspection?key==='master':!hidden.has(kind)&&(key!=='liner'||section||casting)&&!(casting&&(key==='master'||key==='plate'))
      mesh.rotation.x=casting?Math.PI:0
      if(casting){to.y*=-1;to.z=result.H-to.z}
      const mat=mesh.material
      mat.clippingPlanes=section?[plane]:[]
      mat.vertexColors=key==='master'?inspection:mesh.geometry.hasAttribute('color')
      mat.color.set(inspection&&key==='master'?0xffffff:colors[kind])
      mat.needsUpdate=true
      caps.forEach((m,i)=>{m.visible=section&&mesh.visible;m.position.y=i===2?-plane.constant:0})
      if(explode&&!inspection){
        if(kind==='shell'){to.x=(key==='left'?-1:1)*width*1.55;to.z=scale*.12}
        if(key==='master')to.z=scale*.46
        if(key==='core')to.z=scale*1.16
        if(key==='clip'){to.x=o.side*width*.64;to.y*=1.12;to.z+=scale*(o.side===1?.26:.14)}
        if(key==='plate')to.z=-scale*.29
      }
    }
    if(refit)fit(false)
    const start=performance.now()
    const frame=()=>{
      const t=animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches?Math.min(1,(performance.now()-start)/380):1
      for(const {mesh,shadow,to,from,caps,key} of objects){
        mesh.position.lerpVectors(from,to,1-(1-t)**3)
        if(caps.length){caps[0].position.copy(mesh.position);caps[1].position.copy(mesh.position)}
        if(shadow){
          shadow.visible=mesh.visible&&(casting||key==='plate'||explode||inspection)
          shadow.position.copy(mesh.geometry.boundingBox.getCenter(new T.Vector3())).add(mesh.position)
          shadow.position.z=(explode&&!inspection?-scale*.29:0)-4
        }
      }
      draw()
      if(t<1)animation=requestAnimationFrame(frame)
    }
    frame()
  }
  new ResizeObserver(size).observe(container)
  return {show,fit,zoom(f){camera.zoom=T.MathUtils.clamp(camera.zoom*f,.09,9);camera.updateProjectionMatrix();draw()},
    cut(value){depth=value;layout(false,false)},
    mode(mode){inspection=mode==='pull';if(!inspection)view=mode
      if(inspection)hidden.clear()
      layout(mode!=='casting');if(mode==='casting'||mode==='section'||inspection)fit(true)
    }}
}
