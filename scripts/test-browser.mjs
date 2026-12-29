// Run with a private JSON file containing an installed-plugin prepare RPC result.
// Never commit that file; it contains a one-time playback capability.
import { readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
const data = JSON.parse(await readFile(process.argv[2], 'utf8'));
const url = new URL(data.url);
// Browser verification on loopback; public TLS is verified separately.
const local = new URL(url.pathname.slice(url.pathname.indexOf('/video/')) + url.hash, 'http://127.0.0.1:9780').href;
try {
 await run('opencli', ['browser', '--session', 'streaming-verification', 'open', local]);
 const script = `(async()=>{
  const deadline=performance.now()+10000;
  let v;
  while(performance.now()<deadline){
   v=document.querySelector('audio:not([hidden]),video:not([hidden])');
   if(v?.src&&v.readyState>=1)break;
   await new Promise(r=>setTimeout(r,50));
  }
  if(!v?.src||v.readyState<1)throw Error('Media metadata unavailable');
  v.muted=true;
  const frame=()=>v.tagName==='VIDEO'&&v.requestVideoFrameCallback
    ?new Promise(r=>v.requestVideoFrameCallback(r))
    :new Promise(r=>setTimeout(r,300));
  const start=performance.now(); await v.play(); await frame(); v.pause();
  const first={ms:performance.now()-start,duration:v.duration,time:v.currentTime,buffered:Array.from({length:v.buffered.length},(_,i)=>[v.buffered.start(i),v.buffered.end(i)])};
  const seekStart=performance.now(),position=v.duration>30?v.duration-30:v.duration*.5;
  const sought=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Seek timeout')),5000);
   v.addEventListener('seeked',()=>{clearTimeout(timer);resolve();},{once:true});
  });
  v.currentTime=position;await sought;
  await v.play(); await frame(); v.pause();
  return {kind:v.tagName.toLowerCase(),first,seek:{ms:performance.now()-seekStart,time:v.currentTime,target:position},metrics:window.playbackMetrics,error:v.error?.message||null};
 })()`;
 const { stdout } = await run('opencli', ['browser', '--session', 'streaming-verification', 'eval', script], { timeout: 60000 });
 const result = JSON.parse(stdout);
 if (!result.ok || result.data.error || result.data.first.time <= 0 || result.data.seek.time <= result.data.seek.target) throw Error('Playback verification failed');
 console.log(JSON.stringify(result.data,null,2));
 if (process.argv[3]) await writeFile(process.argv[3],JSON.stringify(result.data,null,2));
} catch {
 // Do not print subprocess arguments or output that could contain the grant.
 console.error('Browser verification failed; inspect the local browser. No credentials logged.');
 process.exitCode=1;
}
