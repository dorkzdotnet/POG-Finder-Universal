// The native detector and original software pass retain their existing scan order.
// The opt-in second pass is restricted to the same cropped guide as the original.
let invertedScanCanvas=null,invertedScanCtx=null;
async function decodeCanvas(){
 const found=new Map();
 const addNative=async(canvas,d)=>{if(!d)return;try{for(const z of await d.detect(canvas))if(/^\d{7,14}$/.test(z.rawValue))found.set(z.rawValue,{rawValue:z.rawValue,format:z.format})}catch{}};
 const addSoftware=img=>{for(const z of PogBarcode.decodeImageData(img))if(!found.has(z.rawValue))found.set(z.rawValue,z)};
 const results=()=>[...found.values()].filter(z=>Pog.keysFromScan(z.rawValue,z.format).length);
 const d=await nativeDetector();let img=null,softwareTried=false;
 await addNative(scanCanvas,d);
 if(!found.size){img=scanCtx.getImageData(0,0,scanCanvas.width,scanCanvas.height);addSoftware(img);softwareTried=true}
 let normal=results();
 if(prefs.dualPolarity!==true||indexedCameraResult(normal))return normal;

 // Only if no indexed normal match exists, reuse the in-memory crop.
 if(!img)img=scanCtx.getImageData(0,0,scanCanvas.width,scanCanvas.height);
 // An unindexed native reading must not suppress a valid normal software reading.
 if(!softwareTried){addSoftware(img);normal=results();if(indexedCameraResult(normal))return normal}
 for(let i=0;i<img.data.length;i+=4){
  img.data[i]=255-img.data[i];img.data[i+1]=255-img.data[i+1];img.data[i+2]=255-img.data[i+2];
 }
 addSoftware(img);
 let both=results();if(indexedCameraResult(both)||!d)return both;
 // Let the platform decoder try inverted formats not supported by the scanline fallback.
 if(!invertedScanCanvas){
  invertedScanCanvas=document.createElement('canvas');invertedScanCtx=invertedScanCanvas.getContext('2d',{willReadFrequently:true});
 }
 invertedScanCanvas.width=img.width;invertedScanCanvas.height=img.height;
 invertedScanCtx.putImageData(img,0,0);await addNative(invertedScanCanvas,d);
 return results();
}
