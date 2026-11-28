// Capability-based budget, not device name/year detection. Unknown hardware is
// treated normally and measured by the adaptive renderer rather than guessed.
type DeviceHints={mobile:boolean;memory?:number;cores?:number;saveData?:boolean};
export function deviceGraphicsPolicy(hints:DeviceHints){
 const constrained=hints.mobile&&(hints.saveData===true||(typeof hints.memory==='number'&&hints.memory>0&&hints.memory<=2)||(typeof hints.cores==='number'&&hints.cores>0&&hints.cores<=4));
 return {constrained,initialEdge:constrained?480:640,maxEdge:constrained?640:1080,adaptivePixels:constrained?300000:560000,enhancedPixels:constrained?300000:900000,preferLowMesh:constrained};
}
export function currentDeviceGraphicsPolicy(mobile:boolean){
 const hints=navigator as Navigator&{deviceMemory?:number;connection?:{saveData?:boolean}};
 return deviceGraphicsPolicy({mobile,...(typeof hints.deviceMemory==='number'?{memory:hints.deviceMemory}:{}),cores:hints.hardwareConcurrency,saveData:hints.connection?.saveData===true});
}
