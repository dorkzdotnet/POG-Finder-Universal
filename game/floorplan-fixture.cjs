// A wholly synthetic store: no real floorplan, aisle numbers, or store data.
function makeFloorplan(moved=false){
 const rect=(x,y,w,h)=>`0.3 0.85 0.55 rg 0 0 0 RG ${x} ${800-y-h} ${w} ${h} re B\n`;
 const line=(x,y,txt,size=7)=>`BT /F1 ${size} Tf 1 0 0 1 ${x} ${800-y} Tm (${txt}) Tj ET\n`;
 const tick=(x,y)=>`${x} ${800-y} m ${x} ${798-y} l S\n`;
 const lineV=(x,y,txt,size=7)=>`BT /F1 ${size} Tf 0 -1 1 0 ${x} ${800-y} Tm (${txt}) Tj ET\n`;
 const tickV=(x,y)=>`${x} ${800-y} m ${x+2} ${800-y} l S\n`;
 let s='0.5 w\n';
 for(let row=0;row<2;row++){const y=200+row*70;s+=line(210,row===0?y+27:y-10,"A0"+(row+1)+"A 40' FAKE "+(row===0?"<-----":"----->"));for(let k=0;k<3;k++){const x=150+k*67,code=row===0?(k===0?'TEST - ALPHA 16 ft Segs: 1-2 of 4':k===1?'BBBB 8 ft':'CCCC 8 ft'):(k===0?'TEST - ALPHA 16 ft Segs: 3-4 of 4':k===1?'DDDD 8 ft':'EEEE 8 ft');s+=rect(x,y,67,16)+line(x+2,y+8,code,k===0?3.4:6)+(row===1&&k===1?"":tick(x+33.5,y+17));}}
 // Two opposite-facing vertical perimeter shelves, with their labels on the
 // aisle-facing side and identical printed arrows.
 for(const [x,markerX,id,code] of [[500,489,'P01A','VRT1'],[610,626,'P02A','VRT2']]){
  s+=rect(x,200,12,80)+lineV(x+2,203,code+' - 16 ft',5)+lineV(markerX,202,id+" 16' FAKE ----->",6);
  for(const y of [220,240,260])s+=tickV(x-2,y);
 }
 s+=rect(400,310,50,20)+line(404,322,'WALL 8 ft')+line(80,720,'Name: 9999 DBKey: 1')+line(300,720,'Live Date: 12/01/2026');
 if(moved)s=s.replace('BBBB 8 ft','ZZZZ 8 ft').replace('DDDD 8 ft','BBBB 8 ft');
 const ob=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 800] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>','<< /Length '+Buffer.byteLength(s)+' >>\nstream\n'+s+'endstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 let p='%PDF-1.4\n',offsets=[0];ob.forEach((o,i)=>{offsets.push(Buffer.byteLength(p));p+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const x=Buffer.byteLength(p);p+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(i=>String(i).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';return Buffer.from(p);
}
module.exports={makeFloorplan,profile:{version:1,storeId:'9999',pointsPerFoot:5,aisles:{A01A:41,A02A:52}}};
