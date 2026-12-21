/* ==========================================================================
   CHARACTER RIG — local, manual, pivot-based 2D character animation.
   Transparent PNG layers are editable independently. Pivots let limbs rotate
   around shoulders/hips rather than spinning around their image centres.
   This is a deterministic animation editor, not an automatic AI rigging model.
   ========================================================================== */
(()=>{
"use strict";
const $=id=>document.getElementById(id);
const parts=[];
let selected=-1,baseWidth=128,baseHeight=128,importMode="layers";
const status=(message,error=false)=>{const el=$("rigStatus");if(el){el.textContent=message;el.classList.toggle("error",error)}};
const controls=["rigSelectedPart","rigPartName","rigPartX","rigPartY","rigPartRotation","rigPivotX","rigPivotY","rigResetPart","rigRemovePart","rigGenerateAnimation"];
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function setEnabled(enabled){controls.forEach(id=>{const el=$(id);if(el)el.disabled=!enabled})}
function guessPivot(name,w,h){
 const n=name.toLowerCase();
 if(/head|helmet|hair/.test(n))return{x:Math.round(w/2),y:h};
 if(/arm|forearm|hand|wing/.test(n))return{x:Math.round(w/2),y:0};
 if(/leg|thigh|shin|foot/.test(n))return{x:Math.round(w/2),y:0};
 return{x:Math.round(w/2),y:Math.round(h/2)};
}
function loadImage(file){return new Promise((resolve,reject)=>{
 const reader=new FileReader();reader.onerror=()=>reject(new Error("Could not read "+file.name));
 reader.onload=()=>{const image=new Image();image.onload=()=>{
  const name=file.name.replace(/\.[^.]+$/,""),pivot=guessPivot(name,image.naturalWidth,image.naturalHeight);
  resolve({name,image,src:String(reader.result),x:Math.round((baseWidth-image.naturalWidth)/2),y:Math.round((baseHeight-image.naturalHeight)/2),rotation:0,pivotX:pivot.x,pivotY:pivot.y});
 };image.onerror=()=>reject(new Error("Could not decode "+file.name));image.src=String(reader.result)};
 reader.readAsDataURL(file);
})}

/* Split an RGBA sprite into disconnected opaque regions. This is useful when
   body parts are already separated by transparent pixels; it cannot infer
   hidden joints where an opaque drawing is physically connected. */
async function separateTransparentComponents(file){
 const source=await loadImage(file),image=source.image;
 const width=image.naturalWidth,height=image.naturalHeight;
 if(width*height>4000000)throw new Error("For automatic separation, use an image no larger than 4 megapixels.");
 const work=document.createElement("canvas");work.width=width;work.height=height;
 const context=work.getContext("2d",{willReadFrequently:true});context.drawImage(image,0,0);
 const pixels=context.getImageData(0,0,width,height),data=pixels.data;
 const visited=new Uint8Array(width*height),components=[],minimum=Math.max(4,Math.floor(width*height*0.0005));
 const neighbours=[-1,1,-width,width];
 for(let start=0;start<width*height;start++){
  if(visited[start]||data[start*4+3]<24)continue;
  const stack=[start];visited[start]=1;let minX=width,minY=height,maxX=0,maxY=0,count=0;
  while(stack.length){
   const index=stack.pop(),x=index%width,y=Math.floor(index/width);count++;
   if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
   for(const offset of neighbours){
    const next=index+offset;
    if(next<0||next>=width*height)continue;
    const nx=next%width,ny=Math.floor(next/width);
    if(Math.abs(nx-x)+Math.abs(ny-y)!==1||visited[next]||data[next*4+3]<24)continue;
    visited[next]=1;stack.push(next);
   }
  }
  if(count>=minimum)components.push({minX,minY,maxX,maxY,count});
 }
 components.sort((a,b)=>a.minY-b.minY||a.minX-b.minX);
 if(!components.length)throw new Error("No visible artwork was found. Use a transparent PNG or WebP.");
 const created=[];
 for(let index=0;index<components.length;index++){
  const part=components[index],w=part.maxX-part.minX+1,h=part.maxY-part.minY+1;
  const output=document.createElement("canvas");output.width=w;output.height=h;
  const out=output.getContext("2d"),crop=context.getImageData(part.minX,part.minY,w,h);
  out.putImageData(crop,0,0);
  const partImage=new Image();
  await new Promise((resolve,reject)=>{partImage.onload=resolve;partImage.onerror=()=>reject(new Error("Could not build separated layer."));partImage.src=output.toDataURL("image/png")});
  const pivot=guessPivot("part-"+(index+1),w,h);
  created.push({name:"part-"+String(index+1).padStart(2,"0"),image:partImage,src:partImage.src,
   x:part.minX,y:part.minY,rotation:0,pivotX:pivot.x,pivotY:pivot.y});
 }
 baseWidth=width;baseHeight=height;
 return{parts:created,componentCount:components.length};
}

function chooseCanvasSize(){const canvas=$("pixelCanvas");if(canvas&&canvas.width&&canvas.height){baseWidth=canvas.width;baseHeight=canvas.height}}
async function loadSnapshot(snapshot){
 if(!snapshot||!Array.isArray(snapshot.parts))return;
 const restored=await Promise.all(snapshot.parts.map(async saved=>{
  const image=new Image();
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error("Could not restore rig layer "+(saved.name||"image")));image.src=saved.src});
  return{name:String(saved.name||"part"),image,src:saved.src,x:Number(saved.x)||0,y:Number(saved.y)||0,
   rotation:Number(saved.rotation)||0,pivotX:clamp(Number(saved.pivotX)||0,0,image.naturalWidth),
   pivotY:clamp(Number(saved.pivotY)||0,0,image.naturalHeight)};
 }));
 parts.splice(0,parts.length,...restored);
 baseWidth=clamp(Number(snapshot.width)||128,8,2048);baseHeight=clamp(Number(snapshot.height)||128,8,2048);
 selected=parts.length-1;refreshSelect();if(parts.length)preview(false);
}
function refreshSelect(){
 const select=$("rigSelectedPart");select.replaceChildren();
 parts.forEach((part,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=part.name||("Part "+(index+1));select.append(option)});
 select.disabled=!parts.length;setEnabled(parts.length>0);
 if(parts.length){selected=clamp(selected,0,parts.length-1);select.value=String(selected);showSelected()}
 else{selected=-1;select.add(new Option("No parts imported",""));status("Import transparent PNG body parts to start.")}
}
function showSelected(){const p=parts[selected];if(!p)return;
 $("rigPartName").value=p.name;
 $("rigPartX").value=String(p.x);$("rigPartY").value=String(p.y);$("rigPartRotation").value=String(p.rotation);
 $("rigPivotX").value=String(p.pivotX);$("rigPivotY").value=String(p.pivotY);
}
function motionForPart(part,phase,motion){
 const n=part.name.toLowerCase(),wave=Math.sin(phase*2*Math.PI),fast=Math.sin(phase*4*Math.PI);
 let angle=0,dx=0,dy=0;
 const arm=/arm|forearm|hand|wing/.test(n),leg=/leg|thigh|shin|foot/.test(n),head=/head|helmet|hair/.test(n),torso=/torso|body|chest/.test(n);
 if(motion==="idle"){dy=torso||head?-Math.sin(phase*2*Math.PI)*1.2:0;angle=arm?wave*.035:0}
 if(motion==="walk"){angle=arm?-wave*.38:leg?wave*.48:0;dy=torso||head?Math.abs(fast)*1.5:0}
 if(motion==="run"){angle=arm?-wave*.7:leg?wave*.82:0;dy=torso||head?Math.abs(fast)*2.5:0}
 if(motion==="jump"){dy=torso||head?-Math.abs(wave)*baseHeight*.1:0;angle=leg?-.12:arm?.16:0}
 if(motion==="wave"){angle=arm?-.15-Math.abs(wave)*.9:head?wave*.025:0}
 if(motion==="dance"){angle=arm?wave*.55:leg?-wave*.42:torso?wave*.12:0;dx=torso?wave*baseWidth*.025:0;dy=fast*baseHeight*.018}
 return{angle,dx,dy};
}
function render(phase=0,motion="idle",animate=false){
 const c=document.createElement("canvas");c.width=baseWidth;c.height=baseHeight;const ctx=c.getContext("2d");
 parts.forEach(part=>{
  const pose=animate?motionForPart(part,phase,motion):{angle:0,dx:0,dy:0};
  const angle=(part.rotation*Math.PI/180)+pose.angle;
  const px=part.x+part.pivotX,py=part.y+part.pivotY;
  ctx.save();ctx.translate(px+pose.dx,py+pose.dy);ctx.rotate(angle);
  ctx.drawImage(part.image,-part.pivotX,-part.pivotY);ctx.restore();
 });
 return c;
}
function preview(commit=false){if(!parts.length)return;const url=render().toDataURL("image/png");if(commit)window.AIArtEngine.loadLocalImage(url);else if(window.AIArtEngine.previewLocalImage)window.AIArtEngine.previewLocalImage(url);else window.AIArtEngine.loadLocalImage(url);if(!commit)window.AIArtEngine.touchProject?.();status(parts.length+" layers composed. Set each pivot at its joint, then choose a motion.");}
$("rigImportParts").addEventListener("click",()=>{importMode="layers";$("rigPartUpload").click()});
$("rigAutoSeparate").addEventListener("click",()=>{importMode="separate";$("rigPartUpload").click()});
$("rigPartUpload").addEventListener("change",async event=>{
 const files=Array.from(event.target.files||[]).filter(file=>file.type==="image/png"||file.type==="image/webp");
 if(!files.length){status("Choose transparent PNG or WebP artwork.",true);event.target.value="";return}
 try{
  if(importMode==="separate"){
   status("Finding disconnected transparent regions…");
   const result=await separateTransparentComponents(files[0]);
   result.parts.forEach(part=>parts.push(part));selected=parts.length-1;refreshSelect();preview(true);
   status("Separated "+result.componentCount+" disconnected regions into editable layers. Set the joint pivots manually; touching body parts remain one region.");
  }else{
   chooseCanvasSize();status("Importing "+files.length+" transparent layer(s)…");
   const loaded=await Promise.all(files.map(loadImage));loaded.forEach(part=>parts.push(part));selected=parts.length-1;refreshSelect();preview(true);
  }
 }catch(error){status(error.message,true)}
 event.target.value="";
});
$("rigSelectedPart").addEventListener("change",event=>{selected=Number(event.target.value);showSelected()});
function updatePart(){
 const p=parts[selected];if(!p)return;
 const nextName=$("rigPartName").value.trim();if(nextName)p.name=nextName;
 const option=$("rigSelectedPart").options[selected];if(option)option.textContent=p.name;
 p.x=Number($("rigPartX").value)||0;p.y=Number($("rigPartY").value)||0;
 p.rotation=Number($("rigPartRotation").value)||0;
 p.pivotX=clamp(Number($("rigPivotX").value)||0,0,p.image.naturalWidth);
 p.pivotY=clamp(Number($("rigPivotY").value)||0,0,p.image.naturalHeight);
 preview();
}
["rigPartName","rigPartX","rigPartY","rigPartRotation","rigPivotX","rigPivotY"].forEach(id=>$(id).addEventListener("input",updatePart));
$("rigResetPart").addEventListener("click",()=>{
 const p=parts[selected];if(!p)return;const pivot=guessPivot(p.name,p.image.naturalWidth,p.image.naturalHeight);
 p.x=Math.round((baseWidth-p.image.naturalWidth)/2);p.y=Math.round((baseHeight-p.image.naturalHeight)/2);
 p.rotation=0;p.pivotX=pivot.x;p.pivotY=pivot.y;showSelected();preview();
});
$("rigRemovePart").addEventListener("click",()=>{if(selected<0)return;parts.splice(selected,1);selected=Math.min(selected,parts.length-1);refreshSelect();if(parts.length)preview()});
$("rigGenerateAnimation").addEventListener("click",async()=>{
 if(!parts.length)return;
 const button=$("rigGenerateAnimation");button.disabled=true;
 try{
  const count=clamp(Number($("rigFrameCount").value)||24,2,60),motion=$("rigMotion").value,frames=[];
  status("Rendering "+count+" pivot-based "+motion+" frames…");
  for(let index=0;index<count;index++){
   frames.push(render(index/count,motion,true).toDataURL("image/png"));
   if(index%3===2)await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
  }
  window.AIArtEngine.loadLocalFrames(frames);
  status("Created "+count+" editable "+motion+" frames. Each named limb rotates around its configured pivot.");
 }catch(error){status("Animation failed: "+error.message,true)}
 finally{button.disabled=false}
});
setEnabled(false);
window.AICharacterRig={
 getParts:()=>parts.map(({name,x,y,rotation,pivotX,pivotY,image})=>({name,x,y,rotation,pivotX,pivotY,width:image.naturalWidth,height:image.naturalHeight})),
 getSnapshot:()=>({width:baseWidth,height:baseHeight,parts:parts.map(({name,src,x,y,rotation,pivotX,pivotY})=>({name,src,x,y,rotation,pivotX,pivotY}))}),
 clear(){parts.splice(0,parts.length);selected=-1;refreshSelect()},
 loadSnapshot,
 renderFrame:(phase,motion)=>render(phase,motion,true).toDataURL("image/png")
};
})();