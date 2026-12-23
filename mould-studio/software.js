import {Color,Matrix4,Vector3} from 'three'

// Draw the same orthographic scene on a 2D canvas when WebGL is unavailable.
export function softwareRenderer(canvas){
  const ctx=canvas.getContext('2d')
  let w,h,image,depth,inside
  function setSize(width,height){
    const ratio=Math.min(2,Math.sqrt(2400000/(width*height)))
    canvas.style.width=width+'px'
    canvas.style.height=height+'px'
    w=canvas.width=Math.max(1,Math.round(width*ratio))
    h=canvas.height=Math.max(1,Math.round(height*ratio))
    image=ctx.createImageData(w,h)
    depth=new Float32Array(w*h)
    inside=new Uint8Array(w*h)
  }

  function render(camera,objects){
    if(!image)return
    image.data.fill(0)
    depth.fill(Infinity)
    camera.updateMatrixWorld()
    const view=new Matrix4().makeScale(w/2,-h/2,1).setPosition((w-1)/2,(h-1)/2,0)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse)
    // Row 2 transforms a pixel and its depth back to world Y for section cuts.
    const inv=view.clone().invert().elements
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),normal=new Vector3()
    const light=new Vector3(-1.3,-1.7,3.8).normalize()
    const fill=new Vector3(1,2,2).normalize()
    const rgb=new Color(),pixels=image.data
    for(const {mesh} of objects){
      if(!mesh.visible)continue
      mesh.updateMatrixWorld()
      const matrix=new Matrix4().multiplyMatrices(view,mesh.matrixWorld)
      const {position,normal:n,color}=mesh.geometry.attributes
      const mat=mesh.material,cut=mat.clippingPlanes[0]
      const base=mat.color.clone().convertLinearToSRGB().multiplyScalar(255)
      if(cut)inside.fill(0)
      function project(point,i){
        point.fromBufferAttribute(position,i).applyMatrix4(matrix)
        normal.fromBufferAttribute(n,i).transformDirection(mesh.matrixWorld)
        point.light=.64+.40*Math.max(0,normal.dot(light))+.13*Math.max(0,normal.dot(fill))
      }
      function paint(index,t){
        const k=index*4
        pixels[k]=rgb.r*t;pixels[k+1]=rgb.g*t;pixels[k+2]=rgb.b*t;pixels[k+3]=255
      }
      // Scan between the long edge and the two short edges, interpolating
      // both depth and brightness. Half-open spans count shared edges once.
      function triangle(p,q,r){
        if(p.y>q.y)[p,q]=[q,p]
        if(q.y>r.y)[q,r]=[r,q]
        if(p.y>q.y)[p,q]=[q,p]
        const end=Math.min(h,r.y)
        for(let y=Math.max(0,Math.ceil(p.y));y<end;y++){
          const u=y<q.y?p:q,v=y<q.y?q:r
          const s=(y-p.y)/(r.y-p.y),t=(y-u.y)/(v.y-u.y)
          const x0=p.x+s*(r.x-p.x),x1=u.x+t*(v.x-u.x)
          const start=Math.max(0,Math.ceil(Math.min(x0,x1))),stop=Math.min(w,Math.max(x0,x1))
          if(start>=stop)continue
          const z0=p.z+s*(r.z-p.z),dz=(u.z+t*(v.z-u.z)-z0)/(x1-x0)
          const l0=p.light+s*(r.light-p.light),dl=(u.light+t*(v.light-u.light)-l0)/(x1-x0)
          for(let x=start;x<stop;x++){
            const index=y*w+x,z=z0+(x-x0)*dz
            if(cut && inv[1]*x+inv[5]*y+inv[9]*z+inv[13]+cut.constant<0){
              inside[index]^=1
            }else if(z<depth[index]){
              depth[index]=z
              paint(index,l0+(x-x0)*dl)
            }
          }
        }
      }
      for(let i=0;i<position.count;i+=3){
        project(a,i);project(b,i+1);project(c,i+2)
        if(mat.vertexColors)rgb.fromBufferAttribute(color,i).convertLinearToSRGB().multiply(base)
        else rgb.copy(base)
        triangle(a,b,c)
      }
      // An odd number of removed surfaces means the slice is inside the part.
      if(cut && Math.abs(inv[9])>1e-8){
        rgb.copy(base)
        for(let i=0;i<inside.length;i++)if(inside[i]){
          const z=-(inv[1]*(i%w)+inv[5]*Math.floor(i/w)+inv[13]+cut.constant)/inv[9]
          if(z<depth[i]){depth[i]=z;paint(i,1)}
        }
      }
    }
    ctx.putImageData(image,0,0)
  }
  return {setSize,render}
}
