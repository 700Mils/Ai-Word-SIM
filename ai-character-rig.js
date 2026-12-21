/* ==========================================================================
   CHARACTER RIG — manual transparent-layer puppet animation.
   Each imported PNG remains an independently transformable body part.
   No network calls, paid APIs, or hidden image transformations.
   ========================================================================== */
(()=>{
"use strict";
const $=id=>document.getElementById(id);
const parts=[];
let selected=-1,baseWidth=128,baseHeight=128;
const status=(message,error=false)=>{const el=$("rigStatus");if(el){el.textContent=message;el.classList.toggle("error",error)}};
const controls=["rigSelectedPart","rigPartX","rigPartY","rigPartRotation","rigResetPart","rigRemovePart","rigGenerateAnimation"];
function setEnabled(enabled){controls.forEach(id=>{const el=$(id);if(el)el.disabled=!enabled})}
function loadImage(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error("Could not read "+file.name));reader.onload=()=>{const image=new Image();image.onload=()=>resolve({name:file.name.replace(/\.[^.]+$/,""),image,src:String(reader.result),x:Math.round((baseWidth-image.naturalWidth)/2),y:Math.round((baseHeight-image.naturalHeight)/2),rotation:0});image.onerror=()=>reject(new Error("Could not decode "+file.name));image.src=String(reader.result)};reader.readAsDataURL(file)})}
function chooseCanvasSize(){const canvas=$("pixelCanvas");if(canvas&&canvas.width&&canvas.height){baseWidth=canvas.width;baseHeight=canvas.height}}
function refreshSelect(){const select=$("rigSelectedPart");select.replaceChildren();parts.forEach((part,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=part.name||("Part "+(index+1));select.append(option)});select.disabled=!parts.length;setEnabled(parts.length>0);if(parts.length){selected=Math.max(0,Math.min(selected,parts.length-1));select.value=String(selected);showSelected()}else{selected=-1;select.add(new Option("No parts imported",""));status("Import transparent PNG body parts to start.")}}
function showSelected(){const p=parts[selected];if(!p)return;$("rigPartX").value=String(p.x);$("rigPartY").value=String(p.y);$("rigPartRotation").value=String(p.rotation)}
function render(phase=0,motion="idle",animate=false){
 const c=document.createElement("canvas");c.width=baseWidth;c.height=baseHeight;const ctx=c.getContext("2d");
 parts.forEach((part,index)=>{
  let x=part.x,y=part.y,angle=part.rotation*Math.PI/180;
  if(animate){
   const wave=Math.sin(phase*2*Math.PI+(index*.71));
   const fast=Math.sin(phase*4*Math.PI+(index*.71));
   if(motion==="idle"){y+=Math.sin(phase*2*Math.PI)*1.5;angle+=wave*.025}
   else if(motion==="walk"){y+=Math.abs(fast)*2.5;angle+=wave*.16}
   else if(motion==="run"){y+=Math.abs(fast)*4;angle+=wave*.28}
   else if(motion==="jump"){y-=Math.abs(Math.sin(phase*2*Math.PI))*baseHeight*.12;angle+=wave*.035}
   else if(motion==="wave"){angle+=wave*(/arm|hand|forearm/i.test(part.name)?-.75:.035)}
   else if(motion==="dance"){x+=wave*baseWidth*.025;y+=fast*baseHeight*.025;angle+=wave*.28}
  }
  ctx.save();ctx.translate(x+part.image.naturalWidth/2,y+part.image.naturalHeight/2);ctx.rotate(angle);ctx.drawImage(part.image,-part.image.naturalWidth/2,-part.image.naturalHeight/2);ctx.restore();
 });
 return c;
}
function preview(){if(!parts.length)return;const c=render();window.AIArtEngine.loadLocalImage(c.toDataURL("image/png"));status(parts.length+" independent parts composed. Adjust any part or generate an animation.");}
$("rigImportParts").addEventListener("click",()=>$("rigPartUpload").click());
$("rigPartUpload").addEventListener("change",async event=>{
 const files=Array.from(event.target.files||[]).filter(file=>file.type.startsWith("image/"));
 if(!files.length)return;
 chooseCanvasSize();status("Importing "+files.length+" transparent layer(s)…");
 try{const loaded=await Promise.all(files.map(loadImage));loaded.forEach(part=>parts.push(part));selected=parts.length-1;refreshSelect();preview()}
 catch(error){status(error.message,true)}
 event.target.value="";
});
$("rigSelectedPart").addEventListener("change",event=>{selected=Number(event.target.value);showSelected()});
function updatePart(){const p=parts[selected];if(!p)return;p.x=Number($("rigPartX").value)||0;p.y=Number($("rigPartY").value)||0;p.rotation=Number($("rigPartRotation").value)||0;preview()}
["rigPartX","rigPartY","rigPartRotation"].forEach(id=>$(id).addEventListener("input",updatePart));
$("rigResetPart").addEventListener("click",()=>{const p=parts[selected];if(!p)return;p.x=Math.round((baseWidth-p.image.naturalWidth)/2);p.y=Math.round((baseHeight-p.image.naturalHeight)/2);p.rotation=0;showSelected();preview()});
$("rigRemovePart").addEventListener("click",()=>{if(selected<0)return;parts.splice(selected,1);selected=Math.min(selected,parts.length-1);refreshSelect();if(parts.length)preview()});
$("rigGenerateAnimation").addEventListener("click",async()=>{
 if(!parts.length)return;
 const button=$("rigGenerateAnimation");button.disabled=true;
 try{
  const count=Math.max(2,Math.min(60,Number($("rigFrameCount").value)||24)),motion=$("rigMotion").value;
  status("Rendering "+count+" layered "+motion+" frames…");
  // Yield periodically so the UI remains responsive on CPU-only laptops.
  const frames=[];
  for(let index=0;index<count;index++){
   frames.push(render(index/count,motion,true).toDataURL("image/png"));
   if(index%4===3)await new Promise(resolve=>setTimeout(resolve,0));
  }
  window.AIArtEngine.loadLocalFrames(frames);
  status("Created "+count+" editable frames from "+parts.length+" independently rigged layers. Preview, edit and export them below.");
 }catch(error){status("Animation failed: "+error.message,true)}
 finally{button.disabled=false}
});
setEnabled(false);
window.AICharacterRig={getParts:()=>parts.map(({name,x,y,rotation,image})=>({name,x,y,rotation,width:image.naturalWidth,height:image.naturalHeight})),renderFrame:(phase,motion)=>render(phase,motion,true).toDataURL("image/png")};
})();