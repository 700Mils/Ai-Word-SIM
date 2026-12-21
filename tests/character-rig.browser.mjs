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
 await page.locator("#rigMotion").selectOption("walk");
 await page.locator("#rigFrameCount").selectOption("24");
 await page.locator("#rigGenerateAnimation").click();
 await page.waitForFunction(()=>window.AIArtEngine?.state.frames.length===24,{},{timeout:10000});
 const frames=await page.evaluate(()=>window.AIArtEngine.state.frames);
 assert.equal(frames.length,24);
 assert.ok(new Set(frames).size>1,"rigged animation must contain changing poses");
 assert.deepEqual(errors,[]);
 console.log("PASS: independent transparent layers, transforms and 24-frame animation.");
}finally{await browser.close()}
