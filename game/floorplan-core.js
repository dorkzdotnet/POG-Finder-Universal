/* Local-only floorplan geometry. No store-specific data or network requests. */
(function(root){
'use strict';
const multiply=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const point=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
const box=ps=>[Math.min(...ps.map(p=>p[0])),Math.min(...ps.map(p=>p[1])),Math.max(...ps.map(p=>p[0])),Math.max(...ps.map(p=>p[1]))];
const area=r=>(r[2]-r[0])*(r[3]-r[1]),center=r=>[(r[0]+r[2])/2,(r[1]+r[3])/2],inside=(r,p,t=0)=>p[0]>=r[0]-t&&p[0]<=r[2]+t&&p[1]>=r[1]-t&&p[1]<=r[3]+t;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const intersection=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
function geometry(items,ops,OPS,viewport){
 const matrix=viewport.transform,I=[1,0,0,1,0,0],stack=[],rects=[],ticks=[];let ctm=I,fill='#000000';
 for(let n=0;n<ops.fnArray.length;n++){
  const op=ops.fnArray[n],args=ops.argsArray[n];
  if(op===OPS.save)stack.push([ctm,fill]);else if(op===OPS.restore){[ctm,fill]=stack.pop()||[I,'#000000'];}
  else if(op===OPS.transform)ctm=multiply(ctm,args);
  else if(op===OPS.setFillRGBColor)fill=String(args[0]);
  else if(op===OPS.constructPath&&args?.[2]){
   const [paint,paths,b]=args, m=multiply(matrix,ctm), a=Array.from(b),p=box([point(m,a[0],a[1]),point(m,a[2],a[1]),point(m,a[2],a[3]),point(m,a[0],a[3])]);
   const w=p[2]-p[0],h=p[3]-p[1],q=paths?.[0];
   if([OPS.fillStroke,OPS.eoFillStroke,OPS.closeFillStroke,OPS.closeEOFillStroke].includes(paint)&&w>=3&&h>=3&&w<viewport.width*.65&&h<viewport.height*.65&&(q?.length===13||q?.length===14))rects.push({r:p,color:fill});
   if([OPS.stroke,OPS.closeStroke].includes(paint)&&q?.length===6&&(w<.6&&h>=.7&&h<=5||h<.6&&w>=.7&&w<=5))ticks.push(p);
  }
 }
 const labels=[];
 for(const t of items){if(!t.str?.trim()||!t.transform||!t.width)continue;
  const m=multiply(matrix,t.transform),size=Math.hypot(m[0],m[1]);if(!size)continue;
  const x=m[4],y=m[5],u=[m[0]/size,m[1]/size],v=[m[2]/size,m[3]/size],len=t.width,height=t.height||size;
  const at=(f)=>[x+u[0]*len*f+v[0]*height*.35,y+u[1]*len*f+v[1]*height*.35];
  const r=box([[x,y],[x+u[0]*len,y+u[1]*len],[x+v[0]*height,y+v[1]*height],[x+u[0]*len+v[0]*height,y+u[1]*len+v[1]*height]]);
  labels.push({text:t.str.trim(),r,mid:at(.5),anchor:at(Math.min(.3,size*1.5/len)),u, len, size, start:at(0)});
 }
 return {width:viewport.width,height:viewport.height,labels,rects,ticks};
}
function validProfile(p){if(!p||p.version!==1||typeof p.storeId!=='string'||!/^[A-Za-z0-9-]{1,32}$/.test(p.storeId)||!Number.isFinite(p.pointsPerFoot)||p.pointsPerFoot<1||p.pointsPerFoot>20||!p.aisles||typeof p.aisles!=='object')throw Error('Invalid aisle profile');
 const entries=Object.entries(p.aisles);if(!entries.length||entries.length>250||entries.some(([k,v])=>!/^A\d{2}[A-Z]$/.test(k)||!Number.isInteger(v)||v<1||v>999)||new Set(entries.map(e=>e[1])).size!==entries.length)throw Error('Invalid aisle assignments');return p;
}
const markerPattern=/^([AP]\d{2}[A-Z])\s+(?:-\s*)?(\d+(?:\.\d+)?)\s*['’′]/i;
const codePattern=/^([A-Z][A-Z0-9]{3,5})(?=\s|$)/;
function build(g,profile=null){
 if(profile)validProfile(profile);const {width,height,labels,rects,ticks}=g, all=labels.map(l=>l.text).join(' ');
 const live=all.match(/Live Date:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i),store=all.match(/Name:\s*(\d+)\s+DBKey:/i);
 const date=live?live[3]+'-'+live[1].padStart(2,'0')+'-'+live[2].padStart(2,'0'):'',storeId=store?.[1]||'';
 if(profile&&storeId!==profile.storeId)throw Error('Aisle profile belongs to a different store, or the map has no readable store ID');
 const scale=(profile?.pointsPerFoot||5)*width/792;
 const markers=labels.filter(l=>markerPattern.test(l.text)).map(l=>{const m=l.text.match(markerPattern);return {id:m[1],feet:+m[2],p:l.mid,horizontal:Math.abs(l.u[0])>.9,dir:(l.text.includes('<--')?-1:l.text.includes('-->')?1:0)*Math.sign(Math.abs(l.u[0])>.9?l.u[0]:l.u[1]),r:l.r,aisle:profile?.aisles[m[1]]||null};});
 const candidates=rects.filter(o=>o.r[2]-o.r[0]>=3&&o.r[3]-o.r[1]>=3&&area(o.r)>=18);
 // Exclude title block and virtual list using the printed floorplan metadata zone.
 const meta=labels.filter(l=>/^(?:Live Date:|Confidential\s*-|Name:\s*\d+\s+DBKey:|VIRTUAL POGS:)/i.test(l.text));const edge=meta.length?Math.min(...meta.map(l=>l.r[1])):height*.9;
 // A numbered fixture must bind to a shelf row spanning its printed footage.
 // Match the shelf edge, not simply the nearest label: displays across an aisle are not that shelf.
 const shelves=markers.filter(a=>a.id.startsWith('A')&&a.horizontal).map(a=>{
  const lo=a.p[0]-a.feet*scale/2,hi=a.p[0]+a.feet*scale/2,groups=[];
  for(const q of candidates){const r=q.r,overlap=Math.min(hi,r[2])-Math.max(lo,r[0]);if(overlap<=0||r[2]-r[0]<5||r[3]-r[1]>22||r[3]-r[1]<3)continue;
   const y=a.p[1]<r[1]?r[1]:a.p[1]>r[3]?r[3]:NaN,dist=Math.abs(y-a.p[1]);if(!Number.isFinite(dist)||dist>21*width/792)continue;
   let gr=groups.find(z=>Math.abs(z.y-y)<1.25);if(!gr){gr={y,dist,intervals:[]};groups.push(gr);}
   gr.intervals.push([Math.max(lo,r[0]),Math.min(hi,r[2])]);
  }
  for(const gr of groups){let end=lo,len=0;for(const [x,y] of gr.intervals.sort((a,b)=>a[0]-b[0])){len+=Math.max(0,y-Math.max(x,end));end=Math.max(end,y);}gr.coverage=len/(hi-lo);}
  const groupsOK=groups.filter(z=>z.coverage>=.75).sort((a,b)=>a.dist-b.dist||b.coverage-a.coverage);
  return groupsOK.length?{a,lo,hi,y:groupsOK[0].y}:null;
 }).filter(Boolean);
 const placements=[];
 function selectRect(p){for(let i=candidates.length-1;i>=0;i--){const q=candidates[i];if(q.r[1]<edge&&inside(q.r,p,.35))return q.r;}return null;}
 for(const l of labels){
  if(l.mid[1]>=edge||markerPattern.test(l.text)||!codePattern.test(l.text))continue;
  const matches=[...l.text.matchAll(/(?:^|\s)([A-Z][A-Z0-9]{3,5})(?=\s+(?:\d|[-–])|$)/g)].filter(m=>m.index===0||/\d\s*(?:ft|•)\s*$/i.test(l.text.slice(0,m.index)));
  if(!matches.length)matches.push(l.text.match(codePattern));
  for(const m of matches){const code=m[1];if(/^(?:OOPS|SALON|CART|SIGN|BOPIS|STAN|RECEIV|SECURI)$/.test(code))continue;const offset=m.index+(m[0].length-m[1].length),f=(offset+code.length*.46)/l.text.length;
   const p=[l.start[0]+l.u[0]*l.len*f,l.start[1]+l.u[1]*l.len*f],r=selectRect(p);
   if(!r||r[2]-r[0]>width*.45||r[3]-r[1]>height*.45)continue;
   const same=placements.find(z=>intersection(z.r,r)/Math.min(area(z.r),area(r))>.9);if(same)continue;
   // All lines in the printed POG rectangle (not neighbouring fixture text).
   const text=labels.filter(a=>inside(r,a.mid,.3)&&!markerPattern.test(a.text)).map(a=>a.text).join(' ');
   const seg=text.match(/Segs?\s*:\s*(\d+)\s*[-–]\s*(\d+)\s*of\s*(\d+)/i);
   const horizontal=(r[2]-r[0])>=(r[3]-r[1]);
   const scored=shelves.filter(z=>horizontal&&Math.abs(center(r)[0]-z.a.p[0])<=z.a.feet*scale/2+2&&Math.min(Math.abs(r[1]-z.y),Math.abs(r[3]-z.y))<=1.4).map(z=>({a:z.a,d:Math.abs(z.y-z.a.p[1])})).sort((a,b)=>a.d-b.d);
   const first=scored[0],second=scored.find(z=>z.a.id!==first?.a.id);
   const fixture=first&&(!second||second.d-first.d>1.2)?first.a:null;
   const axis=horizontal?0:1,other=1-axis;
   const marks=[r[axis],r[axis+2]];
   for(const t of ticks){const c=center(t),len=t[other+2]-t[other],gap=Math.min(Math.abs(c[other]-r[other]),Math.abs(c[other]-r[other+2]));if(len>.65&&t[axis+2]-t[axis]<.65&&gap<=5&&c[axis]>r[axis]+1&&c[axis]<r[axis+2]-1)marks.push(c[axis]);}
   marks.sort((a,b)=>a-b);const boundaries=marks.filter((v,i)=>i===0||v-marks[i-1]>1);
   // Direction from a nearby printed fixture marker. Unnumbered walls are eligible too.
   const dir=fixture?.dir||markers.filter(a=>a.id.startsWith('P')&&a.dir&&a.horizontal===horizontal&&(a.p[axis]>=r[axis]-3&&a.p[axis]<=r[axis+2]+3||Math.abs(center(r)[axis]-a.p[axis])<=a.feet*scale/2+3*scale)&&Math.min(Math.abs(a.p[other]-r[other]),Math.abs(a.p[other]-r[other+2]))<=4.3*scale).sort((a,b)=>Math.abs(a.p[other]-center(r)[other])-Math.abs(b.p[other]-center(r)[other]))[0]?.dir||0;
   placements.push({code,r,aisle:fixture?.aisle||null,fixture:fixture?.id||null,range:seg?[+seg[1],+seg[2],+seg[3]]:null,axis,dir,boundaries,text});
  }
 }
 if(placements.length<5||markers.length<2)throw Error('No supported vector floorplan found. Use the original searchable floorplan PDF, not a screenshot.');
 const mapRects=placements.map(z=>z.r).concat(markers.map(z=>z.r)),pad=18*width/792;
 const crop=[clamp(Math.min(...mapRects.map(r=>r[0]))-pad,0,width),clamp(Math.min(...mapRects.map(r=>r[1]))-pad,0,height),clamp(Math.max(...mapRects.map(r=>r[2]))+pad,0,width),clamp(Math.max(...mapRects.map(r=>r[3]))+pad,0,height)];
 return {version:1,date,storeId,width,height,crop,placements,markers:markers.filter(m=>m.aisle).sort((a,b)=>b.feet-a.feet).filter((m,i,a)=>a.findIndex(z=>z.id===m.id)===i)};
}
function locate(index,hit){
 if(!index||!hit)return null;
 const code=String(hit.code||'').trim().toUpperCase(),m=String(hit.segment||'').match(/^(\d+)\s+of\s+(\d+)$/i),seg=m?+m[1]:null,total=m?+m[2]:null;
 let matches=index.placements.filter(z=>z.code===code);
 if(!matches.length)return null;
 const ranges=matches.filter(z=>z.range&&seg>=z.range[0]&&seg<=z.range[1]&&total===z.range[2]);
 if(matches.some(z=>z.range)){if(!ranges.length)return null;matches=ranges;}
 // Repeated POG names without a printed differentiator must not yield an invented aisle.
 if(matches.length!==1)return {ambiguous:true};
 const z=matches[0],r=z.r.slice(),count=z.range?z.range[1]-z.range[0]+1:total,part=z.range?seg-z.range[0]+1:seg;
 let precise=count===1;
 // The printed fixture arrow points toward the segment-1 end (not toward increasing segment numbers).
 // Keep dir as the raw arrow vector in the saved index so existing downloaded maps work without reindexing.
 if(z.dir&&count>1&&part>=1&&part<=count&&z.boundaries.length===count+1){const i=z.dir<0?part-1:count-part;r[z.axis]=z.boundaries[i];r[z.axis+2]=z.boundaries[i+1];precise=true;}
 const months=['january','february','march','april','may','june','july','august','september','october','november','december'],date=String(hit.month||'').match(/([A-Za-z]+)\s+(\d{4})/),mi=date?months.indexOf(date[1].toLowerCase()):-1;
 const outdated=!!(index.date&&mi>=0&&index.date.slice(0,7)<date[2]+'-'+String(mi+1).padStart(2,'0'));
 return {...z,r,precise,outdated,date:index.date};
}
const api={geometry,build,locate,validProfile};if(typeof module==='object'&&module.exports)module.exports=api;else root.PogFloorplan=api;
})(typeof globalThis==='object'?globalThis:this);
