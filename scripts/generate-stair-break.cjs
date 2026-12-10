// Run with Node to rebuild the original crack / paper / low-impact sound.
const fs=require('node:fs');
const path=require('node:path');
const sampleRate=44100,duration=.36,count=Math.floor(sampleRate*duration);
const samples=new Float32Array(count);let seed=90721,low=0,previous=0,peak=0;
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296*2-1;};
for(let i=0;i<count;i++){
  const t=i/sampleRate,noise=random();low+=.1*(noise-low);
  const crack=(noise-previous)*.48*Math.exp(-t*75);previous=noise;
  const thud=Math.sin(2*Math.PI*(92*t-55*t*t))*.34*Math.exp(-t*15);
  const crumble=low*.85*Math.exp(-t*10);
  let splinters=0;
  for(const onset of [.025,.057,.104,.165]){
    const age=t-onset;if(age>=0)splinters+=noise*.16*Math.exp(-age*85);
  }
  const fadeIn=Math.min(1,t/.0015),fadeOut=Math.min(1,(duration-t)/.015);
  samples[i]=(crack+thud+crumble+splinters)*fadeIn*fadeOut;peak=Math.max(peak,Math.abs(samples[i]));
}
const wav=Buffer.alloc(44+count*2);
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(sampleRate,24);wav.writeUInt32LE(sampleRate*2,28);
wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(count*2,40);
for(let i=0;i<count;i++)wav.writeInt16LE(Math.round(samples[i]/peak*.86*32767),44+i*2);
const output=path.join(__dirname,'../assets/sound/stair_break.wav');fs.writeFileSync(output,wav);
console.log(`Created ${path.basename(output)} (${duration}s, ${sampleRate} Hz, mono PCM)`);
