import * as THREE from 'three';

// Per-fit color texture derivatives. Never change vendor source pixels or shared texture sources.
export function adaptCharacterColorMaps(root:THREE.Object3D,maxEdge:number){
 const replacements:{mesh:THREE.Mesh;original:THREE.Material|THREE.Material[];adapted:THREE.Material|THREE.Material[]}[]=[];
 const clones=new Map<THREE.Material,THREE.Material>(),textures=new Map<THREE.Texture,THREE.Texture>(),canvases:HTMLCanvasElement[]=[];
 let beforePixels=0,afterPixels=0,closed=false;
 const restore=()=>{
  if(closed)return;closed=true;
  for(const {mesh,original,adapted} of replacements)if(mesh.material===adapted)mesh.material=original;
  for(const material of clones.values())material.dispose();
  for(const texture of textures.values())texture.dispose();
  for(const canvas of canvases){canvas.width=0;canvas.height=0;}
  replacements.length=0;clones.clear();textures.clear();canvases.length=0;
 };
 const reduce=(map:THREE.Texture)=>{
  const cached=textures.get(map);if(cached)return cached;
  if(!Number.isFinite(maxEdge)||maxEdge<256||map.isRenderTargetTexture||(map as THREE.DataTexture).isDataTexture||(map as THREE.CompressedTexture).isCompressedTexture||(map as THREE.VideoTexture).isVideoTexture||(map.mipmaps?.length??0)>0)return null;
  const image=map.image as CanvasImageSource&{width:number;height:number};
  if(!image||!Number.isFinite(image.width)||!Number.isFinite(image.height)||Math.min(image.width,image.height)<=0||Math.max(image.width,image.height)<=maxEdge)return null;
  const scale=maxEdge/Math.max(image.width,image.height);
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.floor(image.width*scale));canvas.height=Math.max(1,Math.floor(image.height*scale));
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  try{ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,canvas.width,canvas.height);}
  catch{canvas.width=0;canvas.height=0;return null;}
  const result=map.clone();result.source=new THREE.Source(canvas);result.needsUpdate=true;
  textures.set(map,result);canvases.push(canvas);beforePixels+=image.width*image.height;afterPixels+=canvas.width*canvas.height;
  return result;
 };
 try{
  root.traverse(object=>{
   const mesh=object as THREE.Mesh;if(!mesh.isMesh)return;
   const original=mesh.material;
   const adapt=(material:THREE.Material)=>{
    const cached=clones.get(material);if(cached)return cached;
    const source=material as THREE.MeshStandardMaterial;
    if(!source.isMeshStandardMaterial||!source.map)return material;
    const map=reduce(source.map);if(!map)return material;
    const copy=source.clone();copy.map=map;copy.needsUpdate=true;clones.set(material,copy);return copy;
   };
   const adapted=Array.isArray(original)?original.map(adapt):adapt(original);
   const changed=Array.isArray(original)&&Array.isArray(adapted)?original.some((m,i)=>m!==adapted[i]):original!==adapted;
   if(changed){replacements.push({mesh,original,adapted});mesh.material=adapted;}
  });
  return {beforePixels,afterPixels,textureCount:textures.size,restore};
 }catch(error){restore();throw error;}
}
