const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
// Regression: portrait preference plus a vertical fallback, and only Hybrid's ambient shade is halved.
const manifest=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../manifest.webmanifest'),'utf8'));
assert.equal(manifest.orientation,'portrait');
assert(/main\{[^}]*display:flex;flex-direction:column/.test(html));
assert(!/main\{[^}]*display:grid/.test(html));
assert(html.includes('@media(orientation:landscape) and (max-height:680px)'));
assert(html.includes("orientation.lock('portrait')"));
const hybrid=html.slice(html.indexOf(' if(hybrid){',html.indexOf('function drawNeonSpot(')),html.indexOf(' }else ctx.drawImage(dark',html.indexOf('function drawNeonSpot(')));
assert(hybrid.includes("rgba(0,0,0,.2835)")&&hybrid.includes("rgba(0,0,0,.0516)")&&hybrid.includes("rgba(0,0,0,.6711)"));
// Execute the real preference initializer and prove that old explicit modes remain intact.
const prefStart=html.indexOf('let prefs={arcade:true'),prefEnd=html.indexOf('const storage=',prefStart);
const initialPrefs=s=>vm.runInNewContext(html.slice(prefStart,prefEnd)+';prefs',{matchMedia:()=>({matches:false}),localStorage:{getItem:()=>s}});
assert.equal(initialPrefs(null).spotStyle,'hybrid');
assert.equal(initialPrefs('{"spotStyle":"classic"}').spotStyle,'classic');
assert.equal(initialPrefs('{"spotStyle":"neon"}').spotStyle,'neon');
assert.equal(initialPrefs('{"spotStyle":"negative"}').spotStyle,'negative');
assert.equal(initialPrefs('{"spot":false}').spot,false);
assert.equal(initialPrefs('{"spotStyle":"invalid"}').spotStyle,'hybrid');
for(const [a,b] of [[0,0],[.06,.0516],[.78,.6711]]) {
 const old=1-(1-.315)*(1-a), updated=1-(1-.2835)*(1-b);
 assert(Math.abs(updated/old-.9)<.001);
}
// Camera UX regression: no photo picker or stale click handler; live auto-scanning remains wired.
assert(!html.includes('id="take-photo"')&&!html.includes('id="photo"')&&!html.includes('photoScan('));
assert(!html.includes('Scan photo'));
const cameraMarkup=html.slice(html.indexOf('id="camera-modal"'),html.indexOf('id="licenses-modal"'));
assert(cameraMarkup.includes('Scans automatically.')&&cameraMarkup.includes('id="flash"')&&cameraMarkup.includes('id="retry-camera"'));
assert(html.includes('id="type"')&&html.includes('Check camera permissions and retry, or close and use Type.'));
assert(html.includes("button('camera',openScanCamera)")&&html.includes('await acceptCameraResult(indexed,token)'));
const start=html.indexOf('let priceSeq=0,priceController=null,priceShownSku='),end=html.indexOf('function barcodePayload(',start);
assert(start>=0&&end>start);
const src=html.slice(start,end);
const sku='5349789',other='5320636',make=(id,current,original=current,sale=null,expires=null)=>({data:{variants:{[id]:{priceData:{current,original,sale},price:{original,sale,saleValidUntil:expires}}}}});
const sale=make(sku,107.99,114.99,107.99,'2099-01-01T00:00:00Z'),regular=make(other,39.99);
let calls=[],pending=[];
const el={hidden:true,title:'',children:[],replaceChildren(...children){this.children=children;},setAttribute(){},get textContent(){return this.children.map(c=>c.textContent).join(' ')}};
const prefs={onlinePrice:true};
const ctx=vm.createContext({$:()=>el,prefs,console,Intl,Date,AbortController,setTimeout,clearTimeout,document:{createElement:()=>({textContent:''})},fetch:(url,options)=>{
 calls.push({url,options});
 return new Promise((resolve,reject)=>{pending.push({resolve,reject})});
 }});
vm.runInContext(src+';globalThis.h={priceUrl,exactPrice,freshPriceResponse,clearPrice,updatePrice};',ctx);
const h=ctx.h;
// Check the actual shipped HTML policy, not just the mocked fetch implementation.
const csp=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i)?.[1];
assert(csp,'Application must declare a Content Security Policy');
const connect=csp.split(';').map(s=>s.trim().split(/\s+/)).find(parts=>parts[0]==='connect-src');
assert(connect,'Application must have an explicit connect-src');
assert(connect.includes(new URL(h.priceUrl(sku)).origin),'Live price relay origin must be allowed by the application CSP');
assert(!connect.includes('*')&&!connect.includes('https:'),'Do not broadly allow arbitrary outbound connections');
const ok=(data,headers={'cache-control':'no-store, no-transform'})=>new Response(JSON.stringify(data),{status:200,headers});
function finish(data,headers){pending.shift().resolve(ok(data,headers))}
(async()=>{
 assert.equal(h.priceUrl(sku),'https://proxy.cors.dev/https://www.petsmart.ca/api/cwea/v2/product/5349789/base?locale=en-CA');
 assert.equal(h.priceUrl('5349789?url=evil'),null);
 assert.equal(h.exactPrice(sale,sku).current,107.99);assert.equal(h.exactPrice(sale,sku).onSale,true);
 assert.equal(h.exactPrice(regular,other).onSale,false);
 assert.equal(h.exactPrice(regular,sku),null);
 assert.equal(h.exactPrice(make(sku,'12.99'),sku),null);
 assert.equal(h.exactPrice(make(sku,NaN),sku),null);
 assert.equal(h.exactPrice(make(sku,15,14),sku),null);
 assert.equal(h.exactPrice(make(sku,9,10,8),sku),null);
 assert.equal(h.exactPrice(make(sku,9,10,9,'2020-01-01T00:00:00Z'),sku),null);
 assert(h.freshPriceResponse(ok(sale)));
 assert(!h.freshPriceResponse(ok(sale,{'cache-control':'max-age=300'})));
 assert(!h.freshPriceResponse(ok(sale,{'cache-control':'no-store','age':'5'})));
 let a=h.updatePrice(sku); assert.equal(el.textContent,'Checking… Online CAD');finish(sale);await a;
 assert(el.textContent.includes('$107.99'));assert(el.textContent.includes('Sale'));
 assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.cache,'no-store');assert.equal(calls[0].options.referrerPolicy,'no-referrer');
 // A rescan of the same SKU must make a fresh request and replace the old quote immediately.
 a=h.updatePrice(sku);assert.equal(calls.length,2);assert(!el.textContent.includes('$107.99'));finish(make(sku,109.99));await a;assert(el.textContent.includes('$109.99'));
 // Old responses cannot overwrite a newly selected product even if abort is ignored.
 a=h.updatePrice(sku); const stale=pending.shift();const b=h.updatePrice(other);assert(calls[2].options.signal.aborted);
 finish(regular);await b;stale.resolve(ok(sale));await a;assert(el.textContent.includes('$39.99'));assert(!el.textContent.includes('$107.99'));
 a=h.updatePrice(other);finish(regular,{'cache-control':'max-age=300'});await a;assert(el.textContent.includes('Price unavailable'));assert(!el.textContent.includes('$39.99'));
 a=h.updatePrice(other);pending.shift().resolve(new Response('error',{status:502}));await a;assert(el.textContent.includes('Price unavailable'));
 a=h.updatePrice(sku);const canceled=pending.shift();h.clearPrice();canceled.resolve(ok(sale));await a;assert(el.hidden);assert(!el.textContent.includes('$107.99'));
 prefs.onlinePrice=false;const count=calls.length;await h.updatePrice(other);assert.equal(calls.length,count);assert(el.hidden);
 prefs.onlinePrice=true;a=h.updatePrice(sku);pending.shift().resolve(new Response('limited',{status:429,headers:{'retry-after':'30'}}));await a;const limitedCount=calls.length;await h.updatePrice(other);assert.equal(calls.length,limitedCount);assert(el.textContent.includes('Price unavailable'));
 console.log('Live exact-SKU sale/current, no-store validation, no-cache rescans, stale-response cancellation, failure and opt-out tests passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
