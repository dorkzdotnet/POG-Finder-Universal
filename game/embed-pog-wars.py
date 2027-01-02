#!/usr/bin/env python3
"""Embed the shared POG WARS engine into the Universal self-contained deployment.
Also embed the interactive home carousel. The base index is kept unchanged (including embedded PDF.js, licensed assets and camera code).
"""
from pathlib import Path
import sys
src, dest = map(Path,sys.argv[1:3])
root=Path(__file__).parent
html=src.read_text(encoding='utf-8')
engine=(root/'pog-wars-leaderboard.js').read_text(encoding='utf-8')+'\n'+(root/'pog-wars.js').read_text(encoding='utf-8')
hook=(root/'universal-hook.js').read_text(encoding='utf-8')
orbit=(root/'home-orbit.js').read_text(encoding='utf-8')
orbit_css=(root/'home-orbit.css').read_text(encoding='utf-8')
assert '</script' not in orbit.lower() and '</style' not in orbit_css.lower()
assert html.count('</style></head>')==1
html=html.replace('</style></head>',orbit_css+'\n</style></head>',1)
mount="function modal(id,open){"
assert html.count(mount)==1
html=html.replace(mount,"const homeOrbit=PogHomeOrbit.mount($('home-showcase'),$('viewer'));\n"+mount,1)
sync="empty.classList.toggle('showcase-pause',document.hidden||manualInput||!!document.querySelector('.modal:not([hidden])'));"
assert html.count(sync)==1
html=html.replace(sync,sync+"\n homeOrbit.sync(enabled,enabled&&prefs.motion&&prefs.arcade,empty.classList.contains('showcase-pause'));",1)
# The base scanner stays unchanged; the deployed beta opt-in replaces just its decoding pass.
dual_hook=(root/'dual-polarity-hook.js').read_text(encoding='utf-8')
assert '</script' not in dual_hook.lower()
def replace_once(old,new):
    global html
    assert html.count(old)==1, 'Unexpected base scanner or settings markup'
    html=html.replace(old,new,1)
replace_once('<h3>Online price</h3>', '<h3>Camera</h3><label>Toggle dual-polarity scanning (beta) <input id="dual-polarity-setting" type="checkbox"></label><small>When enabled, also tries light bars on a dark background if no normal indexed barcode is found. Camera preview stays unchanged.</small><h3>Online price</h3>')
replace_once('onlinePrice:true};','onlinePrice:true,dualPolarity:false};')
replace_once("$('price-setting').checked=prefs.onlinePrice!==false;", "$('price-setting').checked=prefs.onlinePrice!==false;$('dual-polarity-setting').checked=prefs.dualPolarity===true;")
replace_once("$('price-setting').addEventListener('change',", "$('dual-polarity-setting').addEventListener('change',()=>{prefs.dualPolarity=$('dual-polarity-setting').checked;savePrefs()});\n$('price-setting').addEventListener('change',")

# Manual 7-digit SKUs use exact indexed SKU matching, never a truncated UPC.
replace_once(" const grouped=new Map();for(const h of all){const id=[h.kind,h.dbkey,h.sku,h.page", " return groupHits(all);\n}\nfunction lookupSku(raw,indices){const sku=String(raw??'').trim();if(!/^[0-9]{7}$/.test(sku))return [];return groupHits(indices.flatMap(src=>(src.hits||[]).filter(h=>h.sku===sku).map(h=>({...h,kind:src.kind}))));}\nfunction groupHits(all){\n const grouped=new Map();for(const h of all){const id=[h.kind,h.dbkey,h.sku,h.page")
replace_once("pageParse,lookup,makeMap};", "pageParse,lookup,lookupSku,makeMap};")
replace_once("aria-label=\"Barcode\"", "aria-label=\"SKU or barcode\"")
replace_once("function submit(value,format=''){", "function submit(value,format='',keyboard=true){")
replace_once("state.raw=raw;exitFull();if(!Pog.keysFromScan(raw,format).length){say('status','Enter a full 8–14 digit barcode');", "state.raw=raw;state.skuInput=keyboard&&/^[0-9]{7}$/.test(raw);exitFull();if(!state.skuInput&&!Pog.keysFromScan(raw,format).length){say('status','Enter a 7-digit SKU or full 8–14 digit barcode');")
replace_once("state.results=Pog.lookup(raw,format,['inline','planner'].filter(k=>state[k]).map(k=>state[k]));", "const indices=['inline','planner'].filter(k=>state[k]).map(k=>state[k]);state.results=state.skuInput?Pog.lookupSku(raw,indices):Pog.lookup(raw,format,indices);")
replace_once("'No matching UPC in the imported planograms. Scan another item or check your PDFs.'", "'No matching '+(state.skuInput?'SKU':'UPC')+' in the imported planograms. Scan another item or check your PDFs.'")
replace_once("h.note||'Barcode '+state.raw+' · Scan next item'", "h.note||(state.skuInput?'SKU ':'Barcode ')+state.raw+' · Scan next item'")
replace_once("closeCamera();submit(result.rawValue,result.format);", "closeCamera();submit(result.rawValue,result.format,false);")


# A dedicated manual input avoids iOS changing inputmode on an already focused scan field.
manual_css = """
#manual-modal{place-items:start center;padding-top:max(16px,calc(env(safe-area-inset-top) + 12px));}
#manual-modal .dialog{max-height:none}
#manual-form{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center}
#manual-code{min-width:0;width:100%;box-sizing:border-box;border:1px solid var(--outline);border-radius:9px;background:var(--bg);color:var(--white);font-size:20px;font-weight:650;padding:13px 12px;min-height:50px}
#manual-code::placeholder{color:var(--dim)}
#manual-go{min-width:78px;min-height:50px;background:var(--teal);color:#080b16;font-weight:750}
#manual-error{grid-column:1/-1;color:#ff999f;font-size:14px}
"""
manual_markup = '<div class="modal" id="manual-modal" hidden><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="manual-heading"><div class="dialog-head"><h2 id="manual-heading">Type SKU or UPC</h2><button type="button" class="dialog-close" data-close="manual-modal" aria-label="Cancel manual entry">×</button></div><div class="dialog-body"><form id="manual-form" novalidate><input id="manual-code" type="text" inputmode="numeric" enterkeyhint="go" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="7-digit SKU or full UPC" placeholder="SKU or UPC" aria-describedby="manual-error"><button id="manual-go" type="submit">Go</button><div id="manual-error" role="status" hidden></div></form></div></div></div>'
replace_once('</style></head>',manual_css+'\n</style></head>')
replace_once('<div class="modal" id="settings-modal"',manual_markup+'<div class="modal" id="settings-modal"')
replace_once("function modal(id,open){const el=$(id)", "function modal(id,open){if(id==='manual-modal'&&!open){manualInput=false;manualKeyboardOpen=false;manualViewport=null;if(document.activeElement===$('manual-code'))$('manual-code').blur();}const el=$(id)")
manual_handler = r"""
// Keep the physical scanner input and its inputmode=none separate from the phone keyboard.
const iosManualDone=/iPad|iPhone|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let manualKeyboardOpen=false,manualViewport=null;
function validManualCode(raw){return /^[0-9]{7}$/.test(raw)||Pog.keysFromScan(raw).length>0}
function finishManual(fromDismiss=false){
 if(!manualInput||$('manual-modal').hidden||state.busy)return;
 const raw=$('manual-code').value.trim();
 if(!validManualCode(raw)){
  if(!fromDismiss){say('manual-error','Enter a 7-digit SKU or full 8–14 digit barcode.');show('manual-error');$('manual-code').focus()}
  return;
 }
 // Close first so the blur/viewport events produced by closing cannot submit twice.
 modal('manual-modal',false);submit(raw);
}
function startManual(){
 if(state.busy||!$('manual-modal').hidden)return;
 const input=$('manual-code'),scan=$('scan');
 manualInput=true;manualKeyboardOpen=false;
 const vv=window.visualViewport;
 manualViewport=vv?{width:vv.width,height:vv.height}:null;
 input.value=scan.value.trim();scan.value='';show('manual-error',false);
 modal('manual-modal',true);
 // Focus in the original trusted tap, with no await, timer or already-focused field.
 input.focus({preventScroll:true});
}
button('type',startManual);
$('manual-form').addEventListener('submit',e=>{e.preventDefault();finishManual()});
$('manual-code').addEventListener('input',()=>show('manual-error',false));
// iOS number-pad Done/checkmark may blur without emitting Enter or a form submit.
// Never search on each digit: seven digits might be the start of a longer UPC.
$('manual-code').addEventListener('blur',e=>{
 if(iosManualDone&&manualInput&&!$('manual-modal').hidden&&document.visibilityState==='visible'&&!e.relatedTarget)finishManual(true);
});
// Some iOS builds hide the keyboard but leave the field focused. Treat an observed
// keyboard opening and re-expansion as Done; ignore viewport width/orientation changes.
window.visualViewport?.addEventListener('resize',()=>{
 if(!iosManualDone||!manualInput||$('manual-modal').hidden||!manualViewport||document.visibilityState!=='visible')return;
 const vv=window.visualViewport;
 if(Math.abs(vv.width-manualViewport.width)>5){manualKeyboardOpen=false;manualViewport={width:vv.width,height:vv.height};return}
 const delta=manualViewport.height-vv.height;
 if(delta>100)manualKeyboardOpen=true;
 else if(manualKeyboardOpen&&delta<40){manualKeyboardOpen=false;finishManual(true)}
});
// Tapping Go or Cancel must be handled by that button, not by the input losing focus.
for(const b of $('manual-modal').querySelectorAll('button')){
 b.addEventListener('pointerdown',e=>{if(e.isPrimary)e.preventDefault()});
 b.addEventListener('mousedown',e=>e.preventDefault());
}
"""
replace_once("button('type',()=>{manualInput=true;syncHomeShowcase();$('scan').inputMode='numeric';$('scan').focus();$('scan').select()});",manual_handler)

# Independently stored map, with optional online updates.
floor_core=(root/'floorplan-core.js').read_text(encoding='utf-8')
floor_view=(root/'floorplan-view.js').read_text(encoding='utf-8')
floor_remote=(root/'floorplan-remote.js').read_text(encoding='utf-8')
floor_hook=(root/'floorplan-hook.js').read_text(encoding='utf-8')
floor_css=(root/'floorplan.css').read_text(encoding='utf-8')
for script in (floor_core,floor_view,floor_hook,floor_remote):
    assert '</script' not in script.lower()
replace_once('</style></head>',floor_css+'\n</style></head>')
replace_once('<div class="card" id="result-card"><div class="code-row"><span id="code" class="code">—</span><div><div id="kind" class="kind"></div><div id="segment" class="segment"></div></div></div><div class="product" id="product"></div><div class="pogline"><span id="pogname"></span><button class="linkbtn" id="details">Details ›</button></div><div class="product-footer" id="product-footer"><span class="sku" id="sku"></span><div class="price-actions"><button type="button" id="price" class="sku" aria-live="polite" aria-label="Check online price" hidden></button><a class="website" id="website" rel="noopener noreferrer" target="_blank">View on PetSmart.ca ↗</a></div></div></div>', '<div class="card compact-result" id="result-card"><div class="code-row"><div class="result-pog"><span id="code" class="code">—</span><div id="kind" class="kind"></div></div><div class="result-location"><div id="floor-row" hidden><span id="floor-aisle"></span><small id="floor-warning" hidden></small></div><div id="segment" class="segment"></div></div></div><div class="product" id="product"></div><span id="pogname" hidden></span><div class="product-footer" id="product-footer"><span class="sku" id="sku"></span><button type="button" id="price" class="sku" aria-live="polite" aria-label="Check online price" hidden></button></div><div class="result-actions"><button id="floor-open" type="button" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/></svg><span>Locate on floorplan</span></button><a class="website" id="website" rel="noopener noreferrer" target="_blank" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5h6v6m0-6-9 9m7-1v6H5V7h6"/></svg><span>PetSmart.ca</span></a><button class="linkbtn" id="details"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/></svg><span>Details</span></button></div></div>')
# Distinguish the newly scanned identity from the product sharing its POG slot.
replace_once('<div class="product" id="product"></div>', '<div id="associate-label" hidden>Associate-added product</div><div class="product" id="product"></div>')
replace_once('<p id="detail-body" style="white-space:pre-wrap"></p>', '<p id="detail-body" style="white-space:pre-wrap"></p><a id="detail-scanned-link" rel="noopener noreferrer" target="_blank" hidden>Scanned item on PetSmart.ca ↗</a>')
replace_once('<h3>Appearance</h3>', '<h3>Store floorplan (optional)</h3><div class="source"><small id="floor-info">Checking saved floorplan…</small><button id="floor-profile-button">Import aisle profile</button><button id="floor-file-button">Choose floorplan.pdf</button><button id="floor-remove">Remove floorplan (keep aisle profile)</button><label>Automatically download floorplan and aisle profile <input id="floor-auto" type="checkbox" checked></label><small id="floor-sync-info"></small><small>Online assets are downloaded from the same POG Finder release; saved copies work offline. Manual import remains available.</small></div><h3>Appearance</h3>')
replace_once('<input type="file" id="pdf-file"', '<input type="file" id="floor-file" accept="application/pdf,.pdf" hidden><input type="file" id="floor-profile" accept=".json,application/json" hidden><input type="file" id="pdf-file"')
replace_once('<div class="modal" id="settings-modal"', '<div class="modal" id="floor-modal" hidden><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="floor-map-title"><div class="dialog-head"><h2 id="floor-map-title">Store floorplan</h2><button class="dialog-close" data-close="floor-modal" aria-label="Back to planogram">×</button></div><div id="floor-map-status" role="status"></div><div id="floor-view"><canvas id="floor-canvas"></canvas></div><div class="floor-tools"><button id="floor-minus">−</button><button id="floor-fit">Fit</button><button id="floor-plus">+</button><button id="floor-flip" aria-label="Flip floorplan 180 degrees" aria-pressed="false">Flip</button><button data-close="floor-modal">Back</button></div></div></div><div class="modal" id="settings-modal"')
replace_once("say('product',h.name);","say('product',h.name);floorResult(h);")
replace_once("say('kind',h.kind.toUpperCase()+' · '+(h.month||'Date not listed'));","say('kind',h.kind.toUpperCase()+' · '+compactMonth(h.month||'Date not listed'));")
replace_once("function modal(id,open){if(id==='manual-modal'", "function modal(id,open){if(id==='floor-modal'&&!open){++floorSeq;PogFloorplanView.stop($('floor-canvas'));}if(id==='manual-modal'")
replace_once("await localStore.clear();","await localStore.clear();prefs.autoFloorplan=false;savePrefs();if(floorSyncTask)await floorSyncTask;await floorWrite(null);floorInfo();")
# Existing v1 manifests remain compatible.
replace_once("files[k]={size:f.size,sha256:f.sha256}}return files}", "files[k]={size:f.size,sha256:f.sha256}}return {...files,...PogFloorRemote.optional(m.files)}}")
replace_once("remoteEnd();const pending=['inline','planner']", "say('progress-text','Checking online floorplan…');const floorUpdate=await floorSync(files);if(state.cancel){remoteEnd();notice('Update cancelled','Existing saved files remain available.');return;}remoteEnd();const pending=['inline','planner']")
replace_once("Both online PDFs are already saved and indexed on this device.", "Both online PDFs are already saved and indexed on this device. '+floorUpdate+'")
replace_once("'. You can now scan offline.');","'. You can now scan offline. '+floorUpdate);")


# Both lookups and links always use the selected reference SKU, including
# price retry/preferences; the submitted SKU remains available in Details.
replace_once("say('product',h.name);floorResult(h);", "const shared=!!h.associatePlacement,reference=PogPlacement.referenceProduct(h),referenceSku=PogPlacement.referenceSku(h);show('associate-label',shared);say('product',shared?'Shared with: '+(reference?.name||'Unknown product'):h.name);floorResult(h);")
old="say('sku','SKU '+h.sku);const website=$('website');if(/^\\d{7}$/.test(h.sku)){website.href='https://www.petsmart.ca/'+h.sku+'.html';website.hidden=false}else website.hidden=true;if(refreshPrice||priceShownSku!==h.sku)updatePrice(h.sku);"
new="say('sku',referenceSku?(shared?'Shared SKU ':'SKU ')+referenceSku:'');const website=$('website');website.title=shared?'Open the shared planogram product':'Open this product';website.setAttribute('aria-label',(shared?'View shared product SKU ':'View SKU ')+referenceSku+' on PetSmart.ca');if(/^\\d{7}$/.test(referenceSku)){website.href='https://www.petsmart.ca/'+referenceSku+'.html';website.hidden=false}else{website.hidden=true;website.removeAttribute('href')}if(refreshPrice||priceShownSku!==referenceSku)updatePrice(referenceSku);"
replace_once(old,new)
replace_once("clearPrice();const seq=priceSeq,el=$('price');priceShownSku=sku;", "clearPrice();const seq=priceSeq,el=$('price'),shared=!!state.lastHit?.associatePlacement,priceScope=shared?'Shared item · ':'';priceShownSku=sku;")
replace_once("priceLabel(el,'Price unavailable','Tap to retry','Online price unavailable: '+reason+'. Tap to retry.')", "priceLabel(el,'Price unavailable',priceScope+'Tap to retry',priceScope+'Online price unavailable: '+reason+'. Tap to retry.')")
replace_once("priceLabel(el,'Checking…','Online CAD','Checking current online Canadian price');", "priceLabel(el,'Checking…',priceScope+'Online CAD',priceScope+'Checking current online Canadian price');")
replace_once("priceLabel(el,money(p.current),p.onSale?'Sale · CAD':'Online CAD',detail);", "priceLabel(el,money(p.current),priceScope+(p.onSale?'Sale · CAD':'Online CAD'),priceScope+detail);")
replace_once("updatePrice(state.lastHit?.sku||'')", "updatePrice(PogPlacement.referenceSku(state.lastHit))")
replace_once("if(state.lastHit?.sku&&prefs.onlinePrice!==false)updatePrice(state.lastHit.sku);", "const sku=PogPlacement.referenceSku(state.lastHit);if(sku&&prefs.onlinePrice!==false)updatePrice(sku);")
replace_once("say('detail-body',[h.name,h.pog,h.kind.toUpperCase()+' · '+(h.month||'Date not listed'),'Segment '+h.segment,'SKU '+h.sku,'UPC '+h.upc,'DBKey '+h.dbkey,'Page '+h.page,'Locations '+h.locations.join(', ')].join('\\n'));", "say('detail-body',PogPlacement.resultDetails(h).join('\\n'));const own=$('detail-scanned-link');own.hidden=!(h.associatePlacement&&/^\\d{7}$/.test(h.sku));if(own.hidden)own.removeAttribute('href');else own.href='https://www.petsmart.ca/'+h.sku+'.html';")
# Approved associate placements are a separate, store-scoped overlay.
placement_core=(root/'placement-core.js').read_text()
placement_picker=(root/'placement-picker.js').read_text()
placement_hook=(root/'placement-hook.js').read_text()
placement_css=(root/'placement-picker.css').read_text()
replace_once('</style></head>',placement_css+'\n</style></head>')
replace_once('<div class="stack" id="empty-import">','<button id="placement-request" type="button" hidden>Request placement on POG</button><div class="stack" id="empty-import">')
replace_once('<div class="camera-actions">','<button id="camera-placement-request" type="button" hidden>Request placement on POG</button><div class="camera-actions">')
replace_once('<div class="modal" id="settings-modal"', '<div class="modal" id="placement-modal" hidden><div class="dialog" role="dialog" aria-modal="true" aria-label="Request placement on POG"><div id="placement-root"></div></div></div><div class="modal" id="settings-modal"')
replace_once("function modal(id,open){if(id==='floor-modal'", "function modal(id,open){if(id==='placement-modal'&&!open)placementClose();if(id==='floor-modal'")
replace_once("function emptyView(title,body){clearPrice();", "function emptyView(title,body){placementClear();clearPrice();")
replace_once("function submit(value,format='',keyboard=true){if(state.busy)return;", "function submit(value,format='',keyboard=true){if(state.busy)return;placementClear();")
replace_once("say('status','Not found · '+raw);ready();return}", "say('status','Not found · '+raw);placementUnknown(raw,format,state.skuInput);ready();return}")
replace_once("function indexedCameraResult(results){return results.find(r=>Pog.lookup(r.rawValue,r.format,['inline','planner'].map(k=>state[k]).filter(Boolean)).length)}", "function indexedCameraResult(results){return results.find(r=>Pog.lookup(r.rawValue,r.format,['inline','planner'].map(k=>state[k]).filter(Boolean)).length||(typeof placementLookup==='function'&&!placementShelfCapture&&placementLookup(r.rawValue,r.format,false,PL_CAMERA_FRESH).length))}")
replace_once("lastUnknownAt=performance.now();guide('#ff3b42');", "lastUnknownAt=performance.now();const placementStatus=typeof placementCameraRejected==='function'?placementCameraRejected(results[0].rawValue):'';guide('#ff3b42');")
replace_once("say('camera-status','✕ Not on file · '+results[0].rawValue+' · Keep scanning');", "say('camera-status',placementStatus||'✕ Not on file · '+results[0].rawValue+' · Keep scanning');")
replace_once("function closeCamera(){stopCamera();modal('camera-modal',false)}", "function closeCamera(){placementCameraClear();placementShelfCapture=null;stopCamera();modal('camera-modal',false)}")
replace_once("async function startCamera(){stopCamera();", "async function startCamera(){placementCameraClear();void placementRefresh(true);stopCamera();")
replace_once("closeCamera();submit(result.rawValue,result.format,false);", "const shelfCallback=placementShelfCapture;closeCamera();if(shelfCallback)shelfCallback(result.rawValue);else submit(result.rawValue,result.format,false);")

begin=html.index('async function decodeCanvas(){')
end=html.index('const SCAN_GREEN_MS=',begin)
assert html.count('async function decodeCanvas(){')==1
html=html[:begin]+dual_hook+'\n'+html[end:]
needle="show('app');show('boot',false);applyPrefs();restore();requestPortraitLock();requestAnimationFrame(animation);"
assert html.count(needle)==1, 'Unexpected app bootstrap; do not publish an incomplete game'
assert '</script' not in engine.lower() and '</script' not in hook.lower(), 'Script terminator in game code'
# This engine is a separate inline script before the app IIFE, not a remote dependency.
start=html.rfind('<script',0,html.index(needle));assert start>=0
html=html[:start]+'<script>\n'+engine+'\n'+orbit+'\n'+floor_core+'\n'+floor_view+'\n'+floor_remote+'\n'+placement_core+'\n'+placement_picker+'\n</script>\n'+html[start:]
html=html.replace(needle,hook+'\n'+floor_hook+'\n'+placement_hook+'\n'+needle,1)
html=html.replace('https://proxy.cors.dev; object-src', 'https://proxy.cors.dev https://sypbbocvdbqjkzdpbdty.supabase.co; object-src',1)
html=html.replace('Universal Edition v1.19','Universal Edition v1.44').replace('Universal v1.19','Universal v1.44')
assert 'class TapGate' in html and 'function openWars()' in html
assert 'Universal v1.44' in html
# Explicitly suspend the expensive POG background while the overlay owns the screen.
old='function animation(now){drawFrame(now);requestAnimationFrame(animation)}'
assert html.count(old)==1
html=html.replace(old,'function animation(now){if(!warsOpen)drawFrame(now);requestAnimationFrame(animation)}',1)
import runpy
html=runpy.run_path(str(root/'utility-embed.py'))['upgrade_utility'](html,root)
dest.parent.mkdir(parents=True,exist_ok=True);dest.write_text(html,encoding='utf-8')
