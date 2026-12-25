// Await the active controller before the standalone shell mounts Mini Omni.
export {};
if(new URLSearchParams(location.search).get('mode')==='skyline'){
 await import('./hero-villain-skyline.page');
}else{
 await import('./hero-evolution.page');
}
