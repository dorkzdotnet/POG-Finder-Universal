#!/usr/bin/env python3
"""Embed the shared POG WARS engine into the Universal self-contained deployment.
Also embed the interactive home carousel. The base index is kept unchanged (including embedded PDF.js, licensed assets and camera code).
"""
from pathlib import Path
import sys
src, dest = map(Path,sys.argv[1:3])
root=Path(__file__).parent
html=src.read_text(encoding='utf-8')
engine=(root/'pog-wars.js').read_text(encoding='utf-8')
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
needle="show('app');show('boot',false);applyPrefs();restore();requestPortraitLock();requestAnimationFrame(animation);"
assert html.count(needle)==1, 'Unexpected app bootstrap; do not publish an incomplete game'
assert '</script' not in engine.lower() and '</script' not in hook.lower(), 'Script terminator in game code'
# This engine is a separate inline script before the app IIFE, not a remote dependency.
start=html.rfind('<script',0,html.index(needle));assert start>=0
html=html[:start]+'<script>\n'+engine+'\n'+orbit+'\n</script>\n'+html[start:]
html=html.replace(needle,hook+'\n'+needle,1)
html=html.replace('Universal Edition v1.19','Universal Edition v1.22').replace('Universal v1.19','Universal v1.22')
assert 'class TapGate' in html and 'function openWars()' in html
assert 'Universal v1.22' in html
# Explicitly suspend the expensive POG background while the overlay owns the screen.
old='function animation(now){drawFrame(now);requestAnimationFrame(animation)}'
assert html.count(old)==1
html=html.replace(old,'function animation(now){if(!warsOpen)drawFrame(now);requestAnimationFrame(animation)}',1)
dest.parent.mkdir(parents=True,exist_ok=True);dest.write_text(html,encoding='utf-8')
