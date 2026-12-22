const fs=require('fs'),path=require('path'),assert=require('assert/strict'),vm=require('vm');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),script=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const version=Number(/FightEye v(\d+)/.exec(html)[1]),scope='https://fighteye.example/',name=`fighteye-v${version}-cache-v1`,previous=`fighteye-v${version-1}-cache-v1`,handlers={},entries=new Map(),deleted=[],network=[],installed=[];
let offline=false,failHTTP=false,activated=false,claimed=false;
const key=r=>typeof r==='string'?r:r.url;
const cache={
 addAll:async requests=>{for(const r of requests){installed.push(r);entries.set(r.url,'installed '+r.url)}},
 match:async r=>entries.has(key(r))?new Response(entries.get(key(r))):undefined,
 put:async(r,response)=>entries.set(key(r),await response.text())
};
const context={
 self:{registration:{scope},addEventListener:(event,fn)=>handlers[event]=fn,skipWaiting:()=>{activated=true},clients:{claim:()=>{claimed=true}}},
 caches:{open:async n=>{assert.equal(n,name);return cache},keys:async()=>[name,previous,'another-app-v1'],delete:async k=>deleted.push(k)},
 Request,Response,URL,fetch:async (r,options)=>{network.push({url:key(r),options});if(offline)throw Error('Offline');return new Response(failHTTP?'missing':'fresh '+key(r),{status:failHTTP?404:200})}
};
vm.runInNewContext(script,context);
const lifetime=async event=>{let pending;handlers[event]({waitUntil:p=>pending=p});assert(pending);await pending};
const request=(url,mode='cors',method='GET')=>({url:new URL(url,scope).href,mode,method});
const dispatch=r=>{let pending;handlers.fetch({request:r,respondWith:p=>pending=p});return pending};
(async()=>{
 await lifetime('install');assert(activated);assert(installed.every(r=>r.cache==='reload'));
 for(const p of ['styles.css','app.js','data/events.js']){
  assert(html.includes(p+'?v='+version));assert(entries.has(scope+p+'?v='+version));
 }
 await lifetime('activate');assert(claimed);assert.deepEqual(deleted,[previous]);
 const shell=scope+'index.html',original=entries.get(shell);
 const nav=request('/?fresh=1','navigate'),catalogue=request('data/events.js?v='+version);
 assert.equal(await (await dispatch(nav)).text(),'fresh '+nav.url);
 assert.equal(network.at(-1).options.cache,'no-store');assert.equal(entries.get(shell),original,'latest online document must not overwrite coherent offline shell');
 assert.equal(await (await dispatch(catalogue)).text(),'fresh '+catalogue.url,'weekly catalogue updates do not wait for an app release');
 assert.equal(network.at(-1).options.cache,'no-store');
 offline=true;
 assert.equal(await (await dispatch(catalogue)).text(),'fresh '+catalogue.url,'updated catalogue remains available offline');
 assert.equal(await (await dispatch(nav)).text(),original,'offline navigation returns installed shell');
 assert.equal(await (await dispatch(request('app.js?v='+version))).text(),'installed '+scope+'app.js?v='+version);
 assert.equal(dispatch(request('app.js?v='+(version+1))),undefined,'future version assets go directly to network');
 assert.equal(dispatch(request('/.netlify/functions/health')),undefined);
 assert.equal(dispatch(request('/data/events-api.json?t=123')),undefined);
 assert.equal(dispatch(request('https://another.example/a')),undefined);
 assert.equal(dispatch(request('/.netlify/functions/health','navigate')),undefined);
 assert.equal(dispatch(request('app.js?v='+version,'cors','POST')),undefined);
 entries.delete(scope+'app.js?v='+version);
 assert.equal((await dispatch(request('app.js?v='+version))).type,'error','missing offline script must not return HTML');
 offline=false;failHTTP=true;
 assert.equal((await dispatch(request('app.js?v='+version))).status,404);
 assert(!entries.has(scope+'app.js?v='+version),'failed asset response is not cached');
 failHTTP=false;
 assert.equal(await (await dispatch(request('app.js?v='+version))).text(),'fresh '+scope+'app.js?v='+version);
 assert(entries.has(scope+'app.js?v='+version));
 console.log('Service worker tests passed: coherent versioned offline shell, fresh navigation, no API caching, HTTP failure handling and scoped cache cleanup.');
})().catch(e=>{console.error(e);process.exitCode=1});
