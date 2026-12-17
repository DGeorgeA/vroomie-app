/* Vroomie diagnostic dial: instrument-style core with live scan readout, pronounced reactive waveform ring,
   optional "Nebula" glow. Read-only visual tap on window.__vrAnalyser / __vrTest / __vrLive; never touches the analysis path. */
(function(){
  var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KEY='vroomie.nebula';var nebula=localStorage.getItem(KEY)==='on';
  var GOLD='253,224,71',ALERT='249,115,22',OK='134,239,172';
  var STAGES={'Engine sound reference check':'Engine Sound','Starting and idle reference check':'Start & Idle','Repeat sound reference check':'Repeat Sound'};
  var buf=null,tbuf=null,smooth=0,ripples=[],lastRipple=0,seenMode=false,disc=null,started=0,alertMix=0,nameFade=0,lastName='';
  window.__vrDisclaim=function(name){var h=document.querySelector('.vr-orb-host');if(!h)return;
    if(disc)disc.remove();disc=document.createElement('div');disc.className='vr-disclaim';disc.setAttribute('role','status');
    disc.innerHTML='<strong>'+name+'</strong><span>Vehicle parked safely · well-ventilated area · keep clear of moving and hot parts. Results are reference matches, not a confirmed diagnosis.</span>';
    h.appendChild(disc);var d=disc;setTimeout(function(){d.classList.add('out')},2000);setTimeout(function(){d.remove()},2700)};
  function wrap(ctx,text,max){var w=text.split(' '),lines=[],cur='';w.forEach(function(x){var t=cur?cur+' '+x:x;if(ctx.measureText(t).width>max&&cur){lines.push(cur);cur=x}else cur=t});if(cur)lines.push(cur);
    if(lines.length>2){lines=lines.slice(0,2);lines[1]=lines[1].replace(/\s*\S*$/,'')+'…'}return lines}
  function spaced(ctx,px){if(ctx.letterSpacing!==undefined)ctx.letterSpacing=px+'px'}
  function setupHost(h){
    var c=document.createElement('canvas');c.className='vr-orb';h.insertBefore(c,h.firstChild);
    var tools=document.createElement('div');tools.className='vr-orb-tools';
    tools.innerHTML='<div class="vr-promo"><svg viewBox="0 0 24 24"><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/></svg><span>BLACK FRIDAY<small>AI mode 100% free · 30 days</small></span></div>'+
      '<label class="vr-nebula"><span>NEBULA</span><button type="button" role="switch" aria-label="Nebula mode"><i></i></button></label>';
    h.appendChild(tools);var b=tools.querySelector('button');b.setAttribute('aria-checked',String(nebula));
    b.onclick=function(){nebula=!nebula;localStorage.setItem(KEY,nebula?'on':'off');b.setAttribute('aria-checked',String(nebula))};
    var ctx=c.getContext('2d');var hit=document.createElement('button');hit.type='button';hit.className='vr-orb-hit';hit.setAttribute('aria-label','Start or stop scan');h.appendChild(hit);
    function ctrl(){return [].slice.call(h.querySelectorAll('section button')).filter(function(x){return /start recording|stop check|saving/i.test(x.textContent)})[0]}
    hit.onclick=function(){var t=ctrl();t&&!t.disabled&&t.click()};
    function frame(){if(!h.isConnected)return;var r=window.devicePixelRatio||1,W=h.clientWidth,H=h.clientHeight;
      if(c.width!==W*r||c.height!==H*r){c.width=W*r;c.height=H*r}ctx.setTransform(r,0,0,r,0,0);ctx.clearRect(0,0,W,H);
      var a=window.__vrAnalyser,n=120,vals=new Array(n),lvl=0,now=performance.now()/1000,cb=ctrl(),saving=cb&&/saving/i.test(cb.textContent);
      if(a&&a.frequencyBinCount){if(!started)started=now;if(!buf||buf.length!==a.frequencyBinCount)buf=new Uint8Array(a.frequencyBinCount);a.getByteFrequencyData(buf);
        var step=Math.max(1,Math.floor(buf.length*0.5/n));for(var i=0;i<n;i++){var v=buf[i*step]/255;vals[i]=v;lvl+=v}lvl/=n;seenMode=seenMode||!!window.__vrMode}
      else{started=0;if(seenMode){window.__vrMode=null;seenMode=false}for(var j=0;j<n;j++)vals[j]=reduce?0.03:0.025+0.02*Math.sin(now*1.2+j*0.26);lvl=reduce?0:0.02}
      smooth+=(lvl-smooth)*0.2;
      var test=window.__vrTest,live=a?window.__vrLive:null,flag=!!(live&&(live.kind==='match'||live.n>0||live.last));
      alertMix+=((flag?1:0)-alertMix)*0.06;
      var col=function(al){var g=[253,224,71],o=[249,115,22];return 'rgba('+g.map(function(x,k){return Math.round(x+(o[k]-x)*alertMix)}).join(',')+','+al+')'};
      var cx=W/2,cy=Math.min(H*0.36,218),R=Math.min(W*0.27,108);
      hit.style.left=(cx-R)+'px';hit.style.top=(cy-R)+'px';hit.style.width=hit.style.height=(2*R)+'px';
      if(nebula){var rot=reduce?0:now*0.22;for(var q=0;q<6;q++){var ang=rot+q*Math.PI/3,dist=R*(0.5+smooth*0.5),rad=R*(1.45+smooth*0.8);
          var gx=cx+Math.cos(ang)*dist,gy=cy+Math.sin(ang)*dist,g=ctx.createRadialGradient(gx,gy,0,gx,gy,rad);
          g.addColorStop(0,'hsla('+(q*60+now*12)%360+',80%,58%,'+(0.2+smooth*0.3)+')');g.addColorStop(1,'hsla(0,0%,0%,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(gx,gy,rad,0,7);ctx.fill()}}
      // Ripples while listening (Shazam-like pulse, restrained)
      if(a&&!reduce&&now-lastRipple>0.9-smooth*0.4){ripples.push({t:now});lastRipple=now}
      ripples=ripples.filter(function(p){return now-p.t<2.4});
      ripples.forEach(function(p){var k=(now-p.t)/2.4;ctx.strokeStyle=col(0.22*(1-k));ctx.lineWidth=1;ctx.beginPath();ctx.arc(cx,cy,R*(1.05+k*0.75),0,7);ctx.stroke()});
      // Reactive waveform: per-point springs with onset kicks (spike + wobble)
      if(!window.__vrW||window.__vrW.length!==n){window.__vrW=[];for(var z=0;z<n;z++)window.__vrW.push({p:0,v:0})}
      var W8=window.__vrW,td=0;
      if(a){if(!tbuf||tbuf.length!==a.fftSize)tbuf=new Uint8Array(a.fftSize);a.getByteTimeDomainData(tbuf);for(var u=0;u<tbuf.length;u+=8){var dv=Math.abs(tbuf[u]-128)/128;if(dv>td)td=dv}}
      var onset=a&&(lvl-smooth>0.02||td>0.3);
      for(var m2=0;m2<n;m2++){var pt=W8[m2],tgt=vals[m2]*(1+td*1.4);
        if(onset&&!reduce)pt.v+=(Math.random()*0.16+0.05)*Math.min(1,vals[m2]+td)*(m2%3?0.6:1.3);
        pt.v+=(tgt-pt.p)*0.22;pt.v*=0.78;pt.v=Math.max(-0.22,Math.min(0.22,pt.v));pt.p=Math.max(-0.08,Math.min(0.85,pt.p+pt.v))}
      var wob=reduce?0:Math.min(0.3,0.03+smooth*0.45+td*0.25),base=R*1.07,amp=R*0.5;
      ctx.beginPath();for(var m=0;m<=n;m++){var idx=m%n,pv=(W8[(idx+n-1)%n].p+W8[idx].p*2+W8[(idx+1)%n].p)/4,an=idx/n*Math.PI*2-Math.PI/2,
        w=Math.sin(an*3+now*4.3)*wob*0.18+Math.sin(an*5-now*6.1)*wob*0.1,rr=base+Math.max(0,pv)*amp+w*R*0.5;
        var x=cx+Math.cos(an)*rr,y=cy+Math.sin(an)*rr;m?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.closePath();
      ctx.fillStyle=col(0.05+smooth*0.18);ctx.fill();ctx.strokeStyle=col(0.95);ctx.lineWidth=2;ctx.shadowColor=col(0.8);ctx.shadowBlur=6+smooth*24;ctx.stroke();ctx.shadowBlur=0;
      ctx.lineCap='round';for(var k2=0;k2<n;k2+=2){var pk=Math.max(0,W8[k2].p),an2=k2/n*Math.PI*2-Math.PI/2,r0=base+pk*amp+R*0.08,l2=pk*R*0.24;
        if(l2<1.5)continue;ctx.strokeStyle=col(0.3+pk*0.6);ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(cx+Math.cos(an2)*r0,cy+Math.sin(an2)*r0);ctx.lineTo(cx+Math.cos(an2)*(r0+l2),cy+Math.sin(an2)*(r0+l2));ctx.stroke()}
      // Instrument core: dark glass, gold bezel, tick scale
      var cg=ctx.createRadialGradient(cx,cy-R*0.4,R*0.1,cx,cy,R);cg.addColorStop(0,'#1c1917');cg.addColorStop(0.7,'#0c0a09');cg.addColorStop(1,'#000');
      ctx.fillStyle=cg;ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.fill();
      ctx.strokeStyle=col(0.85);ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.stroke();
      for(var t=0;t<60;t++){var ta=t/60*Math.PI*2-Math.PI/2,big=t%5===0,r1=R*0.9,r2=R*(big?0.81:0.86);ctx.strokeStyle=col(big?0.5:0.2);ctx.lineWidth=big?1.4:1;
        ctx.beginPath();ctx.moveTo(cx+Math.cos(ta)*r1,cy+Math.sin(ta)*r1);ctx.lineTo(cx+Math.cos(ta)*r2,cy+Math.sin(ta)*r2);ctx.stroke()}
      // Progress arc (Full Check: total 5:00; quick scan: auto-stop at 2:00)
      var el=test&&test.s!=null?test.s:(a?Math.floor(now-started):0),tot=test?300:120;
      if(a||test){ctx.strokeStyle=col(0.95);ctx.lineWidth=3;ctx.beginPath();ctx.arc(cx,cy,R*0.955,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.min(1,el/tot));ctx.stroke()}
      var gl=ctx.createLinearGradient(cx,cy-R,cx,cy-R*0.2);gl.addColorStop(0,'rgba(255,255,255,.07)');gl.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=gl;ctx.beginPath();ctx.ellipse(cx,cy-R*0.5,R*0.62,R*0.36,0,0,7);ctx.fill();
      // Centre readout
      ctx.textAlign='center';ctx.textBaseline='middle';
      var name=test?(STAGES[test.stage]||test.stage||'Full Check'):(window.__vrMode||'Engine Scan');
      if(name!==lastName){lastName=name;nameFade=0}nameFade=Math.min(1,nameFade+0.04);
      if(a||test){
        var pulse=reduce?1:0.5+0.5*Math.sin(now*4);
        ctx.font='700 8px Orbitron,sans-serif';spaced(ctx,2.5);var lab=saving?'SAVING REPORT':(test?(/announcing|starting/.test(test.phase)?'GET READY':test.phase==='processing'?'ANALYSING':'STAGE '+(Math.min(2,test.s/100|0)+1)+' OF 3'):'SCANNING');
        var lw=ctx.measureText(lab).width;ctx.fillStyle='rgba(239,68,68,'+(0.5+0.5*pulse)+')';ctx.beginPath();ctx.arc(cx-lw/2-7,cy-R*0.52,2.6,0,7);ctx.fill();
        ctx.fillStyle='rgba(161,161,170,1)';ctx.fillText(lab,cx,cy-R*0.52);
        var breathe=reduce?1:0.72+0.28*Math.sin(now*1.6);ctx.font='700 13px Orbitron,sans-serif';spaced(ctx,1.5);ctx.fillStyle='rgba('+GOLD+','+(nameFade*breathe)+')';
        ctx.fillText(name.toUpperCase(),cx,cy-R*0.3);
        ctx.font='700 26px Orbitron,sans-serif';spaced(ctx,1);ctx.fillStyle='#fafafa';var mm=Math.floor(el/60),ss=('0'+el%60).slice(-2);ctx.fillText(mm+':'+ss,cx,cy+R*0.0);
        ctx.font='500 9px Orbitron,sans-serif';spaced(ctx,1.5);ctx.fillStyle='rgba(113,113,122,1)';ctx.fillText('/ '+(tot/60)+':00',cx,cy+R*0.2);
        var st,sc,detail=null;
        if(flag){st=live.n>1?live.n+' POSSIBLE ISSUES':'POSSIBLE ISSUE';sc='rgba('+ALERT+',1)';detail=live.kind==='match'?live.name:live.last}
        else if(live&&live.kind==='clear'){st='NO ANOMALY SO FAR';sc='rgba('+OK+',.9)'}
        else {st='CALIBRATING…';sc='rgba(161,161,170,'+(0.55+0.45*pulse)+')'}
        ctx.font='700 9px Orbitron,sans-serif';spaced(ctx,1.8);ctx.fillStyle=sc;
        if(flag){var bw=ctx.measureText(st).width+22;ctx.strokeStyle='rgba('+ALERT+',.6)';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect?ctx.roundRect(cx-bw/2,cy+R*0.36-9,bw,18,9):ctx.rect(cx-bw/2,cy+R*0.36-9,bw,18);ctx.stroke()}
        ctx.fillText(st,cx,cy+R*0.36);
        if(detail){ctx.font='500 10px Inter,sans-serif';spaced(ctx,0);ctx.fillStyle='rgba(254,215,170,.95)';wrap(ctx,detail,R*1.25).forEach(function(l,ix){ctx.fillText(l,cx,cy+R*0.56+ix*12)})}
      } else {
        ctx.font='700 8px Orbitron,sans-serif';spaced(ctx,3);ctx.fillStyle='rgba(113,113,122,1)';ctx.fillText('SYSTEM READY',cx,cy-R*0.36);
        ctx.font='700 17px Orbitron,sans-serif';spaced(ctx,2);ctx.fillStyle='rgba('+GOLD+',1)';ctx.fillText('TAP TO',cx,cy-R*0.06);ctx.fillText('SCAN',cx,cy+R*0.16);
        ctx.font='500 10px Inter,sans-serif';spaced(ctx,0);ctx.fillStyle='rgba(161,161,170,1)';ctx.fillText('Engine sound diagnostics',cx,cy+R*0.42);
      }
      spaced(ctx,0);requestAnimationFrame(frame)}
    requestAnimationFrame(frame)}
  function disclose(p){if(p.dataset.vrDone)return;p.dataset.vrDone='1';var more=document.createElement('button');more.type='button';more.className='vr-disclose-more';
    more.innerHTML='<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg><span>Microphone used only during a scan · Details</span>';more.onclick=function(){p.classList.remove('vr-faded');more.style.display='none';setTimeout(function(){p.classList.add('vr-faded');more.style.display=''},6000)};
    p.parentNode.insertBefore(more,p.nextSibling);more.style.display='none';
    setTimeout(function(){p.classList.add('vr-faded');more.style.display=''},2000)}
  function scan(){document.querySelectorAll('.vr-orb-host').forEach(function(h){if(!h.querySelector('canvas.vr-orb'))setupHost(h);
      var act=window.__vrTest?'full':(window.__vrMode==='Ethanol Check'&&window.__vrAnalyser?'eth':'');h.querySelectorAll('.vr-circle').forEach(function(el){el.classList.toggle('vr-on',(act==='full'&&el.classList.contains('vr-circle-full'))||(act==='eth'&&el.classList.contains('vr-circle-ethanol')))})});
    document.querySelectorAll('p.vr-disclose').forEach(disclose);[['.vr-circle-full','<svg viewBox="0 0 24 24"><path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/></svg>'],['.vr-circle-ethanol','<svg viewBox="0 0 24 24"><path d="M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z"/></svg>']].forEach(function(q){document.querySelectorAll(q[0]).forEach(function(el){if(!el.querySelector('svg'))el.insertAdjacentHTML('afterbegin',q[1])})})}
  new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});setInterval(scan,500);
})();
