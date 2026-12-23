import {zipSync,strToU8} from 'fflate'
import profile from './a1-pla.json' with {type:'json'}
import {printParts} from './files.js'

const labels={left:'Left shell',right:'Right shell',plate:'Locating plate',clip:'Clip',core:'Centre insert',master:'Master'}
const header='<?xml version="1.0" encoding="UTF-8"?>'
const metadata=(key,value)=>`<metadata key="${key}" value="${value}"/>`
const identity='1 0 0 0 1 0 0 0 1'

// Pack rows with 12 mm between parts for brim clearance. Never rescale a mould.
function layout(result,includeMaster){
  const plates=[]
  for(const [key,mesh] of printParts(result,includeMaster)){
    const size=[0,0,0]
    mesh.vertProperties.forEach((v,i)=>size[i%3]=Math.max(size[i%3],v))
    if(size[0]>244||size[1]>244||size[2]>256)
      throw Error(labels[key]+' exceeds the A1 print area with 6 mm edge clearance. Download the STL set to arrange it manually.')
    for(let i=0;i<(key==='clip'?result.clips:1);i++){
      const [width,height]=size
      let plate=plates.at(-1),row=plate?.rows.at(-1)
      if(!row||row.width+12+width>244||row.y+height>244){
        let y=row?row.y+row.height+12:0
        if(!plate||y+height>244){plates.push(plate={rows:[]});y=0}
        plate.rows.push(row={y,width:0,height:0,parts:[]})
      }
      const x=row.width?row.width+12:0
      row.parts.push({key,mesh,x,name:labels[key]+(key==='clip'?' '+(i+1):'')})
      row.width=x+width
      row.height=Math.max(row.height,height)
    }
  }
  return plates
}

function meshXML({vertProperties:p,triVerts:f}){
  const vertices=[],triangles=[]
  for(let i=0;i<p.length;i+=3)vertices.push(`<vertex x="${p[i]}" y="${p[i+1]}" z="${p[i+2]}"/>`)
  for(let i=0;i<f.length;i+=3)triangles.push(`<triangle v1="${f[i]}" v2="${f[i+1]}" v3="${f[i+2]}"/>`)
  return '<mesh><vertices>'+vertices.join('')+'</vertices><triangles>'+triangles.join('')+'</triangles></mesh>'
}

export function bambuProject(result,includeMaster=true){
  const plates=layout(result,includeMaster),columns=Math.ceil(Math.sqrt(plates.length))
  const objects=[],items=[],settings=[],configs=[]
  let id=0
  for(const [i,{rows}] of plates.entries()){
    const originX=(i%columns)*307.2,originY=-Math.floor(i/columns)*307.2
    const base=128-(rows.at(-1).y+rows.at(-1).height)/2
    const instances=[],names=new Set()
    for(const row of rows)for(const {key,name,mesh,x} of row.parts){
      const offset=[originX+128-row.width/2+x,originY+base+row.y,0].join(' ')
      const part=++id,obj=++id
      names.add(key==='clip'?'Clips':labels[key])
      objects.push(`<object id="${part}" type="model" name="${name}">${meshXML(mesh)}</object>
        <object id="${obj}" type="model" name="${name}"><components><component objectid="${part}"/></components></object>`)
      items.push(`<item objectid="${obj}" transform="${identity} ${offset}" printable="1"/>`)
      settings.push(`<object id="${obj}">${metadata('name',name)}${metadata('extruder',1)}
        <part id="${part}" subtype="normal_part">${metadata('name',name)}<mesh_stat face_count="${mesh.triVerts.length/3}"/></part></object>`)
      instances.push(`<model_instance>${metadata('object_id',obj)}${metadata('instance_id',0)}${metadata('identify_id',obj)}</model_instance>`)
    }
    configs.push(`<plate>${metadata('plater_id',i+1)}${metadata('plater_name',[...names].join(' + '))}${metadata('locked','false')}${metadata('bed_type',profile.curr_bed_type)}${instances.join('')}</plate>`)
  }
  const files={
    '[Content_Types].xml':header+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
      <Default Extension="config" ContentType="application/octet-stream"/></Types>`,
    '_rels/.rels':header+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`,
    '3D/3dmodel.model':header+`<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">
      <metadata name="Application">BambuStudio-${profile.version}</metadata>
      <metadata name="BambuStudio:3mfVersion">1</metadata>
      <metadata name="Title">Mouldlab - A1 PLA</metadata>
      <metadata name="Description">Silicone ${result.silicone} mL, concrete ${result.concrete} mL. Check clip fit and seal seams before pouring.</metadata>
      <resources>${objects.join('')}</resources><build>${items.join('')}</build></model>`,
    'Metadata/model_settings.config':header+'<config>'+settings.join('')+configs.join('')+'</config>',
    'Metadata/project_settings.config':JSON.stringify(profile)
  }
  return zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)])),{level:4})
}
