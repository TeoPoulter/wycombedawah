import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const V='20270101-2';
const records=JSON.parse(fs.readFileSync(path.join(root,'evidence.json'),'utf8'));
const all=[...records.flatMap(r=>r.related||[]),...records];
const get=(id,excerpt)=>{const r=all.find(x=>x.id===id&&(excerpt===undefined||x.excerpt===excerpt));if(!r)throw Error('Missing record '+id);return r};
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const saw='<span class="saw" lang="ar" role="img" aria-label="peace and blessings be upon him">ﷺ</span>';
const src=r=>`<a class="src" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.reference)}</a>`;
const listen=(key,label='Listen')=>{const [s,a]=key.split(':');return `<button class="listen" type="button" data-audio="${s.padStart(3,'0')}${a.padStart(3,'0')}" aria-label="${label}, Qur’an ${key}"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-play" d="M8 5v14l11-7z"/><path class="i-stop" d="M7 6h10v12H7z"/></svg><span>${label}</span></button>`};
const ayah=(r,cls='')=>`<figure class="text ${cls}"><blockquote><p class="ar quran" lang="ar" dir="rtl">${esc(r.arabic)}</p><p class="en">${esc(r.translation)}</p></blockquote><figcaption>${listen(r.verseKeys[0],r.excerpt?'Hear the full verse':'Listen')}${src(r)}</figcaption></figure>`;
const hadith=(r,cls='')=>`<figure class="text ${cls}"><blockquote><p class="ar" lang="ar" dir="rtl">${esc(r.arabic)}</p><p class="en">${esc(r.translation)}</p></blockquote><figcaption>${src(r)}</figcaption></figure>`;
const head=(n,t)=>`<p class="nth">Evidence ${n}</p><h2 id="h-${n}">${t}</h2>`;

/* Evidence one: seven verses, one shared phrase */
const PHRASE='ٱسْتَوَىٰ عَلَى ٱلْعَرْشِ',ALT='عَلَى ٱلْعَرْشِ ٱسْتَوَىٰ';
const seven=['q-7-54','q-10-3','q-13-2','q-20-5','q-25-59','q-32-4','q-57-4'].map(id=>id==='q-20-5'?get(id):get(id,true));
const row=(r,i)=>{const p=r.arabic.includes(PHRASE)?PHRASE:ALT;if(!r.arabic.endsWith(p))throw Error('Phrase not at end of '+r.id);
 const lead=r.arabic.slice(0,-p.length);const en=esc(r.translation).replace(/(rose over the Throne)/,'<mark>$1</mark>');
 return `<li class="verse" style="--i:${i}"><button type="button" class="verse-line" aria-expanded="${id0(r)}" aria-controls="v-${r.id}"><span class="verse-ref">${r.verseKeys[0]}</span><span class="verse-ar quran" lang="ar" dir="rtl"><span class="lead">${esc(lead)}</span><span class="phrase">${esc(p)}</span></span></button><div class="verse-open" id="v-${r.id}"><div><p class="ar quran" lang="ar" dir="rtl">${esc(lead)}<span class="phrase">${esc(p)}</span></p><p class="en">${en}</p><p class="row">${listen(r.verseKeys[0],r.excerpt?'Hear the full verse':'Listen')}${src(r)}</p></div></div></li>`};
const id0=r=>r.id==='q-20-5';

/* Hills with hedgerow trees, drawn once at build time */
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const hill=(base,amp,f,ph)=>x=>base-amp*(Math.sin(x*f+ph)*.6+Math.sin(x*f*2.3+ph*1.7)*.28+Math.sin(x*f*5.1+ph)*.07);
const layer=(fn,color,trees,size)=>{let d='M0 400';for(let x=0;x<=1600;x+=20)d+=`L${x} ${fn(x).toFixed(1)}`;d+='L1600 400Z';let t='';
 for(let i=0;i<trees;i++){const cx=rnd()*1600,n=2+Math.floor(rnd()*5);for(let k=0;k<n;k++){const x=cx+k*size*1.1+rnd()*size,r=size*(.6+rnd()*.7);t+=`M${(x-r).toFixed(1)} ${(fn(x)-r*.55).toFixed(1)}a${r.toFixed(1)} ${(r*1.05).toFixed(1)} 0 1 0 ${(2*r).toFixed(1)} 0a${r.toFixed(1)} ${(r*1.05).toFixed(1)} 0 1 0 ${(-2*r).toFixed(1)} 0`}}
 return `<path fill="${color}" d="${d}"/><path fill="${color}" d="${t}"/>`};
const hills=`<svg class="hills" viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${layer(hill(150,60,.0042,1.2),'#6f9dbd',22,4)}${layer(hill(215,55,.0034,3.9),'#3f7391',20,7)}${layer(hill(290,48,.003,.4),'#1f4f66',16,12)}${layer(hill(360,30,.0026,2.3),'#0e3245',9,20)}</svg>`;

const q57=records.find(r=>r.id==='q-57-4'),mal=get('salaf-malik'),barr=get('ijma-ibn-abd-al-barr');
const faq=[
 ['Isn’t Allah everywhere?',`<p>His knowledge is everywhere. He sees you, hears you and knows what you whisper. He Himself is above His creation, not mixed into it.</p><p>One verse says both things together: He “rose over the Throne”, and “He is with you wherever you are, and Allah sees all that you do.”</p><p class="row">${listen('57:4')}${src(q57)}</p><p>Ibn ʿAbd al-Barr reports how the scholars among the Companions and their students explained this: “He is over the Throne, and His knowledge is in every place.” <a class="src" href="sources/#ijma-ibn-abd-al-barr">Read his words</a></p>`],
 ['So is He far away from me?',`<p>No. He is above you and He is near, and He answers.</p>${ayah(get('q-2-186'),'small')}`],
 ['Does “in heaven” mean the sky contains Him?','<p>No. It means He is high above. The sky is something He made, and nothing He made can hold Him or surround Him.</p><p><a class="src" href="sources/#scholar-ibn-taymiyyah">Ibn Taymiyyah on this point</a></p>'],
 ['Does He need the Throne?','<p>No. He doesn’t need the Throne or anything else. He created it.</p><p><a class="src" href="sources/#scholar-ibn-uthaymin">Ibn ʿUthaymīn on this point</a></p>'],
 ['How did He rise over it?',`<p>We aren’t told, so we don’t guess. Imam Mālik was asked exactly this. He answered:</p><p class="en">“${esc(mal.translation)}”</p><p><a class="src" href="sources/#salaf-malik">Read the report</a></p>`],
 ['Do all Muslims explain it this way?','<p>Not all. Some later schools of theology explain these texts differently. This page gives the Athari, or Salafi, understanding: take the words as they came, without comparing Allah to anything and without asking how.</p><p><a class="src" href="sources/#reading-guide">How the sources were chosen</a></p>']
];
const early=[['salaf-awzai','Al-Awzāʿī','died 157 AH'],['salaf-malik','Mālik ibn Anas','died 179 AH'],['salaf-ibn-mubarak','ʿAbd Allāh ibn al-Mubārak','died 181 AH'],['salaf-razis','Abū Zurʿah and Abū Ḥātim al-Rāzī','died 264 and 277 AH']];
const phrases=[['سُبْحَانَ اللَّهِ','Glory be to Allah'],['الْحَمْدُ لِلَّهِ','All praise is for Allah'],['لَا إِلَهَ إِلَّا اللَّهُ','None has the right to be worshipped but Allah'],['اللَّهُ أَكْبَرُ','Allah is the greatest']];
const names=[['one','He says it seven times'],['two','The shepherd girl'],['three','Good words go up'],['four','The angels ascend'],['five','The Prophet’s ascent'],['six','He pointed up'],['seven','Pharaoh’s tower'],['eight','Nothing above Him']];

const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#1c5a9f"><meta name="robots" content="noindex,nofollow"><title>Where is Allah? | Wycombe Dawah</title><meta name="description" content="Allah is above the heavens, above His Throne. Eight pieces of evidence from the Qur’an and the authentic Sunnah, told simply."><meta property="og:title" content="Where is Allah?"><meta property="og:description" content="Eight pieces of evidence from the Qur’an and the authentic Sunnah, told simply."><meta property="og:type" content="website"><meta property="og:url" content="https://wycombedawah.com/ain-allah/"><meta property="og:image" content="https://wycombedawah.com/ain-allah/og.jpg"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/yasser/icon-192.png"><link rel="apple-touch-icon" href="/yasser/apple-touch-icon.png"><link rel="preload" href="fonts/amiri-arabic-700-normal.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="fonts.css?v=${V}"><link rel="stylesheet" href="story.css?v=${V}">
<script>document.documentElement.classList.add('js');if(/^#(q-|muslim-|bukhari-|salaf-|ijma|scholar|quran$|sunnah$|wording$|principles$|fawq|above-|four-|sitting|reading-guide)/.test(location.hash))location.replace('sources/'+location.hash)</script><script src="story.js?v=${V}" defer></script></head>
<body><a class="skip" href="#one">Skip to the evidence</a>
<canvas id="sky" aria-hidden="true"></canvas><canvas id="sparks" aria-hidden="true"></canvas>
<header class="top"><a class="brand" href="/"><img src="logo-small.webp" width="44" height="44" alt=""><span>Wycombe Dawah</span></a><a class="top-link" href="sources/">All sources</a></header>
<nav class="rail" aria-label="Evidence"><span class="rail-dot"></span>${names.map(([id,t])=>`<a href="#${id}"><span>${t}</span></a>`).join('')}</nav>
<main>
<section class="hero" id="top">
 <div class="hero-in"><p class="bismillah" lang="ar" dir="rtl">بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ</p>
 <p class="question-ar" lang="ar" dir="rtl">أَيْنَ اللَّهُ؟</p><p class="question">Where is Allah?</p>
 <h1>Allah is above the heavens, above His Throne.</h1>
 <p class="sub">The Qur’an says it. The Prophet&nbsp;${saw} taught it. The first Muslims believed it. Here is the evidence, one piece at a time.</p>
 <a class="btn" href="#one">See the evidence</a></div>${hills}</section>

<section class="ev" id="one" aria-labelledby="h-one"><div class="wrap">${head('one','He tells us Himself, seven times')}
 <p class="say">In seven places in the Qur’an, Allah says He rose over the Throne. Look at the words that light up: the same three, every time. Tap a line to read it and hear it.</p>
 <ol class="verses">${seven.map(row).join('')}</ol></div></section>

<section class="ev talk" id="two" aria-labelledby="h-two"><div class="wrap">${head('two','A shepherd girl was asked this exact question')}
 <p class="say">She was a slave who looked after a flock near Mount Uḥud. Her owner, Muʿāwiyah ibn al-Ḥakam, had struck her, and the Prophet&nbsp;${saw} took it very seriously. Muʿāwiyah offered to set her free. So the Prophet&nbsp;${saw} sent for her, and asked her two questions.</p></div>
 <div class="talk-track"><ol class="lines">
  <li class="him"><span>He asked</span><b lang="ar" dir="rtl">أَيْنَ اللَّهُ</b><p>“Where is Allah?”</p></li>
  <li class="her"><span>She said</span><b lang="ar" dir="rtl">فِي السَّمَاءِ</b><p>“In heaven.”</p></li>
  <li class="him"><span>He asked</span><b lang="ar" dir="rtl">مَنْ أَنَا</b><p>“Who am I?”</p></li>
  <li class="her"><span>She said</span><b lang="ar" dir="rtl">أَنْتَ رَسُولُ اللَّهِ</b><p>“You are Allah’s Messenger.”</p></li>
  <li class="him last"><span>He said</span><b lang="ar" dir="rtl">أَعْتِقْهَا فَإِنَّهَا مُؤْمِنَةٌ</b><p>“Set her free, for she is a believer.”</p></li></ol></div>
 <div class="wrap after"><p class="say big">He didn’t correct her. He called her a believer.</p><p class="note">“In heaven” means high above. It doesn’t mean the sky surrounds Him. ${src(get('muslim-537a'))}</p></div></section>

<section class="ev rise" id="three" aria-labelledby="h-three"><div class="wrap">${head('three','Your good words go up to Him')}
 ${ayah(get('q-35-10'),'centre')}
 <p class="say">Say one of these. Then tap it.</p>
 <div class="phrases">${phrases.map(([a,e])=>`<button type="button" class="phrase-btn"><b lang="ar" dir="rtl">${a}</b><span>${e}</span></button>`).join('')}</div>
 <p class="count" id="rise-status" role="status"></p><p class="note">The animation is only a picture of the meaning. How words rise is part of the unseen.</p></div></section>

<section class="ev shift" id="four" aria-labelledby="h-four"><div class="wrap">${head('four','The angels go up to Him')}
 <p class="say">Angels take turns with us, by night and by day. The two groups meet at ʿAṣr and at Fajr. Drag along to follow one night.</p>
 <div class="shift-box"><svg viewBox="0 0 1000 300" aria-hidden="true"><defs><linearGradient id="up" gradientUnits="userSpaceOnUse" x1="0" y1="180" x2="0" y2="0"><stop offset="0" stop-color="#ffe2ab"/><stop offset="1" stop-color="#ffe2ab" stop-opacity="0"/></linearGradient><clipPath id="reveal"><rect id="reveal-r" x="0" y="0" width="0" height="340"/></clipPath></defs>
  <g class="faint"><path d="M0 215H150"/><path d="M90 180H560C640 180 690 130 710 0"/><path d="M500 215H1000"/></g>
  <g clip-path="url(#reveal)"><path class="day" d="M0 215H150"/><path class="day" d="M500 215H1000"/><path class="night" d="M90 180H560"/></g><path class="night up" id="asc" pathLength="1" d="M560 180C640 180 690 130 710 0" stroke="url(#up)"/>
  <g class="ticks"><path d="M120 160V262M530 160V262"/><text x="120" y="292">ʿAṣr</text><text x="530" y="292">Fajr</text><text class="lab" x="325" y="160">The night group</text><text class="lab" x="790" y="250">The day group</text></g></svg>
  <input id="shift" type="range" min="0" max="100" value="4" aria-label="Move through the night" aria-describedby="shift-say"></div>
 <p class="say big" id="shift-say" aria-live="polite">ʿAṣr. Both groups are with you as you pray.</p>
 <p class="note">Allah already knows how we are. He asks them all the same. ${src(get('bukhari-555'))}</p>
 ${ayah(get('q-70-4'))}</div></section>

<section class="ev ascent" id="five" aria-labelledby="h-five"><div class="wrap two"><div>${head('five',`The Prophet&nbsp;${saw} was taken up`)}
 <p class="say">Jibrīl took him up through the seven heavens. There, Allah gave him fifty prayers a day.</p><p class="say">On the way down he met Mūsā, who told him: go back to your Lord and ask for fewer. Each time he went back, Allah took five away.</p>
 <p class="note">${src(get('muslim-162a'))}</p></div>
 <div class="fifty"><p class="num"><b id="left">50</b><span id="left-say">prayers every day and night</span></p><div class="dots" id="dots" aria-hidden="true">${'<i></i>'.repeat(50)}</div><div class="ask"><button class="btn" type="button" id="ask">He went back and asked</button><button class="quiet" type="button" id="ask-reset" hidden>Start again</button></div><p class="say big" id="five-say" role="status"></p></div></div></section>

<section class="ev crowd" id="six" aria-labelledby="h-six"><div class="wrap two"><div>${head('six','He pointed up, in front of everyone')}
 <p class="say">At ʿArafah, on his farewell Hajj, the people told the Prophet&nbsp;${saw} they would testify that he had delivered the message. He raised his finger towards the sky, then towards the people, and said three times:</p><p class="note">${src(get('muslim-1218a'))} <button class="quiet" type="button" id="again">Watch again</button></p></div>
 <p class="witness" aria-label="O Allah, bear witness, three times"><span>O Allah, bear witness.</span><span>O Allah, bear witness.</span><span>O Allah, bear witness.</span></p></div><canvas id="people" aria-hidden="true"></canvas></section>

<section class="ev tower" id="seven" aria-labelledby="h-seven"><div class="wrap two"><div>${head('seven','Even Pharaoh looked up')}
 <p class="say">Mūsā called Pharaoh to Allah. Pharaoh refused, and ordered a tower so he could climb up and look for Mūsā’s God.</p>
 <figure class="text small"><blockquote><p class="ar quran" lang="ar" dir="rtl">${esc(get('q-40-36').arabic)}</p><p class="en">${esc(get('q-40-36').translation)}</p></blockquote><figcaption>${listen('40:36')}${src(get('q-40-36'))}</figcaption></figure>
 <p class="note">These are Pharaoh’s words, and the Qur’an condemns him for them. Scholars point to them because they show where Mūsā had told him his Lord is.</p></div>
 <div class="tower-view"><svg id="tower" viewBox="0 0 400 560" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><g id="tower-g"></g><defs><radialGradient id="gr"><stop offset="0" stop-color="#7a553a"/><stop offset="1" stop-color="#7a553a" stop-opacity="0"/></radialGradient><clipPath id="below"><path d="M0 556H400V640H0Z"/></clipPath></defs><ellipse cx="200" cy="556" rx="200" ry="34" fill="url(#gr)" clip-path="url(#below)"/></svg><div class="ask"><button class="btn" type="button" id="build">Build it higher</button><button class="quiet" type="button" id="build-reset" hidden>Start again</button></div> <p class="say big" id="tower-say" role="status"></p></div></div></section>

<section class="ev summit" id="eight" aria-labelledby="h-eight"><div class="wrap">${head('eight','There is nothing above Him')}
 <p class="say">Before sleeping, the Prophet&nbsp;${saw} would call on Allah with these words:</p>
 <p class="huge" lang="ar" dir="rtl">${esc(get('muslim-2713a').arabic)}</p><p class="en huge-en">${esc(get('muslim-2713a').translation)}</p><p class="row">${src(get('muslim-2713a'))}</p></div></section>

<section class="stop"><div class="wrap"><h2>The picture stops here</h2>
 <p class="say">Everything you just rose through, the hills, the clouds and the stars, is creation. We don’t draw what is beyond it, and we don’t try to imagine it.</p>${ayah(get('q-42-11'),'centre')}</div></section>

<section class="plain" id="questions"><div class="wrap"><h2>Questions people ask</h2><div class="faq">${faq.map(([q,a])=>`<details><summary>${q}</summary><div>${a}</div></details>`).join('')}</div></div></section>

<section class="plain" id="early"><div class="wrap"><h2>What the first Muslims said</h2><div class="early">${early.map(([id,n,d])=>{const r=get(id);return `<figure><figcaption><b>${n}</b><span>${d}</span></figcaption><blockquote><p class="en">“${esc(r.translation.replace(' [its how]',''))}”</p><p><a class="src" href="sources/#${id}">Arabic and source</a></p></blockquote></figure>`}).join('')}</div></div></section>

<section class="end"><div class="wrap"><h2>He is above you, and He is listening</h2><p class="say">The Prophet&nbsp;${saw} told us that in the last third of every night, our Lord descends to the lowest heaven, in a way that befits Him, and says:</p>
 <p class="call">“Who calls upon Me, so that I may answer him? Who asks of Me, so that I may give to him? Who seeks My forgiveness, so that I may forgive him?”</p><p class="row">${src(get('bukhari-1145'))}</p>
 <div class="ask"><button class="btn" type="button" id="share">Share this page</button><a class="quiet" href="sources/">Read every source</a></div><p id="share-say" class="note" role="status"></p></div></section>
</main>
<footer><p>Wycombe Dawah. English passages are translations of the meaning. Recitation by Yasser al-Dosari, from EveryAyah. <a class="src" href="sources/">Full Arabic texts, context and references</a></p></footer>
<noscript><style>.verse-open{grid-template-rows:1fr!important}</style></noscript></body></html>`;
fs.writeFileSync(path.join(root,'index.html'),html);
console.log('Rendered the story page.');
