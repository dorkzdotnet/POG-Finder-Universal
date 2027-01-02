# Executed by embed-pog-wars.py with html and root defined.
def upgrade_utility(html,root):
 def one(a,b):
  nonlocal html
  assert html.count(a)==1,repr(a)
  html=html.replace(a,b,1)
 css=(root/'utility.css').read_text()
 scripts='\n'.join((root/n).read_text() for n in ['utility-core.js','utility-ui.js'])
 one('</style></head>',css+'\n</style></head>')
 one('<button id="settings"','<button id="home-button" class="icon" aria-label="Return home" hidden>⌂</button><button id="settings"')
 one('</header>','</header><div id="utility-buttons"><button id="utility-map">▧ Floorplan</button><button id="utility-month">▦ Upcoming POGs</button></div>')
 one('<button id="planner-tab">Planner (0)</button>','<button id="planner-tab">Planner (0)</button><button id="nextplanner-tab" hidden>Upcoming (0)</button>')
 one('<div class="modal" id="settings-modal"','<div class="modal" id="utility-modal" hidden><div class="dialog" role="dialog" aria-modal="true" aria-label="POG utility"><div id="utility-root"></div></div></div><div class="modal" id="settings-modal"')
 one('function modal(id,open){','function modal(id,open){if(id===\'utility-modal\'&&!open)utilityClose();')
 one("homeIdle=false;show('empty',false);","homeIdle=false;show('utility-buttons',false);show('home-button');show('empty',false);")
 one("pageReady=false;hideNegative();clearNeonPage();state.lastHit=null;","show('utility-buttons',homeIdle);show('home-button',!homeIdle);pageReady=false;hideNegative();clearNeonPage();state.lastHit=null;")
 one("KINDS=['inline','planner']","KINDS=['inline','planner','nextplanner']")
 one('const state={inline:null,planner:null,','const state={inline:null,planner:null,nextplanner:null,')
 one("for(const kind of ['inline','planner']){say('progress-text','Restoring", "for(const kind of ['inline','planner','nextplanner']){say('progress-text','Restoring")
 one("const indices=['inline','planner'].filter", "const indices=['inline','planner','nextplanner'].filter")
 one("function indexedCameraResult(results){return results.find(r=>Pog.lookup(r.rawValue,r.format,['inline','planner']", "function indexedCameraResult(results){return results.find(r=>Pog.lookup(r.rawValue,r.format,(typeof placementShelfCapture!=='undefined'&&placementShelfCapture?['inline','planner']:['inline','planner','nextplanner'])")
 html=html.replace("(a.kind==='inline'?0:1)-(b.kind==='inline'?0:1)","['inline','planner','nextplanner'].indexOf(a.kind)-['inline','planner','nextplanner'].indexOf(b.kind)")
 one("for(const k of ['inline','planner']){const el=$(k+'-tab');el.textContent=(k==='inline'?'Inline':'Planner')+", "for(const k of ['inline','planner','nextplanner']){const el=$(k+'-tab');if(k==='nextplanner')el.hidden=!state.results.some(z=>z.kind===k);el.textContent=(k==='inline'?'Inline':k==='planner'?'Planner':'Upcoming')+")
 one("say('kind',h.kind.toUpperCase()+' · '+compactMonth", "say('kind',(h.kind==='nextplanner'?'ON UPCOMING PLANNER':h.kind.toUpperCase())+' · '+compactMonth")
 one('<small id="planner-info"></small><button data-import="planner">Choose planner PDF</button></div>', '<small id="planner-info"></small><button data-import="planner">Choose planner PDF</button></div><div class="source"><strong>Upcoming planner (optional)</strong><small id="nextplanner-info"></small><button data-import="nextplanner">Choose upcoming planner PDF</button></div>')
 one("function updateSources(){for(const k of ['inline','planner'])", "function updateSources(){for(const k of ['inline','planner','nextplanner'])")
 one("return {...files,...PogFloorRemote.optional(m.files)}","if(m.files?.nextplanner){const f=m.files.nextplanner;if(!Number.isSafeInteger(f.size)||f.size<5||f.size>MAX||!(/^[0-9a-f]{64}$/).test(f.sha256))throw Error('Invalid upcoming planner manifest');files.nextplanner={size:f.size,sha256:f.sha256}}return {...files,...PogFloorRemote.optional(m.files)}")
 one("if(!['inline','planner'].includes(kind))throw Error('Invalid planogram type')","if(!['inline','planner','nextplanner'].includes(kind))throw Error('Invalid planogram type')")
 one("const pending=['inline','planner'].filter(k=>!state[k]?.fileStored||state[k]?.remoteSha!==files[k].sha256||state[k]?.parserRevision!==PARSER_REVISION);","const pending=['inline','planner','nextplanner'].filter(k=>files[k]&&(!state[k]?.fileStored||state[k]?.remoteSha!==files[k].sha256||state[k]?.parserRevision!==PARSER_REVISION));")
 one("if(!pending.length){notice('Planograms up to date'","if(!pending.length){await utilityRetireNext(files);notice('Planograms up to date'")
 one("notice('Planograms updated','Downloaded", "await utilityRetireNext(files);notice('Planograms updated','Downloaded")
 one("const entries=['inline','planner'].filter", "const entries=['inline','planner','nextplanner'].filter")
 one("s&&['inline','planner'].includes(s.kind)","s&&['inline','planner','nextplanner'].includes(s.kind)")
 one("const sources=['inline','planner'].filter", "const sources=['inline','planner','nextplanner'].filter")
 one("async clear(){const errors=[];", "async removeKind(kind){if(kind!=='nextplanner')throw Error('Invalid removal');const metas=await this.readMeta(kind);if(this.db)await this.db.run('sources','delete',kind);if(this.dir){const names=[];for await(const name of this.dir.keys())if(name.startsWith('nextplanner-')||name.startsWith('nextplanner.'))names.push(name);for(const name of names)await this.dir.removeEntry(name)}for(const m of metas)await this.removeRef(m.fileRef);delete this.records[kind]}\n async clear(){const errors=[];")
 # Include scripts before the application script that owns state.
 marker="const state={inline:null,planner:null,nextplanner:null,"
 i=html.rfind('<script',0,html.index(marker))
 html=html[:i]+'<script>\n'+scripts+'\n</script>\n'+html[i:]
 one("show('app');show('boot',false);applyPrefs();restore();requestPortraitLock();requestAnimationFrame(animation);",(root/'utility-hook.js').read_text()+"\nshow('app');show('boot',false);applyPrefs();restore();requestPortraitLock();requestAnimationFrame(animation);")
 html=html.replace('Universal Edition v1.44','Universal Edition v2.0.7').replace('Universal v1.44','Universal v2.0.7')
 return html
