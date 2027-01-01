const $=id=>document.getElementById(id),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));

/* ---------- The sky: scrolling raises you through it ---------- */
let altitude=0,drawn=0;
function measure(){const top=$('thirteen').offsetTop||1;altitude=clamp(scrollY/top)}
const FRAG=`precision highp float;uniform vec2 r;uniform float a,t;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,k=.5;for(int i=0;i<5;i++){v+=k*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;k*=.5;}return v;}
vec3 ramp(vec3 c0,vec3 c1,vec3 c2,vec3 c3,vec3 c4){vec3 c=mix(c0,c1,smoothstep(0.,.06,a));c=mix(c,c2,smoothstep(.12,.42,a));c=mix(c,c3,smoothstep(.45,.72,a));return mix(c,c4,smoothstep(.72,1.,a));}
float star(vec2 p,float s,float th){vec2 g=p*s,i=floor(g),f=fract(g)-.5;float q=h(i);if(q<th)return 0.;vec2 o=(vec2(h(i+7.1),h(i+3.7))-.5)*.7;float d=length(f-o);float b=.45+.55*sin(t*(.5+q*1.5)+q*90.);return smoothstep(.09+.05*q,0.,d)*mix(.45,1.,b);}
void main(){vec2 u=gl_FragCoord.xy/r;float asp=r.x/r.y;vec2 p=vec2((u.x-.5)*asp,u.y);
vec3 top=ramp(vec3(.095,.325,.60),vec3(.08,.29,.55),vec3(.04,.165,.39),vec3(.02,.09,.245),vec3(.008,.035,.115));
vec3 bot=ramp(vec3(.69,.82,.90),vec3(.11,.35,.62),vec3(.08,.28,.55),vec3(.035,.14,.35),vec3(.015,.06,.17));
vec3 c=mix(bot,top,smoothstep(-.05,mix(.62,1.,smoothstep(0.,.2,a)),u.y));
float band=smoothstep(.0,.07,a)*(1.-smoothstep(.3,.5,a));float base=.16*(1.-smoothstep(0.,.1,a));
if(band+base>.002){vec2 q=vec2(p.x*1.15+t*.006,p.y*2.1+a*15.);float f=fbm(q+.6*fbm(q*1.3+t*.01));float d=smoothstep(.47,.82,f);float l=smoothstep(.40,.80,fbm(q+vec2(.05,.16)));
vec3 cc=mix(vec3(.50,.68,.85),vec3(.86,.93,.98),clamp(f*1.5-l*.55,0.,1.));c=mix(c,cc,d*(band*.44+base));
vec2 w=vec2(p.x*.55+t*.011,p.y*1.05+a*24.);float g=smoothstep(.5,.9,fbm(w+3.));c=mix(c,vec3(.66,.80,.92),g*band*.26);}
float sv=smoothstep(.42,.85,a);if(sv>0.){vec2 s=vec2(p.x,p.y+a*1.6);float m=fbm(vec2(s.x*1.4+s.y*.9,s.y*1.8-s.x)*1.6);c+=sv*vec3(.045,.065,.12)*smoothstep(.42,.8,m);
float z=star(s,22.,.93)+.6*star(s+4.3,44.,.93)+.34*star(s+9.1,80.,.9);c+=sv*z*vec3(.95,.97,1.);}
c+=(h(gl_FragCoord.xy+fract(t))-.5)/220.;gl_FragColor=vec4(c,1.);}`;
(function sky(){
 const cv=$('sky'),gl=cv.getContext('webgl',{antialias:false,powerPreference:'low-power'});
 const css=()=>{const k=[[28,90,159],[20,74,140],[10,42,99],[5,23,62],[2,9,29]],x=altitude*4,i=Math.min(3,x|0),m=k[i].map((v,j)=>Math.round(v+(k[i+1][j]-v)*(x-i)));cv.style.background=`linear-gradient(rgb(${m}) 35%,rgb(${m.map((v,j)=>Math.min(255,Math.round(v+(1-altitude)**3*[120,110,62][j]+10)))}))`};
 const plain=()=>{const f=()=>{measure();css()};addEventListener('scroll',f,{passive:true});addEventListener('resize',f);f()};
 if(!gl)return plain();
 const sh=(type,s)=>{const o=gl.createShader(type);gl.shaderSource(o,s);gl.compileShader(o);return o};
 const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(pr);
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS))return plain();
 gl.useProgram(pr);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.bindAttribLocation(pr,0,'p');gl.vertexAttribPointer(gl.getAttribLocation(pr,'p'),2,gl.FLOAT,false,0,0);
 const U=k=>gl.getUniformLocation(pr,k),ur=U('r'),ua=U('a'),ut=U('t');let q=Math.min(devicePixelRatio||1,1.5),slow=0,last=0,lost=false;
 const size=()=>{const w=Math.round(cv.clientWidth*q),h=Math.round(cv.clientHeight*q);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;gl.viewport(0,0,w,h)}};
 const paint=ms=>{size();gl.uniform2f(ur,cv.width,cv.height);gl.uniform1f(ua,drawn);gl.uniform1f(ut,still?0:ms/1000);gl.drawArrays(gl.TRIANGLES,0,3)};
 cv.addEventListener('webglcontextlost',()=>{lost=true;plain()});
 if(still){const f=()=>{measure();drawn=altitude;requestAnimationFrame(()=>paint(0))};addEventListener('scroll',f,{passive:true});addEventListener('resize',f);return f()}
 drawn=null;
 (function loop(ms){if(lost)return;requestAnimationFrame(loop);if(document.hidden)return;const gap=ms-last;if(gap<30)return;last=ms;measure();if(drawn===null)drawn=altitude;drawn+=(altitude-drawn)*.14;
  if(gap<400&&gap>55&&++slow>25&&q>.5){q*=.75;slow=0}else if(gap<=40)slow=Math.max(0,slow-1);paint(ms||0)})(0);
})();

/* ---------- Seeing sections ---------- */
const once=(el,fn,o={threshold:.35})=>{if(!el)return;const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();fn()}},o);io.observe(el)};
once(document.querySelector('.verses'),()=>document.querySelector('.verses').classList.add('seen'));
once(document.querySelector('.rain'),()=>document.querySelector('.rain').classList.add('seen'),{threshold:.12});
once(document.querySelector('.stars'),()=>{document.querySelector('.stars').classList.add('seen');const t=$('tally'),n=+t.textContent,t0=performance.now();if(still)return;(function go(now){const k=clamp((now-t0)/(n*55+300));t.textContent=Math.max(1,Math.round(n*k));if(k<1)requestAnimationFrame(go)})(t0)},{threshold:.15});
const lit=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)e.target.classList.add('lit')}),{rootMargin:'-32% 0px -32% 0px'});
$$('.lines li,.stack li').forEach(l=>lit.observe(l));
const railLinks=$$('.rail a'),evs=$$('.ev');
const rail=()=>{const y=innerHeight*.5,i=evs.findLastIndex?evs.findLastIndex(e=>e.getBoundingClientRect().top<y):-1;const end=evs.at(-1).getBoundingClientRect().bottom;document.querySelector('.rail').classList.toggle('show',i>=0&&end>0);railLinks.forEach((a,k)=>k===i?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'))};
addEventListener('scroll',()=>requestAnimationFrame(rail),{passive:true});rail();

/* ---------- Recitation ---------- */
const audio=new Audio();audio.preload='none';let playing=null;
const label=(b,t)=>{b.dataset.label??=b.lastElementChild.textContent;b.lastElementChild.textContent=t??b.dataset.label};
const halt=()=>{if(playing){playing.classList.remove('on');label(playing);playing=null}audio.pause()};
$$('.listen').forEach(b=>b.addEventListener('click',()=>{if(playing===b)return halt();halt();playing=b;b.classList.add('on');label(b,'Stop');audio.src=`https://everyayah.com/data/Yasser_Ad-Dussary_128kbps/${b.dataset.audio}.mp3`;audio.play().catch(()=>{if(playing===b&&audio.error)fail()})}));
const fail=()=>{const b=playing;if(!b)return;halt();label(b,'Didn’t load. Try again')};
audio.addEventListener('ended',halt);audio.addEventListener('error',fail);

/* ---------- One: open a verse ---------- */
$$('.verse-line').forEach(b=>b.addEventListener('click',()=>{const open=b.getAttribute('aria-expanded')==='true';$$('.verse-line').forEach(x=>x.setAttribute('aria-expanded','false'));b.setAttribute('aria-expanded',String(!open))}));

/* ---------- Three: words rise ---------- */
const sp=$('sparks'),sx=sp.getContext('2d');let bits=[],risers=[],running=false;
function sparkLoop(ms){const d=Math.min(devicePixelRatio||1,2),W=innerWidth,H=sp.clientHeight;if(sp.width!==Math.round(W*d)||sp.height!==Math.round(H*d)){sp.width=Math.round(W*d);sp.height=Math.round(H*d)}
 sx.setTransform(d,0,0,d,0,0);sx.clearRect(0,0,W,H);
 risers=risers.filter(o=>{const k=(ms-o.t)/o.len;if(k>=1){o.el.remove();return false}const e=k*k*(1.6-.6*k),y=o.y-(o.y+160)*e,x=o.x+Math.sin(k*5)*10;o.el.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%) scale(${1-.35*k})`;o.el.style.opacity=clamp(1.5-1.5*k*k);
  for(let i=0;i<3;i++)bits.push({x:x+(Math.random()-.5)*o.w*(1-.35*k),y:y+12,vx:(Math.random()-.5)*.25,vy:.25+Math.random()*.5,l:1,r:.6+Math.random()*1.7});return true});
 sx.fillStyle='#ffe2ab';bits=bits.filter(b=>{b.x+=b.vx;b.y+=b.vy;b.l-=.014;if(b.l<=0)return false;sx.globalAlpha=b.l*.85;sx.beginPath();sx.arc(b.x,b.y,b.r*(.4+b.l*.6),0,7);sx.fill();return true});sx.globalAlpha=1;
 if(risers.length||bits.length)requestAnimationFrame(sparkLoop);else running=false}
const said=new Set();
$$('.phrase-btn').forEach(b=>b.addEventListener('click',()=>{const w=b.querySelector('b'),r=w.getBoundingClientRect();said.add(b);
 $('rise-status').textContent=said.size===4?'Keep them on your tongue all day.':'To Him the good word ascends.';if(still)return;
 const el=document.createElement('div');el.className='rising';el.lang='ar';el.dir='rtl';el.textContent=w.textContent;el.style.cssText='left:0;top:0;font-size:'+getComputedStyle(w).fontSize;el.setAttribute('aria-hidden','true');document.body.append(el);
 risers.push({el,x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,t:performance.now(),len:3400});if(!running){running=true;requestAnimationFrame(sparkLoop)}}));

/* ---------- Four: one night ---------- */
const shift=$('shift'),shiftSay=$('shift-say');
const moments=[[0,'ʿAṣr. Both groups are with you as you pray.'],[16,'Night. One group stays with you until morning.'],[49,'Fajr. The other group arrives. Both are with you again as you pray.'],[59,'Those who stayed the night go up. Allah asks them: “How did you leave My servants?”'],[78,'They say: “We left them praying, and we came to them while they were praying.”']];
function setShift(){const v=+shift.value,x=v*10;$('reveal-r').setAttribute('width',x);$('asc').style.strokeDashoffset=1-clamp((v-56)/20);const s=moments.findLast?moments.findLast(m=>v>=m[0])[1]:moments.filter(m=>v>=m[0]).pop()[1];if(shiftSay.textContent!==s)shiftSay.textContent=s}
let touched=false;shift.addEventListener('input',()=>{touched=true;setShift()});setShift();
once(document.querySelector('.shift-box'),()=>{if(still||touched)return;const t0=performance.now();(function go(t){if(touched)return;const k=clamp((t-t0)/2600);shift.value=4+26*(1-(1-k)**3);setShift();if(k<1)requestAnimationFrame(go)})(t0)},{threshold:.7});

/* ---------- Five: fifty to five ---------- */
const dots=$$('#dots i');let left=50;
function prayers(){$('left').textContent=left;dots.forEach((d,i)=>{d.classList.toggle('gone',i>=left);d.style.setProperty('--d',i>=left?i-left:0);d.classList.toggle('kept',left===5&&i<5)});
 $('ask').disabled=left===5;$('ask-reset').hidden=left===50;$('ask').textContent=left===50?'He went back and asked':left===5?'Five remain':'He went back again';
 $('left-say').textContent=left===5?'prayers, and each one counts as ten':'prayers every day and night';
 $('five-say').textContent=left===50?'':left===5?'You pray five and are rewarded for fifty. That gift came from above the seven heavens.':'Down to Mūsā, then back to his Lord.'}
$('ask').addEventListener('click',()=>{if(left>5){left-=5;prayers()}});$('ask-reset').addEventListener('click',()=>{left=50;prayers();$('ask').focus()});

/* ---------- Six: ʿArafah ---------- */
(function crowd(){const cv=$('people'),x=cv.getContext('2d'),lines=$$('.witness span');let pts=[],wave=-1,raf=0;
 const lay=()=>{const d=Math.min(devicePixelRatio||1,2),w=cv.clientWidth,h=cv.clientHeight;cv.width=w*d;cv.height=h*d;x.setTransform(d,0,0,d,0,0);pts=[];let s=5;const R=()=>(s=s*16807%2147483647)/2147483647;
  for(let row=0;row<30;row++){const k=row/29,y=h*(.12+.86*Math.pow(k,1.6)),z=2+k*k*11,gap=z*2.9;for(let px=-gap;px<w+gap;px+=gap)pts.push([px+(R()-.5)*gap*.8,y+(R()-.5)*z*1.3,z*(.75+R()*.35),k,R()])}paint(0)};
 const paint=()=>{const w=cv.clientWidth,h=cv.clientHeight;x.clearRect(0,0,w,h);for(const [px,py,z,k,o] of pts){const dist=Math.hypot(px-w/2,(py-h*.1)*2.2)/Math.hypot(w/2,h*2),g=wave<0?0:Math.max(0,1-Math.abs(wave-dist)*6);const b=.34+.3*o+.1*k;x.fillStyle=g>.02?`rgba(255,${Math.round(238-12*g)},${Math.round(240-69*g)},${Math.min(1,b+g*.6)})`:`rgba(225,236,248,${b})`;
   x.beginPath();x.ellipse(px,py-g*z*1.1,z*.62,z*.95,0,0,7);x.fill()}};
 const play=()=>{cancelAnimationFrame(raf);lines.forEach(l=>l.classList.remove('lit'));if(still){lines.forEach(l=>l.classList.add('lit'));return}const t0=performance.now()+300;(function go(t){const s=Math.max(0,(t-t0)/1900),i=Math.floor(s);if(i>=3){wave=-1;paint();return}if(t>=t0)lines[i].classList.add('lit');wave=(s-i)*1.35;paint();raf=requestAnimationFrame(go)})(performance.now())};
 lay();let W=innerWidth;addEventListener('resize',()=>{if(innerWidth!==W){W=innerWidth;lay()}});once(document.querySelector('.witness'),play,{threshold:.8});$('again').addEventListener('click',play)})();

/* ---------- Seven: the tower ---------- */
(function tower(){const g=$('tower-g'),NS='http://www.w3.org/2000/svg',MAX=14;let n=0;
 const say=['','','','Higher.','','','Higher still.','','','The sky looks no closer.','','','','','Still nothing. The Qur’an’s verdict: “Pharaoh’s scheme brought only ruin.”'];
 const width=i=>190-i*8.5;
 const add=()=>{const i=n++,w=width(i),y=556-(i+1)*62,s=document.createElementNS(NS,'g');s.setAttribute('class','storey');const el=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);s.append(e)};
  el('rect',{x:200-w/2,y,width:w,height:62,fill:'#c98d5b'});el('rect',{x:200,y,width:w/2,height:62,fill:'#a56c43'});el('rect',{x:200-w/2-5,y:y-5,width:w+10,height:9,fill:'#e3b07c'});
  const c=Math.max(2,Math.floor(w/42));for(let k=0;k<c;k++){const cx=200-w/2+w*(k+.5)/c;el('path',{d:`M${cx-7} ${y+62}v-26a7 8 0 0 1 14 0v26z`,fill:'#4d2c1d'})}
  for(let r=1;r<3;r++)el('path',{d:`M${200-w/2} ${y+r*10+2}h${w}`,stroke:'#00000018','stroke-width':1.2});g.append(s)};
 const view=()=>{const k=Math.min(1,290/(n*62));g.style.transformOrigin='200px 556px';g.style.transform=`scale(${k})`;$('tower-say').textContent=say.slice(0,n+1).filter(Boolean).pop()||'';$('build').disabled=n>=MAX;$('build-reset').hidden=n<=2};
 add();add();view();$('build').addEventListener('click',()=>{if(n<MAX){add();view()}});$('build-reset').addEventListener('click',()=>{g.replaceChildren();n=0;add();add();view();$('build').focus()})})();

/* ---------- Twelve: the options ---------- */
$$('.choices button').forEach(b=>b.addEventListener('click',()=>{$$('.choices button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));b.classList.add(b.dataset.right?'yes':'no');$('think-say').textContent=b.dataset.say}));

/* ---------- The wall ---------- */
$$('.stars button').forEach(b=>b.addEventListener('click',()=>{$$('.stars button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));const d=b.dataset,p=(c,t)=>{const e=document.createElement('p');e.className=c;e.textContent=t;return e},a=p('ar '+b.className,d.ar);a.lang='ar';a.dir='rtl';const r=p('',''),l=document.createElement('a');l.className='src';l.href=d.url;l.target='_blank';l.rel='noopener';l.textContent=d.ref;r.append(l);$('picked').replaceChildren(a,p('en',d.en),r)}));

/* ---------- Share ---------- */
$('share').addEventListener('click',async()=>{const url=location.origin+location.pathname;try{if(navigator.share)await navigator.share({title:'Where is Allah?',url});else{await navigator.clipboard.writeText(url);$('share-say').textContent='Link copied.'}}catch(e){if(e.name!=='AbortError')$('share-say').textContent='Copy this link: '+url}});
