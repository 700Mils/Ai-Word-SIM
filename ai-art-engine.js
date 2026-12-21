/* ==========================================================================
   AI ART ENGINE — shared image, pixel-art, frame, and export logic
   Used by the standalone AI Art Studio and the in-simulator iframe.
   ========================================================================== */
(function(){
"use strict";
const STORE_KEY="aiArtEngineProjectsV1";
const state={imageUrl:"",imageBlob:null,frames:[],frameIndex:0,projectName:"Untitled project",busy:false,onionSkin:false};
let manualPlayback=null,imageLoadToken=0,autosaveTimer=null,currentProjectId=null,previewOnly=false;let libraryUserId="guest";
const $=id=>document.getElementById(id);
function status(message,isError){const el=$("artStatus");if(el){el.textContent=message;el.className="status "+(isError?"error":"")}}
function updateOnionSkin(){const ghost=$("onionSkinCanvas"),canvas=$("pixelCanvas");if(!ghost||!canvas)return;const enabled=state.onionSkin&&state.frames.length>1&&!canvas.hidden;if(!enabled){ghost.style.display="none";return}const previous=(state.frameIndex-1+state.frames.length)%state.frames.length;const image=new Image();image.onload=()=>{if(!state.onionSkin||state.frames.length<2)return;ghost.width=canvas.width;ghost.height=canvas.height;const g=ghost.getContext("2d");g.clearRect(0,0,ghost.width,ghost.height);g.globalAlpha=.45;g.drawImage(image,0,0,ghost.width,ghost.height);g.globalAlpha=1;ghost.style.display="block"};image.src=state.frames[previous]}
function showImage(url){
 previewOnly=false;
 state.imageUrl=url;
 const token=++imageLoadToken;
 const img=$("resultImage");if(img){img.src=url;img.hidden=true}
 const canvas=$("pixelCanvas");
 if(canvas){
  // Do not let a fast click or drag edit the previous frame while the newly
  // selected frame is still decoding.
  canvas.style.pointerEvents="none";
  const image=new Image();
  image.onload=()=>{
   if(token!==imageLoadToken)return;
   canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
   const ctx=canvas.getContext("2d");ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0);
   canvas.hidden=false;canvas.style.pointerEvents="";
   updateOnionSkin();
  };
  image.onerror=()=>{
   if(token!==imageLoadToken)return;
   canvas.style.pointerEvents="";
   status("Could not display this image.",true);
  };
  image.src=url;
 }
 const preview=$("resultEmpty");if(preview)preview.hidden=true;
}
function renderFrames(){const strip=$("frameStrip");if(!strip)return;strip.innerHTML="";state.frames.forEach((src,i)=>{const btn=document.createElement("button");btn.type="button";btn.className="frame-thumb"+(i===state.frameIndex?" active":"");btn.title="Select frame "+(i+1);const img=document.createElement("img");img.src=src;img.alt="Animation frame "+(i+1);btn.append(img);btn.onclick=()=>{stopManualPlayback();captureManualFrame();state.frameIndex=i;showImage(state.frames[i]);renderFrames();updateManualFrameLabel()};strip.append(btn)});updateManualFrameLabel();updateOnionSkin()}
function loadCanvasImage(){const canvas=$("pixelCanvas");if(!canvas||!state.imageUrl)return;const img=new Image();img.onload=()=>{canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext("2d").drawImage(img,0,0)};img.src=state.imageUrl}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function currentCanvas(){const c=$("pixelCanvas");if(c&&!c.hidden&&c.width)return c;const img=$("resultImage");if(!img||img.hidden)throw new Error("Generate or load an image first.");const c2=document.createElement("canvas");c2.width=img.naturalWidth;c2.height=img.naturalHeight;c2.getContext("2d").drawImage(img,0,0);return c2}
function exportPng(){try{currentCanvas().toBlob(b=>b&&downloadBlob(b,"ai-art.png"),"image/png")}catch(e){status(e.message,true)}}
function exportSheet(){try{const urls=state.frames.length?state.frames:[state.imageUrl];if(!urls[0])throw new Error("Create an image or animation first.");const cols=Math.ceil(Math.sqrt(urls.length)),rows=Math.ceil(urls.length/cols),images=urls.map(src=>{const i=new Image();i.src=src;return i});Promise.all(images.map(i=>new Promise((res,rej)=>{if(i.complete&&i.naturalWidth)res();else{i.onload=res;i.onerror=rej}}))).then(()=>{const w=Math.max(...images.map(i=>i.naturalWidth)),h=Math.max(...images.map(i=>i.naturalHeight)),c=document.createElement("canvas");c.width=cols*w;c.height=rows*h;const ctx=c.getContext("2d");images.forEach((im,n)=>ctx.drawImage(im,(n%cols)*w,Math.floor(n/cols)*h,w,h));c.toBlob(b=>b&&downloadBlob(b,"animation-spritesheet.png"),"image/png")}).catch(()=>status("Could not assemble the spritesheet.",true))}catch(e){status(e.message,true)}}
// GIF frame delays are stored in 10 ms units, so GIF export is limited to 50 FPS.
// The editor preview uses requestAnimationFrame and can target 60 FPS on a 60 Hz display.
function gifFrameDelay(){const requested=Math.max(16.67,Math.min(1200,Number($("frameDelay")?.value)||180));return Math.max(20,Math.round(requested/10)*10)}
async function exportGif(){const urls=state.frames.length?state.frames:[state.imageUrl];if(!urls[0]){status("Create animation frames first.",true);return}if(!window.GIF){status("GIF encoder did not load. Refresh the page and try again.",true);return}status("Preparing GIF…");const images=await Promise.all(urls.map(src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src})));const w=Math.max(...images.map(i=>i.naturalWidth)),h=Math.max(...images.map(i=>i.naturalHeight));const gif=new GIF({workers:2,quality:10,width:w,height:h,workerScript:"./vendor/gif.worker.js"});images.forEach(i=>{const c=document.createElement("canvas");c.width=w;c.height=h;c.getContext("2d").drawImage(i,0,0,w,h);gif.addFrame(c,{copy:true,delay:gifFrameDelay()})});gif.on("finished",blob=>{downloadBlob(blob,"animation.gif");status("GIF exported.")});gif.on("progress",p=>status("Encoding GIF… "+Math.round(p*100)+"%"));gif.render()}
function projectDb(){return new Promise((resolve,reject)=>{const databaseName=libraryUserId==="guest"?"AIArtStudioProjects":"AIArtStudioProjects_user_"+libraryUserId.replace(/[^a-zA-Z0-9_-]/g,"_");const req=indexedDB.open(databaseName,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains("projects"))req.result.createObjectStore("projects",{keyPath:"id"})};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function projectSnapshot(id,name){
 captureManualFrame();
 return {id,name:name||$("projectName").value||"Untitled project",prompt:$("localPixelPrompt")?.value||"",frames:state.frames.slice(),frameIndex:state.frameIndex,preview:state.imageUrl,rig:window.AICharacterRig?.getSnapshot?.()||null,savedAt:Date.now()};
}
async function writeProject(data){
 const db=await projectDb();
 await new Promise((resolve,reject)=>{const tx=db.transaction("projects","readwrite");tx.objectStore("projects").put(data);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error("Project save was cancelled."))});
 db.close();
}
function scheduleAutosave(){
 if(autosaveTimer)clearTimeout(autosaveTimer);
 autosaveTimer=setTimeout(async()=>{
  if(!state.imageUrl&&!state.frames.length)return;
  try{const id=currentProjectId||"autosave-recovery";const data=projectSnapshot(id,currentProjectId?undefined:"Recovery draft");data.isRecovery=!currentProjectId;await writeProject(data)}
  catch(error){status("Autosave failed: "+(error.message||"browser storage unavailable."),true)}
 },650);
}
async function startNewProject(){
 stopManualPlayback();currentProjectId=null;state.frames=[];state.frameIndex=0;state.imageUrl="";window.AICharacterRig?.clear?.();
 const canvas=$("pixelCanvas");if(canvas){canvas.hidden=true;canvas.getContext("2d").clearRect(0,0,canvas.width,canvas.height)}
 const image=$("resultImage");if(image){image.hidden=true;image.removeAttribute("src")}
 $("resultEmpty").hidden=false;$("frameStrip").innerHTML="";$("projectName").value="Untitled project";$("localPixelPrompt").value="";
 try{const db=await projectDb();await new Promise((resolve,reject)=>{const tx=db.transaction("projects","readwrite");tx.objectStore("projects").delete("autosave-recovery");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close()}catch(error){status("New project started, but recovery cleanup failed: "+error.message,true);return}
 status("New project started. Your saved projects remain in the library.");
}
async function saveProject(){
 try{
  currentProjectId=currentProjectId||("project-"+Date.now()+"-"+Math.random().toString(36).slice(2,7));
  await writeProject(projectSnapshot(currentProjectId));
  const db=await projectDb();
  await new Promise((resolve,reject)=>{const tx=db.transaction("projects","readwrite");tx.objectStore("projects").delete("autosave-recovery");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});
  db.close();status("Project saved. Future saves update this project instead of creating duplicates.");await loadProjects();
 }catch(e){status("Could not save project: "+(e.message||"browser storage unavailable."),true)}
}
async function loadProjects(){
 const host=$("savedProjects");if(!host)return;host.textContent="Loading projects…";let all=[];
 try{const db=await projectDb();all=await new Promise((resolve,reject)=>{const tx=db.transaction("projects","readonly"),req=tx.objectStore("projects").getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error)});db.close()}
 catch(e){host.textContent="Project library unavailable: "+e.message;return}
 all=all.filter(p=>p.id!=="autosave-recovery").sort((a,b)=>b.savedAt-a.savedAt);host.innerHTML="";
 if(!all.length){host.textContent="No saved projects yet.";return}
 all.forEach(p=>{const b=document.createElement("button");b.className="saved-project";b.textContent=p.name+" · "+new Date(p.savedAt).toLocaleDateString();b.onclick=async()=>{currentProjectId=p.id;$("projectName").value=p.name;if($("localPixelPrompt"))$("localPixelPrompt").value=p.prompt||"";state.frames=Array.isArray(p.frames)?p.frames.slice():[];state.frameIndex=Math.min(p.frameIndex||0,Math.max(0,state.frames.length-1));state.imageUrl=p.preview||state.frames[state.frameIndex]||"";renderFrames();if(state.imageUrl)showImage(state.imageUrl);if(p.rig&&window.AICharacterRig?.loadSnapshot)await window.AICharacterRig.loadSnapshot(p.rig);else window.AICharacterRig?.clear?.();status("Project loaded. Changes will autosave to this project.")};host.append(b)});
}
async function restoreRecovery(){
 try{
  const db=await projectDb();const recovery=await new Promise((resolve,reject)=>{const tx=db.transaction("projects","readonly"),req=tx.objectStore("projects").get("autosave-recovery");req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error)});db.close();
  if(!recovery||(!recovery.preview&&!recovery.frames?.length))return false;
  currentProjectId=null;$("projectName").value=recovery.name||"Recovered draft";if($("localPixelPrompt"))$("localPixelPrompt").value=recovery.prompt||"";
  state.frames=Array.isArray(recovery.frames)?recovery.frames.slice():[];state.frameIndex=Math.min(recovery.frameIndex||0,Math.max(0,state.frames.length-1));state.imageUrl=recovery.preview||state.frames[state.frameIndex]||"";renderFrames();if(state.imageUrl)showImage(state.imageUrl);if(recovery.rig&&window.AICharacterRig?.loadSnapshot)await window.AICharacterRig.loadSnapshot(recovery.rig);else window.AICharacterRig?.clear?.();
  status("Recovered your last autosaved draft. Save it to add it to your project library.");return true;
 }catch(error){status("Could not check recovery data: "+(error.message||error),true);return false}
}
function captureManualFrame(){const canvas=$("pixelCanvas");if(previewOnly)return;if(canvas&&!canvas.hidden&&canvas.width&&state.frames.length)state.frames[state.frameIndex]=canvas.toDataURL("image/png")}
function updateManualFrameLabel(){const label=$("manualFrameLabel");if(label)label.textContent=state.frames.length?"Frame "+(state.frameIndex+1)+" / "+state.frames.length:"No frames yet"}
function selectManualFrame(index){stopManualPlayback();captureManualFrame();if(!state.frames.length)return;state.frameIndex=(index+state.frames.length)%state.frames.length;showImage(state.frames[state.frameIndex]);renderFrames();scheduleAutosave()}
function addManualFrame(duplicate){stopManualPlayback();captureManualFrame();const canvas=$("pixelCanvas");if(!canvas.width||canvas.hidden){status("Import or open a drawing first.",true);return}const src=duplicate?canvas.toDataURL("image/png"):(()=>{const c=document.createElement("canvas");c.width=canvas.width;c.height=canvas.height;return c.toDataURL("image/png")})();state.frames.splice(state.frameIndex+1,0,src);state.frameIndex++;showImage(src);renderFrames();scheduleAutosave();status(duplicate?"Frame duplicated.":"Blank frame added.")}
function deleteManualFrame(){stopManualPlayback();if(!state.frames.length)return;if(state.frames.length===1){const c=document.createElement("canvas");c.width=$("pixelCanvas").width||64;c.height=$("pixelCanvas").height||64;state.frames=[c.toDataURL("image/png")];state.frameIndex=0}else{state.frames.splice(state.frameIndex,1);state.frameIndex=Math.min(state.frameIndex,state.frames.length-1)}showImage(state.frames[state.frameIndex]);renderFrames();scheduleAutosave();status("Frame deleted.")}
async function createStillMotionFrames(){
 stopManualPlayback();
 captureManualFrame();
 const source=state.frames[state.frameIndex]||state.imageUrl;
 if(!source){status("Draw or import a frame first.",true);return}
 const button=$("createStillMotionBtn"),motionStatus=$("stillMotionStatus");
 if(button)button.disabled=true;
 if(motionStatus)motionStatus.textContent="Preparing your drawing…";
 try{
  const image=await preloadAnimationFrame(source);
  const width=image.naturalWidth,height=image.naturalHeight;
  const count=Math.max(2,Math.min(60,Number($("stillMotionFrameCount").value)||6));
  const motion=$("stillMotionType").value||"bounce";
  const frames=[];
  for(let i=0;i<count;i++){
   const phase=(i/count)*Math.PI*2;
   const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
   const context=canvas.getContext("2d");
   let x=0,y=0,rotation=0,scale=1;
   if(motion==="bounce")y=-Math.abs(Math.sin(phase))*height*.09;
   else if(motion==="float")y=Math.sin(phase)*height*.055;
   else if(motion==="shake"){x=Math.sin(phase*2)*width*.045;rotation=Math.sin(phase*2)*.035}
   else if(motion==="pulse")scale=1+Math.sin(phase)*.055;
   else if(motion==="tilt")rotation=Math.sin(phase)*.11;
   else if(motion==="walk"){x=Math.sin(phase)*width*.035;y=-Math.abs(Math.sin(phase*2))*height*.055;rotation=Math.sin(phase)*.025}
   context.translate(width/2+x,height/2+y);
   context.rotate(rotation);
   context.scale(scale,scale);
   context.drawImage(image,-width/2,-height/2,width,height);
   frames.push(canvas.toDataURL("image/png"));
  }
  state.frames=frames;state.frameIndex=0;showImage(frames[0]);renderFrames();scheduleAutosave();
  const message="Created "+count+" "+motion+" motion frames from your drawing. Preview them, edit individual frames, or export a GIF.";
  if(motionStatus)motionStatus.textContent=message;
  status(message);
 }catch(error){
  const message="Could not create motion frames: "+(error.message||error);
  if(motionStatus)motionStatus.textContent=message;
  status(message,true);
 }finally{if(button)button.disabled=false}
}
function stopManualPlayback(){
 if(manualPlayback){
  if(manualPlayback.raf)cancelAnimationFrame(manualPlayback.raf);
  manualPlayback.cancelled=true;
  manualPlayback=null;
 }
 const button=$("manualPlayBtn");
 if(button){button.textContent="▶ Preview animation";button.disabled=false}
}
function preloadAnimationFrame(src){
 return new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>reject(new Error("One of the animation frames could not be loaded."));
  image.src=src;
  if(image.complete&&image.naturalWidth)resolve(image);
 });
}
function drawPlaybackFrame(index,images){
 const canvas=$("pixelCanvas"),image=images[index];
 if(!canvas||!image)return;
 if(canvas.width!==image.naturalWidth||canvas.height!==image.naturalHeight){
  canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
 }
 const context=canvas.getContext("2d");
 context.clearRect(0,0,canvas.width,canvas.height);
 context.drawImage(image,0,0);
 canvas.hidden=false;
 state.frameIndex=index;
 state.imageUrl=state.frames[index];
 const preview=$("resultEmpty");if(preview)preview.hidden=true;
 const result=$("resultImage");if(result)result.hidden=true;
 const strip=$("frameStrip");
 if(strip)strip.querySelectorAll(".frame-thumb").forEach((button,i)=>button.classList.toggle("active",i===index));
 updateManualFrameLabel();
 updateOnionSkin();
}
async function toggleManualPlayback(){
 if(manualPlayback){stopManualPlayback();return}
 captureManualFrame();
 if(state.frames.length<2){status("Add at least two frames to preview animation.",true);return}
 const playback={timer:null,cancelled:false};
 manualPlayback=playback;
 const button=$("manualPlayBtn");
 if(button){button.textContent="Preparing animation…";button.disabled=true}
 status("Preparing "+state.frames.length+" animation frames…");
 try{
  // Preload every frame before playback. This prevents image decoding from
  // racing the timer and skipping frames on slower computers.
  const sources=state.frames.slice();
  const images=await Promise.all(sources.map(preloadAnimationFrame));
  if(manualPlayback!==playback||playback.cancelled)return;
  let index=state.frameIndex%sources.length;
  drawPlaybackFrame(index,images);
  // requestAnimationFrame follows the display refresh. 16.67 ms targets
  // 60 FPS on a 60 Hz display; slower displays/devices naturally run slower.
  const frameDuration=Math.max(16.67,Math.min(1200,Number($("frameDelay").value)||16.67));
  if(button){button.textContent="■ Stop preview";button.disabled=false}
  const fps=Math.round(1000/frameDuration);
  status("Playing "+sources.length+" frames at up to "+fps+" FPS. Playback loops until stopped.");
  let previousTime=0,accumulator=0;
  const tick=timestamp=>{
   if(manualPlayback!==playback)return;
   if(!previousTime)previousTime=timestamp;
   accumulator+=Math.min(100,timestamp-previousTime);
   previousTime=timestamp;
   while(accumulator>=frameDuration){
    index=(index+1)%sources.length;
    drawPlaybackFrame(index,images);
    accumulator-=frameDuration;
   }
   playback.raf=requestAnimationFrame(tick);
  };
  playback.raf=requestAnimationFrame(tick);
 }catch(error){
  if(manualPlayback===playback){
   manualPlayback=null;
   if(button){button.textContent="▶ Preview animation";button.disabled=false}
   status("Could not play animation: "+(error.message||error),true);
  }
 }
}
function initPixelTools(){
 const canvas=$("pixelCanvas");if(!canvas)return;
 let active="pencil",painting=false,last=null,origin=null,moveData=null,moveStart=null,history=[],future=[];
 const ctx=()=>canvas.getContext("2d",{willReadFrequently:true});
 function point(e){const r=canvas.getBoundingClientRect();return{x:Math.max(0,Math.min(canvas.width-1,Math.floor((e.clientX-r.left)*canvas.width/r.width))),y:Math.max(0,Math.min(canvas.height-1,Math.floor((e.clientY-r.top)*canvas.height/r.height)))}}
 function brushSize(){return Math.max(1,Math.min(64,Number($("pixelBrush").value)||1))}
 function remember(){history.push(ctx().getImageData(0,0,canvas.width,canvas.height));if(history.length>40)history.shift();future=[]}
 function stamp(p){const c=ctx(),size=brushSize(),x=p.x-Math.floor(size/2),y=p.y-Math.floor(size/2);if(active==="eraser")c.clearRect(x,y,size,size);else{c.fillStyle=$("pixelColor").value;c.fillRect(x,y,size,size)}}
 function line(a,b){let x=a.x,y=a.y,dx=Math.abs(b.x-a.x),sx=a.x<b.x?1:-1,dy=-Math.abs(b.y-a.y),sy=a.y<b.y?1:-1,err=dx+dy;while(true){stamp({x,y});if(x===b.x&&y===b.y)break;const e=2*err;if(e>=dy){err+=dy;x+=sx}if(e<=dx){err+=dx;y+=sy}}}
 function floodFill(x,y){const c=ctx(),im=c.getImageData(0,0,canvas.width,canvas.height),d=im.data,i=(y*canvas.width+x)*4,target=Array.from(d.slice(i,i+4)),hex=$("pixelColor").value,colour=[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16),255];if(target.every((v,j)=>v===colour[j]))return;const stack=[[x,y]],seen=new Uint8Array(canvas.width*canvas.height);while(stack.length){const p=stack.pop(),px=p[0],py=p[1];if(px<0||py<0||px>=canvas.width||py>=canvas.height)continue;const k=py*canvas.width+px;if(seen[k])continue;seen[k]=1;const q=k*4;if(d[q]!==target[0]||d[q+1]!==target[1]||d[q+2]!==target[2]||d[q+3]!==target[3])continue;d.set(colour,q);stack.push([px+1,py],[px-1,py],[px,py+1],[px,py-1])}c.putImageData(im,0,0)}
 function commit(){state.imageUrl=canvas.toDataURL("image/png");if(previewOnly){state.frames=[state.imageUrl];state.frameIndex=0;previewOnly=false}else if(state.frames.length)state.frames[state.frameIndex]=state.imageUrl;else state.frames=[state.imageUrl];renderFrames();scheduleAutosave()}
 function setTool(name){active=name;document.querySelectorAll("[data-pixel-tool]").forEach(b=>b.classList.toggle("active",b.dataset.pixelTool===name));const labels={pencil:"Pencil selected.",eraser:"Eraser selected.",move:"Move tool: drag the drawing to reposition it.",fill:"Bucket fill selected.",eyedropper:"Pick a colour from the canvas.",line:"Line tool selected.",rect:"Rectangle tool selected.",ellipse:"Ellipse tool selected."};status(labels[name]||"Drawing tool selected.")}
 document.querySelectorAll("[data-pixel-tool]").forEach(b=>b.onclick=()=>setTool(b.dataset.pixelTool));
 canvas.addEventListener("pointerdown",e=>{if(canvas.hidden)return;if(manualPlayback)stopManualPlayback();e.preventDefault();const p=point(e);if(active==="eyedropper"){const a=ctx().getImageData(p.x,p.y,1,1).data;$("pixelColor").value="#"+Array.from(a).slice(0,3).map(v=>v.toString(16).padStart(2,"0")).join("");return}remember();painting=true;last=p;origin=p;canvas.setPointerCapture(e.pointerId);if(active==="move"){moveData=ctx().getImageData(0,0,canvas.width,canvas.height);moveStart=p}else if(active==="fill")floodFill(p.x,p.y);else if(active==="pencil"||active==="eraser")stamp(p)});
 canvas.addEventListener("pointermove",e=>{if(!painting)return;const p=point(e),c=ctx();if(active==="move"&&moveData){c.clearRect(0,0,canvas.width,canvas.height);c.putImageData(moveData,p.x-moveStart.x,p.y-moveStart.y);return}if(active==="pencil"||active==="eraser")line(last,p);last=p});
 canvas.addEventListener("pointerup",e=>{if(!painting)return;const p=point(e);if(active==="line")line(origin,p);if(active==="rect"){const c=ctx();c.strokeStyle=$("pixelColor").value;c.lineWidth=1;c.strokeRect(origin.x+.5,origin.y+.5,p.x-origin.x,p.y-origin.y)}if(active==="ellipse"){const c=ctx();c.strokeStyle=$("pixelColor").value;c.lineWidth=1;c.beginPath();c.ellipse((origin.x+p.x)/2,(origin.y+p.y)/2,Math.abs(p.x-origin.x)/2,Math.abs(p.y-origin.y)/2,0,0,Math.PI*2);c.stroke()}painting=false;moveData=null;moveStart=null;commit()});
 canvas.addEventListener("pointercancel",()=>{painting=false;moveData=null;moveStart=null});
 $("pixelUndo").onclick=()=>{if(!history.length)return;future.push(ctx().getImageData(0,0,canvas.width,canvas.height));ctx().putImageData(history.pop(),0,0);commit()};
 $("pixelRedo").onclick=()=>{if(!future.length)return;history.push(ctx().getImageData(0,0,canvas.width,canvas.height));ctx().putImageData(future.pop(),0,0);commit()};
 window.addEventListener("keydown",event=>{
  if(!(event.ctrlKey||event.metaKey)||event.altKey)return;
  const target=event.target;
  if(target&&/INPUT|TEXTAREA|SELECT/.test(target.tagName))return;
  if(event.key.toLowerCase()==="z"){event.preventDefault();$("pixelUndo").click()}
  else if(event.key.toLowerCase()==="y"||(event.shiftKey&&event.key.toLowerCase()==="z")){event.preventDefault();$("pixelRedo").click()}
 });
 $("resizePixelCanvas").onclick=async()=>{const w=Number($("pixelWidth").value),h=Number($("pixelHeight").value);if(!Number.isInteger(w)||!Number.isInteger(h)||w<8||h<8||w>512||h>512){status("Canvas dimensions must be between 8 and 512 pixels.",true);return}captureManualFrame();const sources=state.frames.length?state.frames.slice():[canvas.toDataURL("image/png")];try{const resized=await Promise.all(sources.map(src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");x.imageSmoothingEnabled=false;x.drawImage(im,0,0,w,h);resolve(c.toDataURL("image/png"))};im.onerror=reject;im.src=src})));state.frames=resized;state.frameIndex=Math.min(state.frameIndex,resized.length-1);showImage(state.frames[state.frameIndex]);renderFrames();history=[];future=[];scheduleAutosave();status("Resized all "+resized.length+" frame(s) to "+w+" × "+h+" pixels.")}catch(e){status("Could not resize the frames.",true)}};
 $("manualNewCanvasBtn").onclick=()=>{const w=Math.max(8,Math.min(512,Number($("pixelWidth").value)||64)),h=Math.max(8,Math.min(512,Number($("pixelHeight").value)||64));if(manualPlayback)stopManualPlayback();const blank=document.createElement("canvas");blank.width=w;blank.height=h;const src=blank.toDataURL("image/png");state.frameIndex=0;state.frames=[src];showImage(src);renderFrames();history=[];future=[];scheduleAutosave();status("New blank "+w+" × "+h+" pixel canvas. Draw anything — no API key required.")};
 $("manualImportBtn").onclick=()=>$("manualImageUpload").click();
 $("manualImageUpload").addEventListener("change",ev=>{const file=ev.target.files&&ev.target.files[0];if(!file)return;if(!file.type.startsWith("image/")){status("Choose a PNG, JPG, WEBP or other image file.",true);return}const reader=new FileReader();reader.onload=()=>{state.frameIndex=0;state.frames=[String(reader.result)];showImage(state.frames[0]);renderFrames();history=[];future=[];scheduleAutosave();status("Your drawing is loaded. Edit it, move it, or add animation frames — no AI needed.")};reader.onerror=()=>status("Could not open that image file.",true);reader.readAsDataURL(file);ev.target.value=""});
 $("manualAddFrame").onclick=()=>addManualFrame(false);
 $("manualDuplicateFrame").onclick=()=>addManualFrame(true);
 $("manualDeleteFrame").onclick=deleteManualFrame;
 $("createStillMotionBtn").onclick=createStillMotionFrames;
 $("manualPrevFrame").onclick=()=>selectManualFrame(state.frameIndex-1);
 $("manualNextFrame").onclick=()=>selectManualFrame(state.frameIndex+1);
 $("manualPlayBtn").onclick=toggleManualPlayback;$("manualStopBtn")&&($("manualStopBtn").onclick=stopManualPlayback);$("onionSkinToggle")&&($("onionSkinToggle").onclick=()=>{state.onionSkin=!state.onionSkin;$("onionSkinToggle").textContent="◎ Onion skin: "+(state.onionSkin?"on":"off");$("onionSkinToggle").setAttribute("aria-pressed",String(state.onionSkin));updateOnionSkin()});
}

async function init(){$("exportPngBtn").onclick=exportPng;$("exportSheetBtn").onclick=exportSheet;$("exportGifBtn").onclick=exportGif;$("newProjectBtn").onclick=startNewProject;$("saveProjectBtn").onclick=saveProject;$("refreshProjectsBtn").onclick=loadProjects;$("projectName").value=state.projectName;initPixelTools();await loadProjects();const recovered=await restoreRecovery();if(!recovered)status("Ready. Local generation, drawing, animation and exports do not use paid APIs.");}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
window.AIArtEngine={state,exportSheet,exportGif,setLibraryUser(userId){const next=String(userId||"guest").slice(0,120);if(next===libraryUserId)return Promise.resolve();libraryUserId=next;currentProjectId=null;state.frames=[];state.frameIndex=0;state.imageUrl="";const canvas=$("pixelCanvas");if(canvas)canvas.hidden=true;const image=$("resultImage");if(image){image.hidden=true;image.removeAttribute("src")}if($("resultEmpty"))$("resultEmpty").hidden=false;if($("frameStrip"))$("frameStrip").replaceChildren();$("projectName").value="Untitled project";return loadProjects().then(restoreRecovery)},previewLocalImage(url){const previous=state.imageUrl;showImage(url);state.imageUrl=previous;previewOnly=true},loadLocalImage(url){showImage(url);state.frames=[url];state.frameIndex=0;renderFrames();scheduleAutosave()},loadLocalFrames(frames){state.frames=frames.slice();state.frameIndex=0;showImage(state.frames[0]);renderFrames();scheduleAutosave();status("Local animation frames ready — no API credits used.")},touchProject(){scheduleAutosave()}};
})();