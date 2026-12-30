const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const parser=scripts.find(s=>s.includes('global.Pog='));
const start=parser.indexOf('/* Offline scanline decoder');
const ctx={console,Blob,Map,Set,Uint8Array,Uint8ClampedArray,DOMParser:class{parseFromString(html){return {querySelectorAll(){return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>({textContent:m[1]}))}}}}};
vm.createContext(ctx);
// Parser and camera decoder are part of the same script; exclude unrelated app boot.
vm.runInContext(parser.slice(0,parser.indexOf('/* Safari')>start?parser.indexOf('/* Safari'):parser.indexOf('g.PogBarcode={')+parser.slice(parser.indexOf('g.PogBarcode={')).indexOf('})(globalThis);')+15),ctx);
const app=scripts.find(s=>s.includes('function barcodePdf('));
function range(from,to){let a=app.indexOf(from),b=app.indexOf(to,a);assert(a>=0&&b>a);return app.slice(a,b)}
vm.runInContext(range('function exactPrice(','function freshPriceResponse(')+range('function barcodePayload(','function exportPageBarcodes(')+range('function indexedCameraResult(','function cameraRejected(')+';globalThis.helpers={exactPrice,barcodePayload,collectPageRows,barcodePdf,indexedCameraResult};',ctx);
const h={upc:'12345678901',sku:'1234567',location:'1',dbkey:'1',page:1,code:'A1',name:'Demo product',crop:{x0:0,y0:0,x1:10,y1:10},row:{x0:0,y0:0,x1:10,y1:3},marks:[]};
const hits=[h,{...h,location:'2'},{...h,location:'2'}];
ctx.state={inline:{kind:'inline',hits,map:ctx.Pog.makeMap(hits)},planner:null};
const {barcodePayload,collectPageRows,barcodePdf,indexedCameraResult,exactPrice}=ctx.helpers;
assert.equal(barcodePayload(h.upc),'123456789012');
assert.equal(indexedCameraResult([{rawValue:'999999999999',format:'UPC_A'}]),undefined);
assert.equal(indexedCameraResult([{rawValue:'999999999999',format:'UPC_A'},{rawValue:'123456789012',format:'CODE_128'}]).rawValue,'123456789012');
assert.equal(collectPageRows(ctx.state.inline,1).length,2);
const price=(sku='1234567')=>({data:{variants:{[sku]:{priceData:{current:12.99,original:12.99,sale:null}}}}});
assert.equal(exactPrice(price(),'1234567').current,12.99);
assert.equal(exactPrice(price('7654321'),'1234567'),null);
const widths=ctx.PogBarcode.encodeNumeric('123456789012');const pixels=[...Array(40).fill(255)];widths.forEach((n,j)=>pixels.push(...Array(n*4).fill(j%2?255:0)));pixels.push(...Array(40).fill(255));
const height=32,width=pixels.length,data=new Uint8ClampedArray(width*height*4);
for(let y=0;y<height;y++)pixels.forEach((p,x)=>{const i=(y*width+x)*4;data.set([p,p,p,255],i)});
const decoded=ctx.PogBarcode.decodeImageData({width,height,data});
assert(decoded.some(d=>d.rawValue==='123456789012'),'generated Code 128 must round-trip through existing decoder');
(async()=>{const pdf=Buffer.from(await barcodePdf(collectPageRows(ctx.state.inline,1),'POG test').arrayBuffer());assert(pdf.toString().includes('Loc 1'));assert(pdf.toString().includes('Loc 2'));const xref=Number(pdf.toString().split('startxref\n')[1].split('\n')[0]);assert.equal(pdf.subarray(xref,xref+4).toString(),'xref');if(process.env.PDF_OUT)fs.writeFileSync(process.env.PDF_OUT,pdf);console.log('Indexed scanner gate, checksum, Code 128 roundtrip, duplicate homes, PDF xref, exact CAD price fixtures passed')})();
