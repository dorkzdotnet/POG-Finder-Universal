const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function test(file){
 const html=fs.readFileSync(file,'utf8'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 assert.ok(html.includes('Toggle dual-polarity scanning (beta)'));
 assert.ok(html.includes('onlinePrice:true,dualPolarity:false'));
 assert.ok(html.includes("prefs.dualPolarity=$('dual-polarity-setting').checked;savePrefs()"));
 const parser=scripts.find(s=>s.includes('global.Pog='));
 const end=parser.indexOf('g.PogBarcode={')+parser.slice(parser.indexOf('g.PogBarcode={')).indexOf('})(globalThis);')+15;
 const app=scripts.find(s=>s.includes('function barcodePdf('));
 const ctx=vm.createContext({console,Blob,Map,Set,Uint8Array,Uint8ClampedArray});
 vm.runInContext(parser.slice(0,end),ctx);
 const range=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i);return app.slice(i,j)};
 vm.runInContext(range('let invertedScanCanvas=','const SCAN_GREEN_MS=')+range('function indexedCameraResult(','function cameraRejected(')+';globalThis.testDecode=decodeCanvas;globalThis.testIndexed=indexedCameraResult;',ctx);
 const known='123456789012',unknown='999999999999';
 const h={upc:'12345678901',sku:'1234567',page:1,location:'1',code:'A1',name:'Demo',crop:{x0:0,y0:0,x1:10,y1:10},row:{x0:0,y0:0,x1:10,y1:3},marks:[]};
 ctx.state={inline:{kind:'inline',hits:[h],map:ctx.Pog.makeMap([h])},planner:null};ctx.prefs={dualPolarity:false};
 // Generate genuine UPC-A and Code 128 samples at different contrast levels.
 const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
 const invert=s=>[...s].map(c=>c==='1'?'0':'1').join('');
 const upcBits=s=>'101'+[...s.slice(0,6)].map(c=>L[+c]).join('')+'01010'+[...s.slice(6)].map(c=>invert(L[+c])).join('')+'101';
 const codeBits=s=>ctx.PogBarcode.encodeNumeric(s).map((n,i)=>(i%2?'0':'1').repeat(n)).join('');
 function image(bits,reversed=false,low=0,high=255){
  const line='0'.repeat(12)+bits+'0'.repeat(12),width=line.length*4,height=36,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const bar=line[Math.floor(x/4)]==='1',p=(bar!==reversed)?low:high,i=(y*width+x)*4;
   data.set([p,p,p,255],i);
  }
  return {width,height,data};
 }
 let current,reads=0,nativeCalls=[],native=null,canvasCreates=0;
 ctx.scanCanvas={};ctx.scanCtx={getImageData(){reads++;return {...current,data:new Uint8ClampedArray(current.data)}}};
 ctx.nativeDetector=async()=>native;
 ctx.document={createElement(){canvasCreates++;return {getContext(){return {putImageData(img){assert.equal(img.data[3],255);assert.equal(img.data[0],255-current.data[0]);}}}}}};
 async function scan(img,enabled,detector=null){current=img;ctx.scanCanvas.width=img.width;ctx.scanCanvas.height=img.height;ctx.prefs.dualPolarity=enabled;native=detector;reads=0;nativeCalls=[];return ctx.testDecode()}
 const match=results=>ctx.testIndexed(results)?.rawValue;
 for(const bits of [upcBits(known),codeBits(known)]){
  assert.equal(match(await scan(image(bits),false)),known);
  assert.equal(match(await scan(image(bits),true)),known);
  assert.equal(match(await scan(image(bits,true),false)),undefined);
  assert.equal(match(await scan(image(bits,true),true)),known);
  assert.equal(match(await scan(image(bits,true,42,188),true)),known);
 }
 assert.equal(match(await scan(image(codeBits(unknown),true),true)),undefined,'never accept an unindexed decoded result');
 const detector={async detect(canvas){nativeCalls.push(canvas);return [{rawValue:known,format:'upc_a'}]}};
 assert.equal(match(await scan(image(upcBits(known)),true,detector)),known);
 assert.equal(reads,0,'known native decode must not read or invert pixels');
 assert.equal(nativeCalls.length,1);
 const miss={async detect(canvas){nativeCalls.push(canvas);return [{rawValue:unknown,format:'code_128'}]}};
 assert.equal(match(await scan(image(upcBits(known),true),true,miss)),known,'unindexed native decode must not suppress the inverted match');
 assert.equal(nativeCalls.length,1,'known software match avoids a second native pass');
 // Stub platform-only decode for a barcode format the custom decoder cannot recognize.
 const nativeOnly={async detect(canvas){nativeCalls.push(canvas);return canvas===ctx.scanCanvas?[]:[{rawValue:known,format:'itf'}]}};
 const blank=image('0'.repeat(90),true);
 assert.equal(match(await scan(blank,false,nativeOnly)),undefined);
 assert.equal(nativeCalls.length,1);
 assert.equal(match(await scan(blank,true,nativeOnly)),known);
 assert.equal(nativeCalls.length,2);assert.equal(canvasCreates,1);
 console.log('Dual-polarity: off default, UPC-A/Code 128 normal and negative fixtures, lower contrast, normal priority, index gate, native fallback passed');
}
module.exports=test;
if(require.main===module)test(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1});
