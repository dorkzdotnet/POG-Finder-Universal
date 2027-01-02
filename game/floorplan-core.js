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
 // Associate aisle-side fixture labels with the shelf edge spanning their printed footage.
 // Use the same edge-matching policy as before for numbered rows, and allow perimeter
 // fixtures on either axis when their geometry establishes the customer-facing edge.
 const shelves=markers.filter(a=>a.id.startsWith('A')||a.id.startsWith('P')).map(a=>{
  const axis=a.horizontal?0:1,other=1-axis,lo=a.p[axis]-a.feet*scale/2,hi=a.p[axis]+a.feet*scale/2,groups=[];
  for(const q of candidates){const r=q.r,overlap=Math.min(hi,r[axis+2])-Math.max(lo,r[axis]);if(overlap<=0||r[axis+2]-r[axis]<5||r[other+2]-r[other]>22||r[other+2]-r[other]<3)continue;
   const edgePos=a.p[other]<r[other]?r[other]:a.p[other]>r[other+2]?r[other+2]:NaN,dist=Math.abs(edgePos-a.p[other]);if(!Number.isFinite(dist)||dist>21*width/792)continue;
   let gr=groups.find(z=>Math.abs(z.edgePos-edgePos)<1.25);if(!gr){gr={edgePos,dist,intervals:[]};groups.push(gr);}
   gr.intervals.push([Math.max(lo,r[axis]),Math.min(hi,r[axis+2])]);
  }
  for(const gr of groups){let end=lo,len=0;for(const [x,y] of gr.intervals.sort((a,b)=>a[0]-b[0])){len+=Math.max(0,y-Math.max(x,end));end=Math.max(end,y);}gr.coverage=len/(hi-lo);}
  const groupsOK=groups.filter(z=>z.coverage>=.75).sort((a,b)=>a.dist-b.dist||b.coverage-a.coverage);
  return groupsOK.length?{a,axis,lo,hi,edgePos:groupsOK[0].edgePos}:null;
 }).filter(Boolean);
 function matchedFixture(r,axis,prefix){
  const other=1-axis;
  const scored=shelves.filter(z=>z.a.id.startsWith(prefix)&&z.axis===axis&&Math.abs(center(r)[axis]-z.a.p[axis])<=z.a.feet*scale/2+2&&Math.min(Math.abs(r[other]-z.edgePos),Math.abs(r[other+2]-z.edgePos))<=1.4).map(z=>({a:z.a,d:Math.abs(z.edgePos-z.a.p[other])})).sort((a,b)=>a.d-b.d);
  const first=scored[0],second=scored.find(z=>z.a.id!==first?.a.id||sideOrder(axis,r,z.a.p)!==sideOrder(axis,r,first.a.p));
  return {marker:first&&(!second||second.d-first.d>1.2)?first.a:null,ambiguous:!!first&&!!second&&second.d-first.d<=1.2};
 }
 const placements=[];
 function selectRect(p){for(let i=candidates.length-1;i>=0;i--){const q=candidates[i];if(q.r[1]<edge&&inside(q.r,p,.35))return q.r;}return null;}
 // Compact fixtures sometimes wrap a four-character code onto two lines
 // (e.g. MD / A1 or DMP / 2). Reassemble only isolated, horizontally
 // printed fragments owned by the SAME vector rectangle. Never join across
 // nearby fixtures, merge descriptions, or override an intact code.
 const owned=new Map();
 for(const l of labels){
  if(l.mid[1]>=edge||Math.max(Math.abs(l.u[0]),Math.abs(l.u[1]))<.9||markerPattern.test(l.text))continue;
  const r=selectRect(l.mid);if(!r)continue;
  const ls=owned.get(r)||[];ls.push(l);owned.set(r,ls);
 }
 function wrappedCode(parts){
  const m=parts.join(' ').match(/^([A-Z]{1,3})\s+([A-Z0-9]{1,3})$/);
  if(!m)return null;const code=m[1]+m[2];
  return /^[A-Z][A-Z0-9]{2}\d$/.test(code)?code:null;
 }
 const wrapped=[];
 for(const [r,ls] of owned){
  let code=null,normalizedText=null;
  if(ls.length===1){
   code=wrappedCode([ls[0].text]);
  }else if(ls.length>=2&&ls.length<=3){
   const u=ls[0].u,n=[-u[1],u[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
   const ordered=[...ls].sort((a,b)=>dot(a.mid,n)-dot(b.mid,n)),size=Math.max(...ls.map(l=>l.size));
   const sameDirection=ls.every(l=>dot(l.u,u)>.99&&l.size>=size*.7);
   const stacked=ordered.slice(1).every((l,i)=>{
    const a=ordered[i],dy=dot(l.mid,n)-dot(a.mid,n);
    const a0=dot(a.start,u),b0=dot(l.start,u),overlap=Math.min(a0+a.len,b0+l.len)-Math.max(a0,b0);
    return dy>=size*.45&&dy<=size*2.1&&overlap>0;
   });
   if(sameDirection&&stacked){
    if(ordered.length===2)code=wrappedCode(ordered.map(l=>l.text));
    // A split alphabetic code is only trusted when the same rectangle also
    // contains the full printed dimension. Example: DTB / X 3 f / t.
    const a=ordered[0].text,b=ordered[1].text.match(/^([A-Z0-9]{1,3})(?:\s+(.+))?$/);
    if(!code&&/^[A-Z]{1,3}$/.test(a)&&b){
     const candidate=a+b[1],tail=[b[2]||'',...ordered.slice(2).map(l=>l.text)].join(' ').trim().replace(/\bf\s+t\b/gi,'ft');
     if(/^[A-Z][A-Z0-9]{3}$/.test(candidate)&&/^\d+(?:\.\d+)?\s*(?:ft|feet|[•′'’])(?:\s*\d+(?:\.\d+)?\s*(?:in|inches|["″]))?$/i.test(tail)&&printedWidth(tail)!=null){
      code=candidate;normalizedText=code+' '+tail;
     }
    }
   }
  }
  if(code)wrapped.push({text:code,mid:center(r),start:center(r),u:[1,0],len:0,targetRect:r,normalizedText});
 }
 for(const l of [...labels,...wrapped]){
  if(l.mid[1]>=edge||markerPattern.test(l.text)||!codePattern.test(l.text))continue;
  const matches=[...l.text.matchAll(/(?:^|\s)([A-Z][A-Z0-9]{3,5})(?=\s+(?:\d|[-–])|$)/g)].filter(m=>m.index===0||/\d\s*(?:ft|•)\s*$/i.test(l.text.slice(0,m.index)));
  if(!matches.length)matches.push(l.text.match(codePattern));
  for(const m of matches){const code=m[1];if(/^(?:OOPS|SALON|CART|SIGN|BOPIS|STAN|RECEIV|SECURI)$/.test(code))continue;const offset=m.index+(m[0].length-m[1].length),f=(offset+code.length*.46)/l.text.length;
   const p=[l.start[0]+l.u[0]*l.len*f,l.start[1]+l.u[1]*l.len*f],r=l.targetRect||selectRect(p);
   if(!r||r[2]-r[0]>width*.45||r[3]-r[1]>height*.45)continue;
   const same=placements.find(z=>intersection(z.r,r)/Math.min(area(z.r),area(r))>.9);if(same)continue;
   // All lines in the printed POG rectangle (not neighbouring fixture text).
   const text=l.normalizedText||labels.filter(a=>inside(r,a.mid,.3)&&!markerPattern.test(a.text)).map(a=>a.text).join(' ');
   const seg=text.match(/Segs?\s*:\s*(\d+)\s*[-–]\s*(\d+)\s*of\s*(\d+)/i);
   const horizontal=(r[2]-r[0])>=(r[3]-r[1]);
   const axis=horizontal?0:1,other=1-axis;
   const numbered=matchedFixture(r,axis,'A'),fixture=numbered.marker;
   const perimeter=!fixture&&!numbered.ambiguous?matchedFixture(r,axis,'P').marker:null;
   const facing=fixture||perimeter;
   const segmentOrder=facing?sideOrder(axis,r,facing.p):0;
   const marks=[r[axis],r[axis+2]];
   for(const t of ticks){const c=center(t),len=t[other+2]-t[other],gap=Math.min(Math.abs(c[other]-r[other]),Math.abs(c[other]-r[other+2]));if(len>.65&&t[axis+2]-t[axis]<.65&&gap<=5&&c[axis]>r[axis]+1&&c[axis]<r[axis+2]-1)marks.push(c[axis]);}
   marks.sort((a,b)=>a-b);const boundaries=marks.filter((v,i)=>i===0||v-marks[i-1]>1);
   // Retain the printed arrow for diagnostics only. Segment order is determined by
   // the location of the aisle-side fixture label, not the direction it points.
   placements.push({code,r,aisle:fixture?.aisle||null,fixture:fixture?.id||null,range:seg?[+seg[1],+seg[2],+seg[3]]:null,axis,dir:facing?.dir||0,segmentOrder,boundaries,text});
  }
 }
 if(placements.length<5||markers.length<2)throw Error('No supported vector floorplan found. Use the original searchable floorplan PDF, not a screenshot.');
 const mapRects=placements.map(z=>z.r).concat(markers.map(z=>z.r)),pad=18*width/792;
 const crop=[clamp(Math.min(...mapRects.map(r=>r[0]))-pad,0,width),clamp(Math.min(...mapRects.map(r=>r[1]))-pad,0,height),clamp(Math.max(...mapRects.map(r=>r[2]))+pad,0,width),clamp(Math.max(...mapRects.map(r=>r[3]))+pad,0,height)];
 return {version:1,geometryRevision:4,date,storeId,width,height,crop,placements,markers:markers.filter(m=>m.aisle).sort((a,b)=>b.feet-a.feet).filter((m,i,a)=>a.findIndex(z=>z.id===m.id)===i)};
}
// For a viewer facing the shelf, segment 1 is always their leftmost segment.
// On a map with y increasing down: standing BELOW a horizontal shelf starts
// at map-left; standing ABOVE starts at map-right. A vertical shelf starts
// at map-top when standing LEFT, and at map-bottom when standing RIGHT.
function sideOrder(axis,r,p){
 if((axis!==0&&axis!==1)||!Array.isArray(r)||!Array.isArray(p)||r.length!==4||p.length!==2||!r.every(Number.isFinite)||!p.every(Number.isFinite))return 0;
 const other=1-axis,side=p[other]<r[other]-.25?-1:p[other]>r[other+2]+.25?1:0;
 return side===0?0:axis===0?side:-side;
}
function placementOrder(index,z){
 if(Object.hasOwn(z,'segmentOrder'))return z.segmentOrder===1||z.segmentOrder===-1?z.segmentOrder:0;
 // v1 cached numbered fixtures already retain the aisle marker's position.
 // Trust only a matching, spatially plausible marker. Legacy wall indexes did
 // not retain perimeter markers: show the whole POG until reindexed locally.
 if(!z.fixture||!Array.isArray(index.markers)||!Number.isFinite(index.width)||index.width<=0)return 0;
 const axis=z.axis,other=1-axis,r=z.r;if(axis!==0&&axis!==1)return 0;
 const orders=new Set();
 for(const a of index.markers){
  if(a.id!==z.fixture||a.horizontal!==(axis===0)||!Array.isArray(a.p)||!Number.isFinite(a.feet)||a.feet<=0)continue;
  if(Math.abs(center(r)[axis]-a.p[axis])>a.feet*5.01*index.width/792/2+3)continue;
  const gap=Math.min(Math.abs(a.p[other]-r[other]),Math.abs(a.p[other]-r[other+2]));
  if(gap>21*index.width/792+1.4)continue;
  const order=sideOrder(axis,r,a.p);if(order)orders.add(order);
 }
 return orders.size===1?[...orders][0]:0;
}
// Preserve complete printed notches. If some are absent (or the count is
// inconsistent), subdivide only this POG footprint, not the entire fixture.
// Use partial notches as interpolation anchors only when they map uniquely
// and closely to a nominal division; never let a stray line shift the order.
function segmentBounds(start,end,marks,count,part,order){
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||!Number.isSafeInteger(count)||count<2||count>250||!Number.isSafeInteger(part)||part<1||part>count||(order!==1&&order!==-1))return null;
 const i=order>0?part-1:count-part,step=(end-start)/count;
 if(Array.isArray(marks)&&marks.length===count+1&&marks.every((value,j)=>Number.isFinite(value)&&(j===0||value>marks[j-1]))&&Math.abs(marks[0]-start)<.001&&Math.abs(marks[count]-end)<.001){
  return {low:marks[i],high:marks[i+1],estimated:false};
 }
 const possible=new Map();
 for(const mark of Array.isArray(marks)?marks:[]){
  if(!Number.isFinite(mark)||mark<=start||mark>=end)continue;
  const j=Math.round((mark-start)/step);
  if(j<1||j>=count||Math.abs(mark-(start+j*step))>step*.25)continue;
  const a=possible.get(j)||[];if(!a.includes(mark))a.push(mark);possible.set(j,a);
 }
 const anchors=[[0,start],...[...possible.entries()].filter(([,values])=>values.length===1).map(([j,values])=>[j,values[0]]).sort((a,b)=>a[0]-b[0]),[count,end]];
 const at=j=>{for(let k=1;k<anchors.length;k++){const [b,y]=anchors[k];if(j<=b){const [a,x]=anchors[k-1];return x+(y-x)*(j-a)/(b-a);}}return end;};
 return {low:at(i),high:at(i+1),estimated:true};
}
// Printed split ranges sometimes run opposite to the customer's shelf-facing
// order. Rearrange only a verified, complete set of blocks from the SAME
// straight aisle face. Each block retains its own size and notches; physical
// gaps (extinguishers, columns, etc.) never become product segments.
function splitRanges(index,matches,total){
 if(!Number.isSafeInteger(total)||total<2||total>250||matches.length<2)return matches;
 const first=matches[0],axis=first.axis,fixture=first.fixture,order=placementOrder(index,first);
 if(!fixture||(axis!==0&&axis!==1)||!order||!Number.isFinite(index.width)||index.width<=0)return matches;
 const other=1-axis,tol=1.5*index.width/792,validRect=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[2]>r[0]&&r[3]>r[1];
 if(!validRect(first.r)||matches.some(z=>z.fixture!==fixture||z.aisle!==first.aisle||z.axis!==axis||placementOrder(index,z)!==order||!validRect(z.r)||Math.abs(z.r[other]-first.r[other])>tol||Math.abs(z.r[other+2]-first.r[other+2])>tol||!Array.isArray(z.range)||z.range.length!==3||!z.range.every(Number.isSafeInteger)||z.range[0]<1||z.range[1]<z.range[0]||z.range[1]>total||z.range[2]!==total))return matches;
 // Do not invent a sequence if the printed ranges are incomplete or overlap.
 let next=1;
 for(const z of [...matches].sort((a,b)=>a.range[0]-b.range[0])){if(z.range[0]!==next)return matches;next=z.range[1]+1;}
 if(next!==total+1)return matches;
 const physical=[...matches].sort((a,b)=>a.r[axis]-b.r[axis]);
 for(let i=1;i<physical.length;i++)if(physical[i-1].r[axis+2]>physical[i].r[axis]+.001)return matches;
 if(order<0)physical.reverse();
 next=1;
 return physical.map(z=>{const count=z.range[1]-z.range[0]+1,range=[next,next+count-1,total];next+=count;return {...z,range};});
}
// Corner splits can print the total and local widths instead of numbered
// ranges (e.g. 24 ft (12 ft) on each leg). Infer the partition only when
// both labelled footprints, their widths and their shelf-facing path agree.
function cornerSplitRanges(index,matches,total){
 if(!Number.isSafeInteger(total)||total<2||total>250||matches.length!==2||matches.some(z=>z.range))return matches;
 const parts=matches.map(z=>{
  const w=String(z.text||'').match(/\b(\d+(?:\.\d+)?)\s*(?:ft\b|feet\b|[•′'’])\s*\(\s*(\d+(?:\.\d+)?)\s*(?:ft\b|feet\b|[•′'’])\s*\)/i);
  const r=z.r,axis=z.axis;if(!w||(axis!==0&&axis!==1)||!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||r[2]<=r[0]||r[3]<=r[1])return null;
  const whole=+w[1],local=+w[2];if(!(whole>local&&local>0))return null;
  const count=total*local/whole;if(!Number.isSafeInteger(count)||count<1)return null;
  return {z,whole,local,count,axis,order:placementOrder(index,z),length:r[axis+2]-r[axis],thick:r[3-axis]-r[1-axis]};
 });
 const [a,b]=parts;if(!a||!b||a.axis===b.axis||a.whole!==b.whole||Math.abs(a.local+b.local-a.whole)>.01||a.count+b.count!==total||!(a.order||b.order))return matches;
 // Reject width lookalikes or overlapping footprints. The two labelled
 // legs must occupy proportionate floor space and meet at a real corner.
 const lenA=a.length/a.local,lenB=b.length/b.local,tol=Math.max(.5,Number.isFinite(index.width)?1.5*index.width/792:1.5);
 if(Math.abs(lenA-lenB)>Math.max(lenA,lenB)*.12||intersection(a.z.r,b.z.r)>tol*tol)return matches;
 const endpoint=(part,order,end)=>{const r=part.z.r,p=center(r);p[part.axis]=r[part.axis+((order===1)===end?2:0)];return p};
 const near=(x,y)=>Math.hypot(x[0]-y[0],x[1]-y[1])<=Math.hypot(a.thick/2,b.thick/2)+tol;
 const paths=[];
 for(const [x,y] of [[a,b],[b,a]])for(const xo of [-1,1])for(const yo of [-1,1]){
  if(x.order&&x.order!==xo||y.order&&y.order!==yo)continue;
  if(near(endpoint(x,xo,true),endpoint(y,yo,false)))paths.push([[x,xo],[y,yo]]);
 }
 if(paths.length!==1)return matches;
 let next=1;return paths[0].map(([p,order])=>{const range=[next,next+p.count-1,total];next+=p.count;return {...p.z,range,segmentOrder:order,inferredRange:true}});
}
// Printed map measurements may be decimal feet, or feet followed by inches.
// PDF headers round to a tenth of a foot; retain the inches before comparing.
function printedWidth(text){
 const m=String(text||'').match(/\b(\d+(?:\.\d+)?)\s*(?:ft\b|feet\b|[•′'’])(?:\s*(\d+(?:\.\d+)?)\s*(?:inches\b|in\b|["″]))?/i);
 if(!m)return null;const feet=+m[1],inches=m[2]==null?0:+m[2];
 return inches>=0&&inches<=12&&feet+inches/12>0?feet+inches/12:null;
}
// Two or more adjoining freezer/display cabinets can repeat the overall
// POG width without ranges (DFHH). Resolve them only when their combined
// printed/physical width, collinear geometry and facing order corroborate.
function straightSplitRanges(index,matches,total){
 if(matches.length<2||matches.length>8||!Number.isSafeInteger(total)||total<2||total>250||matches.some(z=>z.range)||!Number.isFinite(index.width)||index.width<=0)return matches;
 const first=matches[0],axis=first.axis,other=1-axis,order=placementOrder(index,first),width=printedWidth(first.text),tol=Math.max(.5,1.5*index.width/792);
 if((axis!==0&&axis!==1)||!order||!width)return matches;
 const valid=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[2]>r[0]&&r[3]>r[1];
 if(!valid(first.r)||matches.some(z=>!valid(z.r)||z.axis!==axis||placementOrder(index,z)!==order||Math.abs((printedWidth(z.text)??-1)-width)>.01||
  Math.abs(z.r[other]-first.r[other])>tol||Math.abs(z.r[other+2]-first.r[other+2])>tol||z.fixture&&first.fixture&&z.fixture!==first.fixture||z.aisle&&first.aisle&&z.aisle!==first.aisle))return matches;
 const physical=[...matches].sort((a,b)=>a.r[axis]-b.r[axis]);
 for(let i=1;i<physical.length;i++){const gap=physical[i].r[axis]-physical[i-1].r[axis+2];if(gap<-.001||gap>tol)return matches}
 const lengths=physical.map(z=>z.r[axis+2]-z.r[axis]),sum=lengths.reduce((a,b)=>a+b,0),expected=width*5*index.width/792;
 if(Math.abs(sum-expected)>expected*.13)return matches;
 if(order<0){physical.reverse();lengths.reverse()}
 const counts=lengths.map(v=>Math.round(v/sum*total));if(counts.some((n,i)=>n<1||Math.abs(n-lengths[i]/sum*total)>.18)||counts.reduce((a,b)=>a+b,0)!==total)return matches;
 let next=1;return physical.map((z,i)=>{const range=[next,next+counts[i]-1,total];next+=counts[i];return {...z,range,segmentOrder:order,inferredRange:true}});
}
function malformedRanges(matches,total){
 return matches.some(z=>Array.isArray(z.range)&&z.range[2]===total&&(!z.range.every(Number.isSafeInteger)||z.range.length!==3||z.range[0]<1||z.range[1]<z.range[0]||z.range[1]>total));
}
function matchingPlacements(index,hit){
 const all=(index?.placements||[]).filter(z=>z.code===String(hit?.code||'').trim().toUpperCase());
 const m=String(hit?.pog||hit?.name||'').match(/\b(\d+(?:\.\d+)?)\s*(?:ft|feet)\b/i);
 if(!m||!all.length)return all;
 const widths=all.map(z=>printedWidth(String(z.text||'').split(/\bSegs?:/i)[0]));
 if(widths.some(w=>w==null))return all;
 return all.filter((z,i)=>Math.abs(widths[i]-Number(m[1]))<=.1000001);
}
function locate(index,hit){
 if(!index||!hit)return null;
 const code=String(hit.code||'').trim().toUpperCase(),m=String(hit.segment||'').match(/^(\d+)\s+of\s+(\d+)$/i),seg=m?+m[1]:null,total=m?+m[2]:null;
 let matches=matchingPlacements(index,hit);
 if(malformedRanges(matches,total))return {ambiguous:true};
 matches=straightSplitRanges(index,cornerSplitRanges(index,splitRanges(index,matches,total),total),total);
 if(!matches.length)return null;
 const ranges=matches.filter(z=>z.range&&seg>=z.range[0]&&seg<=z.range[1]&&total===z.range[2]);
 if(matches.some(z=>z.range)){if(!ranges.length)return null;matches=ranges;}
 // Repeated POG names without a printed differentiator must not yield an invented aisle.
 if(matches.length!==1)return {ambiguous:true};
 const z=matches[0],r=z.r.slice(),count=z.range?z.range[1]-z.range[0]+1:total,part=z.range?seg-z.range[0]+1:seg;
 let precise=count===1&&part===1,estimated=false;
 const order=placementOrder(index,z);
 const bounds=(z.axis===0||z.axis===1)?segmentBounds(r[z.axis],r[z.axis+2],z.boundaries,count,part,order):null;
 if(bounds){r[z.axis]=bounds.low;r[z.axis+2]=bounds.high;estimated=bounds.estimated;precise=!estimated;}
 if(z.inferredRange){precise=false;estimated=true;}
 const months=['january','february','march','april','may','june','july','august','september','october','november','december'],date=String(hit.month||'').match(/([A-Za-z]+)\s+(\d{4})/),mi=date?months.indexOf(date[1].toLowerCase()):-1;
 const outdated=!!(index.date&&mi>=0&&index.date.slice(0,7)<date[2]+'-'+String(mi+1).padStart(2,'0'));
 return {...z,r,precise,estimated,outdated,date:index.date};
}
const api={geometry,build,locate,validProfile,sideOrder,placementOrder,segmentBounds,splitRanges,cornerSplitRanges,printedWidth,matchingPlacements,straightSplitRanges,malformedRanges};if(typeof module==='object'&&module.exports)module.exports=api;else root.PogFloorplan=api;
})(typeof globalThis==='object'?globalThis:this);
