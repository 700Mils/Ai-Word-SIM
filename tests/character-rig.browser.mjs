import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const page=await browser.newPage();
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
try{
 await page.goto("http://127.0.0.1:4173/ai-art-studio.html",{waitUntil:"domcontentloaded"});
 await page.locator("#artStatus").waitFor();
 await page.locator("#manualNewCanvasBtn").click();
 const partData=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=16;c.height=16;const x=c.getContext("2d");x.fillStyle="#ff0000";x.fillRect(4,0,8,16);return c.toDataURL("image/png").split(",")[1]});
 await page.locator("#rigPartUpload").setInputFiles([{name:"torso.png",mimeType:"image/png",buffer:Buffer.from(partData,"base64")},{name:"arm.png",mimeType:"image/png",buffer:Buffer.from(partData,"base64")}]);
 await page.waitForFunction(()=>window.AICharacterRig?.getParts().length===2);
 assert.equal(await page.locator("#rigSelectedPart option").count(),2);
 await page.locator("#rigPartRotation").evaluate(el=>{el.value="45";el.dispatchEvent(new Event("input",{bubbles:true}))});
 assert.equal(await page.evaluate(()=>window.AICharacterRig.getParts()[1].rotation),45);
 await page.locator("#rigPivotX").fill("8");
 await page.locator("#rigPivotY").fill("2");
 assert.deepEqual(await page.evaluate(()=>{const p=window.AICharacterRig.getParts()[1];return [p.pivotX,p.pivotY]}),[8,2]);
 for(const motion of ["idle","walk","run","jump","wave","dance"]){
  const frame=await page.evaluate(m=>window.AICharacterRig.renderFrame(0.25,m),motion);
  assert.ok(frame.startsWith("data:image/png;base64,"),motion+" should render a PNG frame");
 }
 await page.locator("#rigMotion").selectOption("walk");
 await page.locator("#rigFrameCount").selectOption("24");
 await page.locator("#rigGenerateAnimation").click();
 await page.waitForFunction(()=>window.AIArtEngine?.state.frames.length===24,{},{timeout:10000});
 const frames=await page.evaluate(()=>window.AIArtEngine.state.frames);
 assert.equal(frames.length,24);
 assert.ok(new Set(frames).size>1,"rigged animation must contain changing poses");
 await page.locator("#frameDelay").fill("16.67");
 await page.locator("#manualPlayBtn").click();
 await page.waitForFunction(()=>document.querySelector("#artStatus").textContent.includes("up to 60 FPS"),{},{timeout:5000});
 await page.locator("#manualStopBtn").click();
 // Auto-separate three disconnected opaque islands from one transparent PNG.
 await page.locator("#rigAutoSeparate").click();
 const separatedPng=await page.evaluate(()=>{
  const c=document.createElement("canvas");c.width=32;c.height=32;
  const x=c.getContext("2d");x.fillStyle="#ff0000";
  x.fillRect(2,2,5,5);x.fillRect(14,3,5,7);x.fillRect(8,20,6,6);
  return c.toDataURL("image/png").split(",")[1];
 });
 await page.locator("#rigPartUpload").setInputFiles({name:"separated-character.png",mimeType:"image/png",buffer:Buffer.from(separatedPng,"base64")});
 await page.waitForFunction(()=>window.AICharacterRig?.getParts().length===5,{},{timeout:5000});
 const separatedParts=await page.evaluate(()=>window.AICharacterRig.getParts().slice(2));
 assert.equal(separatedParts.length,3,"three disconnected opaque regions should become three layers");
 await page.locator("#rigSelectedPart").selectOption("3");
 await page.locator("#rigPartName").fill("arm-left");
 assert.equal(await page.evaluate(()=>window.AICharacterRig.getParts()[3].name),"arm-left","layer names should be editable for motion mapping");
 await page.locator("#rigGenerateAnimation").click();
 await page.waitForFunction(()=>window.AIArtEngine?.state.frames.length===24,{},{timeout:10000});
 const timelineBeforePivot=await page.evaluate(()=>window.AIArtEngine.state.frames.slice());
 await page.locator("#rigPivotX").fill("2");
 assert.deepEqual(await page.evaluate(()=>window.AIArtEngine.state.frames),timelineBeforePivot,"editing a rig pivot must not overwrite or erase animation frames");
 await page.locator("#projectName").fill("Rig persistence test");
 await page.locator("#saveProjectBtn").click();
 await page.getByRole("button",{name:/Rig persistence test/}).waitFor({timeout:10000});
 await page.locator("#newProjectBtn").click();
 await page.waitForFunction(()=>document.querySelector("#artStatus").textContent.includes("New project started"),{},{timeout:5000});
 assert.equal(await page.evaluate(()=>window.AICharacterRig.getParts().length),0,"new projects should not retain the previous character rig");
 await page.getByRole("button",{name:/Rig persistence test/}).click();
 await page.waitForFunction(()=>window.AICharacterRig?.getParts().length===5,{},{timeout:5000});
 assert.equal(await page.evaluate(()=>window.AICharacterRig.getParts()[3].name),"arm-left","saved project should restore rig layer names");
 assert.equal(await page.evaluate(()=>window.AIArtEngine.state.frames.length),24,"saved project should restore generated animation frames");
 assert.deepEqual(separatedParts.map(p=>[p.width,p.height]),[[5,5],[5,7],[6,6]]);
 assert.deepEqual(errors,[]);
 console.log("PASS: independent transparent layers, transforms and 24-frame animation.");
}finally{await browser.close()}
