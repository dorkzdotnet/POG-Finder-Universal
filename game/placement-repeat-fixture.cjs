// Synthetic repeat-page segment: first three pages share the same exact
// diagram stream; page four has a distinct diagram in the same crop.
const {makeFloorplan}=require('./floorplan-fixture.cjs');
function makeRepeated(){
 const orig=makeFloorplan().toString(),objects=[...orig.matchAll(/(\d+) 0 obj\n([\s\S]*?)\nendobj/g)].map(m=>m[2]);
 objects[1]=objects[1].replace('/Kids [3 0 R] /Count 1','/Kids [3 0 R 6 0 R 7 0 R 8 0 R] /Count 4');
 objects.push(objects[2],objects[2],objects[2].replace('/Contents 4 0 R','/Contents 9 0 R'));
 const stream='1 0 0 rg 150 580 67 20 re f\n';objects.push('<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream');
 let out='%PDF-1.4\n',offsets=[0];objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(out));out+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const x=Buffer.byteLength(out);
 out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(i=>String(i).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';return Buffer.from(out)
}
module.exports={makeRepeated};
