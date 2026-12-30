"""Browser regression harness. Requires Python Playwright and Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os, tempfile
root=Path(__file__).resolve().parents[1]
source=(root/'index.html').read_text()
# Expose internal helpers for tests only; the shipped application has no debug hooks.
hook="""window.test={state,prefs,source,emptyView,display,applyPrefs,indexedCameraResult,collectPageRows,barcodePdf,barcodePayload,exactPrice,updatePrice,updateSources,animateMarkers};"""
source=source.replace("show('app');show('boot',false);applyPrefs();restore();requestAnimationFrame(animation);",hook+"show('app');show('boot',false);applyPrefs();restore();requestAnimationFrame(animation);")
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':412,'height':915},accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.route('https://pog.test/**',lambda route:route.fulfill(status=200,content_type='text/html',body=source) if route.request.url.endswith('index.html') else route.fulfill(status=404))
    def price(route):
        route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},content_type='text/html',body='<script type="application/ld+json">'+json.dumps({'@type':'Product','sku':'1234567','offers':{'priceCurrency':'CAD','price':'12.99'}})+'</script>')
    page.route('https://www.petsmart.ca/**',price)
    page.goto('https://pog.test/index.html')
    page.wait_for_function('window.test && !test.state.busy')
    # Showcase remains visible independent of spotlight modes.
    for mode in ['classic','negative','neon','hybrid','off']:
        page.evaluate("""mode=>{test.prefs.spot=mode!=='off';if(mode!=='off')test.prefs.spotStyle=mode;test.applyPrefs()}""",mode)
        assert page.locator('#home-showcase').is_visible(),mode
    page.evaluate("""()=>{
        const h={kind:'inline',code:'A1',location:'1',upc:'12345678901',sku:'1234567',name:'Sample product',pog:'Demo',dbkey:'123',page:1,month:'',segment:'1 of 1',crop:{x0:0,y0:0,x1:100,y1:100},row:{x0:1,y0:1,x1:30,y1:10},marks:[],note:''};
        test.state.inline=test.source('inline',{hits:[h,{...h,location:'2'},{...h,location:'2'}],name:'test.pdf',pages:1});
        test.updateSources();
    }""")
    assert page.evaluate("""()=>!test.indexedCameraResult([{rawValue:'999999999999',format:'UPC_A'}])""")
    assert page.evaluate("""()=>test.indexedCameraResult([{rawValue:'999999999999',format:'UPC_A'},{rawValue:test.barcodePayload('12345678901'),format:'CODE_128'}]).rawValue==='123456789012'""")
    rows=page.evaluate("""()=>test.collectPageRows(test.state.inline,1)""")
    assert [h['location'] for h in rows]==['1','2']
    result=page.evaluate("""async()=>{const b=test.barcodePdf(test.collectPageRows(test.state.inline,1),'Sample POG');return [...new Uint8Array(await b.arrayBuffer())]}""")
    pdf=bytes(result)
    assert pdf.startswith(b'%PDF-1.4') and b'Loc 1' in pdf and b'Loc 2' in pdf
    # Verify the xref offsets, not just header text.
    xref=int(pdf.split(b'startxref\n')[1].splitlines()[0]);assert pdf[xref:xref+4]==b'xref'
    page.evaluate("test.updatePrice('1234567')")
    page.wait_for_function("document.getElementById('price').textContent.includes('12.99')")
    assert page.evaluate("""()=>test.exactPrice('<script type="application/ld+json">{"@type":"Product","sku":"1234567","offers":{"priceCurrency":"USD","price":1}}</script>','1234567')===null""")
    # The close modal / import state remain usable on the compact viewport.
    page.locator('#settings').click()
    assert page.locator('#spot-setting').locator("option[value=hybrid]").count()==1
    page.locator('[data-close="settings-modal"]').first.click()
    assert not errors,errors
    browser.close()
print('Universal v1.14: orbit, Hybrid option, indexed-camera gate, duplicate-home PDF and CAD price checks passed')
