// Offline compatibility for a bounded recording. Never overwrite or send the source.
const limit = 32 * 1024 ** 2;
const outputLimit = 96 * 1024 ** 2;
const ascii=(view:DataView,at:number,value:string)=>at>=0&&at+value.length<=view.byteLength&&
  [...value].every((char,index)=>view.getUint8(at+index)===char.charCodeAt(0));

function wave(name:string, rate:number, channels:number, frames:number, sample:(frame:number,channel:number)=>number) {
 const bytes=frames*channels*2;
 if (!Number.isInteger(rate) || rate<8000 || rate>192000 || channels<1 || channels>8 ||
     !Number.isSafeInteger(bytes) || bytes<2 || bytes>outputLimit) throw Error('This recording is too large for on-device conversion.');
 const wave=new DataView(new ArrayBuffer(44+bytes));
 const put=(at:number,text:string)=>[...text].forEach((char,i)=>wave.setUint8(at+i,char.charCodeAt(0)));
 put(0,'RIFF'); wave.setUint32(4,bytes+36,true); put(8,'WAVE'); put(12,'fmt ');
 wave.setUint32(16,16,true); wave.setUint16(20,1,true); wave.setUint16(22,channels,true);
 wave.setUint32(24,rate,true); wave.setUint32(28,rate*channels*2,true);
 wave.setUint16(32,channels*2,true); wave.setUint16(34,16,true); put(36,'data'); wave.setUint32(40,bytes,true);
 for(let frame=0,at=44;frame<frames;frame++) for(let ch=0;ch<channels;ch++,at+=2) {
   wave.setInt16(at,Math.max(-32768, Math.min(32767,Math.round(sample(frame,ch)*32768))),true);
 }
 return new File([wave.buffer],name.replace(/\.[^.]+$/,'')+'.wav',{type:'audio/wav'});
}

function aiff(name:string, buffer:ArrayBuffer):File|null {
 const view=new DataView(buffer);
 if (!ascii(view,0,'FORM') || (!ascii(view,8,'AIFF') && !ascii(view,8,'AIFC'))) return null;
 const compressed=ascii(view,8,'AIFC');
 const length=Math.min(view.byteLength,view.getUint32(4)+8);
 let channels=0,frames=0,bits=0,rate=0,offset=-1,last=0,little=false;
 for(let chunk=12;chunk+8<=length;){
   const size=view.getUint32(chunk+4), start=chunk+8, end=start+size;
   if(end>length)throw Error('The audio file is incomplete.');
   if(ascii(view,chunk,'COMM')&&size>=(compressed?22:18)){
     channels=view.getUint16(start); frames=view.getUint32(start+2); bits=view.getUint16(start+6);
     const exp=view.getUint16(start+8);
     if(exp&0x8000)throw Error('The audio sample rate is invalid.');
     rate=Math.round((view.getUint32(start+10)/2**31+view.getUint32(start+14)/2**63)*2**(exp-16383));
     little=compressed&&ascii(view,start+18,'sowt');
     if(compressed&&!little&&!ascii(view,start+18,'NONE')&&!ascii(view,start+18,'twos'))throw Error('This compressed AIFF format cannot be converted here.');
   }
   if(ascii(view,chunk,'SSND')&&size>=8){
     offset=start+8+view.getUint32(start);last=end;
   }
   chunk=end+(size%2);
 }
 const width=bits/8;
 if(![1,2,3,4].includes(width)||offset<0||offset+frames*channels*width>last)throw Error('This AIFF file has no supported PCM audio.');
 return wave(name,rate,channels,frames,(frame,channel)=>{
   const at=offset+(frame*channels+channel)*width;
   if(width===1)return view.getInt8(at)/128;
   if(width===2)return view.getInt16(at,little)/32768;
   if(width===4)return view.getInt32(at,little)/2147483648;
   const high=view.getInt8(at+(little?2:0)), mid=view.getUint8(at+1), low=view.getUint8(at+(little?0:2));
   return ((high<<16)|(mid<<8)|low)/8388608;
 });
}

export async function importCompatibleAudio(file:File,signal:AbortSignal):Promise<File> {
 if (file.size<=0 || file.size>limit) throw Error('On-device audio conversion accepts source files up to 32 MB.');
 signal.throwIfAborted();
 const buffer=await file.arrayBuffer();
 signal.throwIfAborted();
 const uncompressed=aiff(file.name,buffer);
 if(uncompressed)return uncompressed;
 if(typeof AudioContext!=='function')throw Error('This browser cannot convert the recording. Export as WAV or M4A first.');
 const context=new AudioContext();
 try{
   const audio=await context.decodeAudioData(buffer).catch(()=>{throw Error('This device can’t read that audio encoding. Export as WAV or M4A first.');});
   signal.throwIfAborted();
   const samples=Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i));
   return wave(file.name,audio.sampleRate,audio.numberOfChannels,audio.length,(frame,ch)=>samples[ch]![frame]!);
 }finally{void context.close().catch(()=>undefined);}
}
