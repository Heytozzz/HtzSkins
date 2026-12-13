const $=id=>document.getElementById(id);
const $$=s=>document.querySelectorAll(s);
// Zonas de la textura 64x64: b = capa base, o = capa exterior. [x,y,ancho,alto]
const R={
 head:{b:[[0,0,32,16]],o:[[32,0,32,16]]},
 torso:{b:[[16,16,24,16]],o:[[16,32,24,16]]},
 arms:{b:[[40,16,16,16],[32,48,16,16]],o:[[40,32,16,16],[48,48,16,16]]},
 legs:{b:[[0,16,16,16],[16,48,16,16]],o:[[0,32,16,16],[0,48,16,16]]}
};
const HAIR_ZONES=[[8,0,8,8],[24,8,8,8],[40,0,8,8],[56,8,8,8]]; // arriba y atrás de la cabeza
// Donde puede haber cabello: cabeza, torso y brazos (cabello largo que cuelga)
const HAIR_B=[[0,0,32,16],[16,16,24,16],[40,16,16,16],[32,48,16,16]];
const HAIR_O=[[32,0,32,16],[16,32,24,16],[40,32,16,16],[48,48,16,16]];
const S={base:null,cloth:null},P={base:{skin:[],hair:[]},cloth:{skin:[],hair:[]}};
const NAMES={head:'Cabeza',torso:'Torso',arms:'Brazo',legs:'Pierna'};
const PARTS=['head','body','rightArm','leftArm','rightLeg','leftLeg'];
// Ángulos (giro de la cámara alrededor del cuerpo; "der." e "izq." son los del propio personaje) y alturas (inclinación)
const ANG={auto:['Auto',null],front:['Frente',0],back:['Atrás',Math.PI],r3:['3/4 der.',-.65],l3:['3/4 izq.',.65],right:['Lado der.',-1.4],left:['Lado izq.',1.4],br3:['Atrás der.',Math.PI+.65],bl3:['Atrás izq.',Math.PI-.65]};
const ALT={auto:['Auto',null],top:['Cenital',1.2],high:['Alta',.65],mid:['Media',.25],low:['Baja',-.3],bot:['Inferior',-.8]};

let viewer=null,SEC='fusionador';

function toImageData(img){
 if(img.width!==64||(img.height!==64&&img.height!==32)){msg('Ese archivo no es una skin: debe medir 64×64 o 64×32 píxeles.');return null;}
 const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
 x.drawImage(img,0,0);
 if(img.height===32){x.drawImage(c,0,16,16,16,16,48,16,16);x.drawImage(c,40,16,16,16,32,48,16,16);}
 return x.getImageData(0,0,64,64);
}
function loadSrc(src,cb){const i=new Image();i.onload=()=>{const d=toImageData(i);if(d)cb(d);};i.src=src;}
function draw(id,d){$(id).getContext('2d').putImageData(d,0,0);}
function msg(t){$('msg').textContent=t;}
function each(rects,fn){for(const[x0,y0,w,h]of rects)for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)fn((y*64+x)*4);}
const dist=(D,i,c)=>Math.hypot(D[i]-c[0],D[i+1]-c[1],D[i+2]-c[2]);
const near=(D,i,list,th)=>D[i+3]>0&&list.some(c=>dist(D,i,c)<=th);
const cp=(D,Sr,i)=>{for(let k=0;k<4;k++)D[i+k]=Sr[i+k];};
const tol=()=>+$('tol').value;
const hex=c=>'#'+c.slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join('');
const unhex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const isSlim=d=>d.data[(20*64+54)*4+3]===0;
const models=new WeakMap();
const mdlOf=d=>models.get(d)??detect(d);
const detect=d=>d&&isSlim(d)?'slim':'default';
function canvasOf(d){const c=document.createElement('canvas');c.width=c.height=64;c.getContext('2d').putImageData(d,0,0);return c;}
function pickFile(cb){const inp=document.createElement('input');inp.type='file';inp.accept='image/png';inp.onchange=()=>inp.files[0]&&loadSrc(URL.createObjectURL(inp.files[0]),cb);inp.click();}
function part(X,Y){
 for(const p in R)for(const L of['b','o'])for(const[x,y,w,h]of R[p][L])
  if(X>=x&&X<x+w&&Y>=y&&Y<y+h)return NAMES[p]+(L==='b'?', capa base':', segunda capa');
 return 'Zona sin uso';
}

// Cada parte del cuerpo es una caja: [x0,y0,ancho,alto,fondo]. Capa base y segunda capa por separado.
const BOX=[[0,0,8,8,8],[32,0,8,8,8],[16,16,8,12,4],[16,32,8,12,4],[40,16,4,12,4],[40,32,4,12,4],
 [32,48,4,12,4],[48,48,4,12,4],[0,16,4,12,4],[0,32,4,12,4],[16,48,4,12,4],[0,48,4,12,4]];
// u recorre el anillo de caras laterales (derecha, frente, izquierda, espalda) y da la vuelta;
// v es la altura: por encima pasa a la cara superior y por debajo a la inferior.
function fwd(b,u,v){
 const[x0,y0,W,H,D]=BOX[b],L=2*D+2*W;u=((u%L)+L)%L;
 if(v>=0&&v<H)return[x0+u,y0+D+v];
 const top=v<0,dep=top?-1-v:v-H;let f,lx,tx,ty;
 if(u<D){f='r';lx=u;}else if(u<D+W){f='f';lx=u-D;}else if(u<2*D+W){f='l';lx=u-D-W;}else{f='b';lx=u-2*D-W;}
 if(dep>=((f==='f'||f==='b')?D:W))return null;
 if(top){
  if(f==='f'){tx=lx;ty=D-1-dep;}else if(f==='b'){tx=W-1-lx;ty=dep;}else if(f==='r'){tx=dep;ty=lx;}else{tx=W-1-dep;ty=D-1-lx;}
  return[x0+D+tx,y0+ty];
 }
 if(f==='f'){tx=lx;ty=dep;}else if(f==='b'){tx=W-1-lx;ty=D-1-dep;}else if(f==='r'){tx=dep;ty=D-1-lx;}else{tx=W-1-dep;ty=lx;}
 return[x0+D+W+tx,y0+ty];
}
const INV=new Array(4096).fill(null); // píxel de la textura -> {caja,u,v}
BOX.forEach(([x0,y0,W,H,D],b)=>{
 const vs=[];for(let v=0;v<H;v++)vs.push(v);for(let d=0;d<Math.max(W,D);d++)vs.push(-1-d,H+d);
 for(const v of vs)for(let u=0;u<2*D+2*W;u++){const p=fwd(b,u,v);if(p){const n=p[1]*64+p[0];if(!INV[n])INV[n]={b,u,v};}}
});
// Píxeles que cubre el pincel: se reparte sobre la superficie de la caja, así rodea las esquinas
function brushCells(n,size){
 if(size<2)return[n];
 const off=size===2?[0,1]:[-1,0,1],out=new Set(),I=INV[n],x=n%64,y=n>>6;
 for(const dv of off)for(const du of off){
  if(I){const p=fwd(I.b,I.u+du,I.v+dv);if(p)out.add(p[1]*64+p[0]);}
  else{const X=x+du,Y=y+dv;if(X>=0&&X<64&&Y>=0&&Y<64&&!INV[Y*64+X])out.add(Y*64+X);}
 }
 return[...out];
}
// Relleno: píxeles conectados del mismo color dentro de la misma parte del cuerpo
// Mezcla normal (source-over) de un color con opacidad a (0..1) sobre el píxel i
function blendPx(D,i,col,a){
 if(a>=1){D[i]=col[0];D[i+1]=col[1];D[i+2]=col[2];D[i+3]=255;return;}
 const da=D[i+3]/255,oa=a+da*(1-a);if(oa<=0)return;
 for(let k=0;k<3;k++)D[i+k]=Math.round((col[k]*a+D[i+k]*da*(1-a))/oa);
 D[i+3]=Math.round(oa*255);
}
// Relleno: píxeles conectados del mismo color dentro de la misma parte del cuerpo
function flood(D,n,col,a=1){
 const t=D.slice(n*4,n*4+4),b=INV[n]?INV[n].b:-1,seen=new Uint8Array(4096),stk=[n],reg=[];
 if(a>=1&&t[0]===col[0]&&t[1]===col[1]&&t[2]===col[2]&&t[3]===255)return;
 const same=m=>{const i=m*4;return D[i]===t[0]&&D[i+1]===t[1]&&D[i+2]===t[2]&&D[i+3]===t[3]&&(INV[m]?INV[m].b:-1)===b;};
 while(stk.length){const m=stk.pop();if(seen[m]||!same(m))continue;seen[m]=1;reg.push(m);
  const x=m%64;if(x>0)stk.push(m-1);if(x<63)stk.push(m+1);if(m>=64)stk.push(m-64);if(m<4032)stk.push(m+64);}
 for(const m of reg)blendPx(D,m*4,col,a);
}
// Historial para Ctrl+Z / Ctrl+Y
const Hist=()=>({u:[],r:[]});
function historyFrame(a){
 const frame=a.slice();
 for(const d of [S.base,S.cloth])if(d?.data===a)frame.model=mdlOf(d);
 return frame;
}
function hSnap(h,a){h.u.push(historyFrame(a));if(h.u.length>100)h.u.shift();h.r.length=0;}
function hStep(h,a,back){const f=back?h.u:h.r,t=back?h.r:h.u;if(!f.length)return false;t.push(historyFrame(a));
 const frame=f.pop();a.set(frame);
 if(frame.model)for(const d of [S.base,S.cloth])if(d?.data===a)models.set(d,frame.model);
 return true;}
// Maniquí gris para crear accesorios sin skin
const mkDummy=(t,s,f,k)=>{const d=new ImageData(64,64),A=d.data; // tonos: arriba, abajo, lados, frente, espalda
 const fill=(x0,y0,w,h,v)=>{for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++){const i=(y*64+x)*4;A[i]=v;A[i+1]=v;A[i+2]=v+8;A[i+3]=255;}};
 BOX.forEach(([x0,y0,W,H,D],b)=>{if(b%2)return;
  fill(x0+D,y0,W,D,t[0]);fill(x0+D+W,y0,W,D,t[1]);fill(x0,y0+D,D,H,t[2]);fill(x0+D,y0+D,W,H,t[3]);fill(x0+D+W,y0+D,D,H,t[2]);fill(x0+2*D+W,y0+D,W,H,t[4]);});
 return d;};
const DUMMY=mkDummy([178,118,142,160,128]);
const MODEL=mkDummy([176,96,128,150,112]); // maniquí gris medio de las vistas previas

// ---------- Giro automático: se pausa al mover la skin a mano y se reanuda con el botón ----------
function spin(v,btn){
 if(v.controls)v.controls.enablePan=true;
 const set=on=>{v.autoRotate=on;btn.textContent=on?'⏸ Pausar giro':'▶ Reanudar giro';btn.setAttribute('aria-pressed',String(!on));};
 btn.onclick=()=>set(!v.autoRotate);
 if(v.controls)v.controls.addEventListener('start',()=>set(false));
 set(true);return set;
}
let setSpinMain=null,LASTOUT=null;
try{viewer=new skinview3d.SkinViewer({canvas:$('view'),width:300,height:400});setSpinMain=spin(viewer,$('spinMain'));}
catch(e){viewer=null;$('view').hidden=true;['spinMain','vFront','vBack'].forEach(i=>$(i).hidden=true);}
// El lienzo ocupa todo el panel: el modelo solo se recorta en el borde real del panel, no en una caja interior.
if(viewer&&window.ResizeObserver){
 const w=$('viewWrap');let lw=0,lh=0;
 new ResizeObserver(()=>{const W=Math.round(w.clientWidth),H=Math.round(w.clientHeight);if(W<2||H<2||(W===lw&&H===lh))return;lw=W;lh=H;viewer.setSize(W,H);}).observe(w);
}
// Frente / Espalda: gira la cámara alrededor del modelo conservando la altura y el zoom actuales
function faceView(yaw){
 if(!viewer)return;if(setSpinMain)setSpinMain(false);
 viewer.playerWrapper.rotation.y=0;
 const c=viewer.camera,t=viewer.controls.target,x=c.position.x-t.x,y=c.position.y-t.y,z=c.position.z-t.z,h=Math.hypot(x,z)||1e-3;
 c.position.set(t.x+Math.sin(yaw)*h,t.y+y,t.z+Math.cos(yaw)*h);viewer.controls.update();
}
$('vFront').onclick=()=>faceView(0);$('vBack').onclick=()=>faceView(Math.PI);

// ---------- Qué píxel de la skin está bajo el puntero en 3D ----------
// Lanza un rayo desde la cámara contra las cajas del modelo y lee la UV del triángulo tocado.
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function pick3(v,cv,cx,cy,lyr,tex){
 const r=cv.getBoundingClientRect(),nx=(cx-r.left)/r.width*2-1,ny=1-(cy-r.top)/r.height*2;
 if(nx<-1||nx>1||ny<-1||ny>1)return null;
 const cam=v.camera,V=cam.position.constructor,Mx=cam.matrixWorld.constructor;
 v.scene.updateMatrixWorld(true);cam.updateMatrixWorld();
 const o=new V(nx,ny,-1).unproject(cam),f=new V(nx,ny,1).unproject(cam),sk=v.playerObject.skin;
 const hits=[],inv=new Mx(),lo=new V(),lf=new V(),wp=new V();
 if(!sk.visible)return null;
 for(const p of PARTS){const bp=sk[p];if(!bp||!bp.visible)continue;
  for(const outer of[false,true]){const m=outer?bp.outerLayer:bp.innerLayer;
   if(!m||!m.visible||(lyr==='base'&&outer)||(lyr==='outer'&&!outer))continue;
   inv.copy(m.matrixWorld).invert();lo.copy(o).applyMatrix4(inv);lf.copy(f).applyMatrix4(inv);
   const O=[lo.x,lo.y,lo.z],Dd=[lf.x-lo.x,lf.y-lo.y,lf.z-lo.z],g=m.geometry,Pp=g.attributes.position,U=g.attributes.uv,I=g.index,cnt=I?I.count:Pp.count;
   for(let t=0;t<cnt;t+=3){
    const ids=I?[I.getX(t),I.getX(t+1),I.getX(t+2)]:[t,t+1,t+2];
    const [A,Bv,Cv]=ids.map(k=>[Pp.getX(k),Pp.getY(k),Pp.getZ(k)]);
    const e1=sub(Bv,A),e2=sub(Cv,A),pv=cross(Dd,e2),det=dot(e1,pv);if(Math.abs(det)<1e-12)continue;
    const id=1/det,tv=sub(O,A),a=dot(tv,pv)*id;if(a<0||a>1)continue;
    const qv=cross(tv,e1),b=dot(Dd,qv)*id;if(b<0||a+b>1)continue;
    const s=dot(e2,qv)*id;if(s<=0)continue;
    const us=ids.map(k=>U.getX(k)*64),vs=ids.map(k=>(1-U.getY(k))*64),w0=1-a-b;
    const cl=(val,arr)=>Math.min(Math.max(val,Math.min(...arr)+1e-3),Math.max(...arr)-1e-3);
    const x=Math.floor(cl(us[0]*w0+us[1]*a+us[2]*b,us)),y=Math.floor(cl(vs[0]*w0+vs[1]*a+vs[2]*b,vs));
    if(x<0||y<0||x>63||y>63)continue;
    wp.set(O[0]+Dd[0]*s,O[1]+Dd[1]*s,O[2]+Dd[2]*s).applyMatrix4(m.matrixWorld);
    hits.push({d:wp.distanceTo(o),x,y,n:y*64+x,outer});
   }
  }
 }
 hits.sort((a,b)=>a.d-b.d);
 // En "lo que se ve", un píxel transparente de la segunda capa deja pasar el rayo a la capa base
 for(const h of hits){if(lyr==='auto'&&h.outer&&!tex.data[h.n*4+3])continue;return h;}
 return null;
}

// ---------- Lienzo de skin reutilizable (vista plana y 3D) ----------
// o: {id, def, layers, tex(is3)->ImageData, skin()->ImageData, model(), overlay(ctx,Z), cells(hit), down(hit,e)->bool, move(hit), up(), idle(is3)}
const Z=10;
function applyPose(v,name){
 if(!v)return;
 const p=v.playerObject,s=p.skin;
 if(!v.homePose)v.homePose={position:p.position.clone(),parts:PARTS.map(k=>s[k].position.clone())};
 p.rotation.set(0,0,0);p.position.copy(v.homePose.position);p.resetJoints();
 PARTS.forEach((k,i)=>{s[k].rotation.set(0,0,0);s[k].position.copy(v.homePose.parts[i]);});
 p.backEquipment=null;
 const animations={walk:'WalkingAnimation',run:'RunningAnimation',fly:'FlyingAnimation'};
 if(animations[name]){
  const anim=new skinview3d[animations[name]]();
  anim.progress=name==='walk'?.19:name==='run'?.09:.8;
  anim.animate(p);
  if(name==='fly'){
   p.backEquipment='elytra';p.elytra.material.color.set(0x78829b);p.rotation.x=1.1;
  }
 }else if(name==='seat'){
  for(const sign of [-1,1]){
   const leg=sign===1?s.leftLeg:s.rightLeg;
   leg.rotation.x=-Math.PI/2;leg.rotation.y=.18*sign;
  }
  s.leftArm.rotation.x=s.rightArm.rotation.x=-.45;p.position.y-=4;
 }else if(name==='crouch'){
  s.body.rotation.x=.53;
  for(const part of [s.head,s.leftArm,s.rightArm]){part.position.z+=5;part.position.y-=2;}
  s.body.position.z+=2.5;s.body.position.y-=1;
  s.leftLeg.rotation.x=s.rightLeg.rotation.x=-.22;
  s.leftArm.rotation.x=s.rightArm.rotation.x=.35;
 }else if(name==='wave'){s.rightArm.rotation.z=-2.65;s.rightArm.rotation.x=-.3;s.head.rotation.z=.12;}
 v.scene.updateMatrixWorld(true);
}
function poseSelector(parent,getViewer,changed){
 const label=document.createElement('label'),sel=document.createElement('select');
 label.className='pose';label.append('Pose ',sel);parent.append(label);
 for(const [key,text] of Object.entries({idle:'De pie',seat:'Sentado',crouch:'Agachado',fly:'Élitros',walk:'Caminando',run:'Corriendo',wave:'Saludando'}))sel.add(new Option(text,key));
 sel.onchange=()=>{applyPose(getViewer(),sel.value);changed?.();};
 return sel;
}

function makeBench(root,o){
 root.classList.add('bench');
 root.innerHTML=`<div class="seg vw"><label><input type="radio" name="vw_${o.id}" value="2d"><span>Plano</span></label><label><input type="radio" name="vw_${o.id}" value="3d"><span>3D</span></label></div>
<div class="flat"><canvas class="b2d" width="640" height="640" aria-label="Textura de la skin"></canvas></div>
<div class="b3w" hidden><canvas class="b3d" aria-label="Modelo 3D de la skin"></canvas></div>
<div class="bopt" hidden>${o.layers?`<label>Pintar en <select class="lyr"><option value="auto">Lo que se ve</option><option value="base">Capa base</option><option value="outer">Segunda capa</option></select></label>`:''}
<label><input type="checkbox" class="ol" checked> Segunda capa</label><button type="button" class="spin"></button></div>
<p class="hover"></p>`;
 const q=s=>root.querySelector(s),c2=q('.b2d'),w3=q('.b3w'),c3=q('.b3d'),opt=q('.bopt'),hv=q('.hover');
 const B={is3:false,v:null,tex:null,hov:null,cells:null,paint:false,last:null,lastN:-1,raf:0,vis:false,first:true,setSpin:null};
 const tc=document.createElement('canvas');tc.width=tc.height=64;const tx=tc.getContext('2d');
 function init3(){
  if(B.v)return true;
  try{B.v=new skinview3d.SkinViewer({canvas:c3,width:560,height:560});
   if(B.v.globalLight)B.v.globalLight.intensity=1; // luz plana: colores exactos
   if(B.v.cameraLight)B.v.cameraLight.intensity=0;
  }catch(e){B.v=null;return false;}
  B.setSpin=spin(B.v,q('.spin'));if(o.id==='e')B.setSpin(false);return true;
 }
 function pauseR(){if(!B.v)return;const run=B.vis&&B.is3;if(run&&B.v.renderPaused&&B.v.clock)B.v.clock.getDelta();B.v.renderPaused=!run;}
 function setOl(){if(!B.v)return;const on=q('.ol').checked,sk=B.v.playerObject.skin;for(const p of PARTS)if(sk[p]&&sk[p].outerLayer){sk[p].visible=states[p]!==2;sk[p].outerLayer.visible=on&&!states[p];}}
 function setView(v){
  if(v==='3d'&&!init3()){v='2d';hv.textContent='La vista 3D no pudo cargarse en este navegador.';}
  B.is3=v==='3d';q(`input[value="${v}"]`).checked=true;
  zoomBar.hidden=B.is3;q('.flat').hidden=B.is3;mini.hidden=!B.is3;w3.hidden=!B.is3;opt.hidden=!B.is3;hover(null);pauseR();refresh();
 }
 function refresh(){if(!B.raf)B.raf=requestAnimationFrame(render);}
 function render(){
  B.raf=0;if(!B.vis)return;B.tex=o.tex(B.is3);
  if(B.is3){
   if(!B.v)return;
   if(!B.tex){B.v.resetSkin();return;}
   let t=B.tex;
   if(B.cells&&!B.paint){t=new ImageData(new Uint8ClampedArray(t.data),64,64);for(const n of B.cells){const i=n*4;for(let k=0;k<3;k++)t.data[i+k]=(t.data[i+k]+255)/2;}}
   tx.putImageData(t,0,0);B.v.loadSkin(tc,{model:o.model()});setOl();return;
  }
  const x=c2.getContext('2d');x.clearRect(0,0,640,640);if(!B.tex)return;
  tx.putImageData(B.tex,0,0);x.imageSmoothingEnabled=false;x.drawImage(tc,0,0,640,640);
  x.fillStyle='rgba(128,128,128,.3)';
  for(let k=0;k<=64;k++){const w=k%8?1:2;x.fillRect(k*Z,0,w,640);x.fillRect(0,k*Z,640,w);}
  if(o.overlay)o.overlay(x);
  if(B.cells){x.lineWidth=2;x.strokeStyle='#fff';for(const n of B.cells)x.strokeRect((n%64)*Z+1,(n>>6)*Z+1,Z-2,Z-2);}
 }
 function hitAt(cx,cy){
  if(B.is3){if(!B.v||!B.tex)return null;const l=q('.lyr');const layer=l?l.value:'auto';
   const hit=pick3(B.v,c3,cx,cy,layer,B.tex);
   if(hit){
    hit.layer=layer;
    const box=INV[hit.n]?.b;
    hit.outerVisible=box!=null&&B.v.playerObject.skin[PARTS[box>>1]].outerLayer.visible;
   }
   return hit;}
  const r=c2.getBoundingClientRect(),X=Math.floor((cx-r.left)/r.width*64),Y=Math.floor((cy-r.top)/r.height*64);
  return X<0||Y<0||X>63||Y>63?null:{x:X,y:Y,n:Y*64+X};
 }
 function hover(h){
  B.hov=h;B.cells=h?(o.cells?o.cells(h):[h.n]):null;w3.classList.toggle('on',!!h);
  if(!h)hv.textContent=o.idle?o.idle(B.is3):'';
  else{const d=(o.skin&&o.skin())||B.tex,i=h.n*4,D=d?d.data:null;
   hv.textContent=part(h.x,h.y)+' · '+(D&&D[i+3]?hex([D[i],D[i+1],D[i+2]]):'transparente');}
  refresh();
 }
 function start(h,e,el){
  B.last=[e.clientX,e.clientY];B.lastN=h.n;
  if(o.down(h,e)){B.paint=true;try{el.setPointerCapture(e.pointerId);}catch(_){}}
  hover(h);
 }
 function moveEv(e){
  if(!e.isPrimary)return;
  if(B.paint){ // puntos intermedios para que un trazo rápido no deje huecos
   const l=B.last,r=(B.is3?c3:c2).getBoundingClientRect(),step=B.is3?3:Math.max(1,r.width/160);
   const k=Math.max(1,Math.ceil(Math.hypot(e.clientX-l[0],e.clientY-l[1])/step));
   for(let i=1;i<=k;i++){const h=hitAt(l[0]+(e.clientX-l[0])*i/k,l[1]+(e.clientY-l[1])*i/k);if(h&&h.n!==B.lastN){B.lastN=h.n;o.move(h);}}
   B.last=[e.clientX,e.clientY];refresh();return;
  }
  if(e.buttons)return; // está girando el modelo
  hover(hitAt(e.clientX,e.clientY));
 }
 function end(e){if(!e.isPrimary)return;if(B.paint){B.paint=false;B.last=null;o.up();refresh();}}
 c2.addEventListener('pointerdown',e=>{if(e.button>0||!e.isPrimary)return;const h=hitAt(e.clientX,e.clientY);if(!h)return;e.preventDefault();start(h,e,c2);});
 // Fase de captura en el contenedor: si se toca la skin, el evento no llega a los controles de giro
 w3.addEventListener('pointerdown',e=>{
  if(e.button>0||!e.isPrimary)return;const h=hitAt(e.clientX,e.clientY);if(!h)return; // fuera de la skin: gira
  e.stopPropagation();e.preventDefault();if(B.setSpin)B.setSpin(false);start(h,e,w3);
 },true);
 for(const el of[c2,w3]){
  el.addEventListener('pointermove',moveEv);el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  el.addEventListener('pointerleave',()=>{if(!B.paint)hover(null);});
 }
 const states={},mini=document.createElement('div');
 mini.className='parts';mini.hidden=true;w3.after(mini);
 const labels=['Cabeza','Torso','Brazo derecho','Brazo izquierdo','Pierna derecha','Pierna izquierda'];
 const figure=document.createElement('div');mini.append(figure);
 PARTS.forEach((p,i)=>{
  const b=document.createElement('button');figure.append(b);
  const show=n=>{
   states[p]=n;b.dataset.state=n;
   b.title=labels[i]+' · '+['Completa','Solo base','Oculta'][n];
   b.setAttribute('aria-label',b.title);
  };
  show(0);b.onclick=()=>{show((states[p]+1)%3);setOl();hover(null);};
 });
 mini.append('Toca cada pieza para alternar entre completa, solo base y oculta.');
 const nav=document.createElement('div');nav.className='btns navtools';
 nav.innerHTML='<button aria-pressed="false">Mover</button><button>Centrar</button><small>Arrastra con el botón derecho para desplazar.</small>';
 root.prepend(nav);
 if(o.layers){
  nav.querySelector('small').remove();
  nav.append($(o.id+'Undo'),$(o.id+'Redo'));
 }
 const [hand,reset]=nav.querySelectorAll('button');
 let moving=false,pan=null,x=0,y=0;
 hand.onclick=()=>{moving=!moving;hand.setAttribute('aria-pressed',moving);};
 let zoom=1;
 const shift=()=>{c2.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')';level.textContent=Math.round(zoom*100)+'%';};
 const zoomBar=document.createElement('div');zoomBar.className='zoomBar';
 zoomBar.innerHTML='<button aria-label="Alejar">−</button><output>100%</output><button aria-label="Acercar">+</button>';
 const level=zoomBar.querySelector('output');
 q('.flat').before(zoomBar);
 function magnify(f,cx,cy){
  const r=q('.flat').getBoundingClientRect(),next=Math.max(1,Math.min(20,zoom*f));
  const dx=cx==null?0:cx-r.left-r.width/2,dy=cy==null?0:cy-r.top-r.height/2;
  x=dx+(x-dx)*next/zoom;y=dy+(y-dy)*next/zoom;zoom=next;shift();
 }
 zoomBar.firstChild.onclick=()=>magnify(.8);zoomBar.lastChild.onclick=()=>magnify(1.25);
 q('.flat').addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.002),e.clientX,e.clientY);},{passive:false});
 poseSelector(opt,()=>B.v);
 
 reset.onclick=()=>{x=y=0;zoom=1;shift();B.v?.controls.reset();};
 for(const el of [q('.flat'),w3]){
  el.oncontextmenu=e=>e.preventDefault();
  el.parentNode.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||!el.contains(e.target)||(!moving&&e.button!==2))return;
   e.stopPropagation();e.preventDefault();el.setPointerCapture(e.pointerId);
   B.setSpin?.(false);pan={id:e.pointerId,x:e.clientX,y:e.clientY};hover(null);
  },true);
  el.addEventListener('pointermove',e=>{
   if(pan?.id!==e.pointerId)return;
   e.stopImmediatePropagation();
   const dx=e.clientX-pan.x,dy=e.clientY-pan.y;
   pan.x=e.clientX;pan.y=e.clientY;
   if(el===w3){
    const {camera,controls}=B.v;
    const scale=2*camera.position.distanceTo(controls.target)*Math.tan(camera.fov*Math.PI/360)/c3.clientHeight;
    const delta=camera.position.clone().set(-dx*scale,dy*scale,0).applyQuaternion(camera.quaternion);
    camera.position.add(delta);controls.target.add(delta);controls.update();
   }else{x+=dx;y+=dy;shift();}
  },true);
  el.addEventListener('lostpointercapture',e=>{if(pan?.id===e.pointerId)pan=null;});
 }
 q('.ol').onchange=()=>{setOl();refresh();};
 if(q('.lyr'))q('.lyr').onchange=()=>hover(null);
 $$(`input[name=vw_${o.id}]`).forEach(r=>r.onchange=()=>setView(r.value));
 q(`input[value="${o.def||'2d'}"]`).checked=true;
 return{
  refresh,
  show(on){B.vis=on;if(on&&B.first){B.first=false;setView(o.def||'2d');}pauseR();if(on){hover(null);refresh();}},
  hint(){if(!B.hov&&!B.paint)hv.textContent=o.idle?o.idle(B.is3):'';},
  cam(fn){if(!B.is3)setView('3d');if(B.v){if(B.setSpin)B.setSpin(false);fn(B.v);}}
 };
}

// ---------- Fusionador: piel y cabello ----------
const W={base:null,get cloth(){return S.cloth;}};
let step=0;
const F={k:'base',mode:'skin'};
const F_HINT={skin:'Toca un píxel de la skin para añadir su color como piel. Toca un color de la lista para quitarlo.',
 hair:'Toca un píxel de la skin para añadir su color como cabello. Toca un color de la lista para quitarlo.'};
function markTex(d){ // la skin con piel y cabello teñidos
 const o=new ImageData(new Uint8ClampedArray(d.data),64,64),D=o.data,th=tol(),pl=P[F.k];
 for(let n=0;n<4096;n++){const i=n*4;if(!D[i+3])continue;
  const col=near(d.data,i,pl.hair,th)?[255,59,59]:near(d.data,i,pl.skin,th)?[255,216,74]:null;
  if(col)for(let k=0;k<3;k++)D[i+k]=(D[i+k]+col[k]*1.5)/2.5;}
 return o;
}
const bF=makeBench($('benchF'),{id:'f',def:'2d',
 tex:is3=>W[F.k]?(is3?markTex(W[F.k]):W[F.k]):null,
 skin:()=>W[F.k],model:()=>mdlOf(W[F.k]),
 overlay(x){const d=W[F.k],th=tol(),pl=P[F.k];if(!d)return;
  for(let n=0;n<4096;n++){const i=n*4,X=n%64,Y=n>>6,h=near(d.data,i,pl.hair,th),s=!h&&near(d.data,i,pl.skin,th);
   if(h||s){x.fillStyle='#000';x.fillRect(X*Z+2,Y*Z+2,6,6);x.fillStyle=h?'#ff3b3b':'#ffd84a';x.fillRect(X*Z+3,Y*Z+3,4,4);}}},
 down(h){const d=W[F.k];if(!d)return false;const i=h.n*4;if(!d.data[i+3])return false;
  const c=[d.data[i],d.data[i+1],d.data[i+2]],L=P[F.k][F.mode];if(!L.some(q=>q+''===c+''))L.push(c);
  fRefresh();update();return false;},
 idle:is3=>!W[F.k]?'Sube esta skin primero.':is3?'Toca la skin para elegir un color. Arrastra fuera de ella para girarla.':'Toca un píxel para elegir su color.'
});
function renderChips(){
 for(const m of['skin','hair'])$('ch_'+m).innerHTML=P[F.k][m].map((c,j)=>
  `<button class="chip" style="background:rgb(${c})" data-m="${m}" data-j="${j}" aria-label="Quitar color rgb(${c})"></button>`).join('')||'<small>Ninguno</small>';
}
function fRefresh(){renderChips();bF.refresh();}
$$('.chips').forEach(el=>el.onclick=e=>{const b=e.target.closest('.chip');if(!b)return;P[F.k][b.dataset.m].splice(+b.dataset.j,1);fRefresh();update();});
$('btnAuto').onclick=()=>{if(W[F.k]){autoPal(F.k);fRefresh();update();}};
$('tol').oninput=()=>{$('tolV').textContent=$('tol').value;bF.refresh();update();};

function freq(d,rects){
 const m={};each(rects,i=>{const D=d.data;if(D[i+3]===0)return;const k=D[i]+','+D[i+1]+','+D[i+2];m[k]=(m[k]||0)+1;});
 return Object.entries(m).sort((a,b)=>b[1]-a[1]).map(e=>e[0].split(',').map(Number));
}
// Sugerencia inicial: piel = color más repetido en la cara; cabello = más repetidos arriba/atrás
function autoPal(k){
 const d=W[k],skin=freq(d,[[8,8,8,8]]).slice(0,1);
 const hair=freq(d,HAIR_ZONES).filter(c=>!skin[0]||Math.hypot(c[0]-skin[0][0],c[1]-skin[0][1],c[2]-skin[0][2])>30).slice(0,4);
 P[k][F.mode]=F.mode==="skin"?skin:hair;
}

// ---------- Color, recientes, tamaño y herramienta (Editor y Crear) ----------
function wireTools(pfx,st,hints,hintEl,bench){
 for(const t of ['line','rect','circle'])hints[t]='Arrastra desde el inicio hasta el final del degradado. En 3D se respeta la capa elegida en cada píxel de la pieza.';
 const gradient=$(pfx+'Gradient'),startColor=$(pfx+'Start'),endColor=$(pfx+'End'),middle=$(pfx+'Stops');
 st.stops=[];
 st.gradientColors=()=>[st.col,...st.stops.map(unhex),unhex(endColor.value)];
 function preview(){gradient.querySelector('.ramp').style.background='linear-gradient(90deg,'+st.gradientColors().map(hex).join(',')+')';}
 startColor.oninput=()=>st.setCol(unhex(startColor.value));endColor.oninput=preview;
 st.drawStops=()=>{
  middle.replaceChildren();
  st.stops.forEach((color,i)=>{
   const wrap=document.createElement('span'),input=document.createElement('input'),remove=document.createElement('button');
   input.type='color';input.value=color;input.setAttribute('aria-label','Color intermedio '+(i+1));
   input.oninput=()=>{st.stops[i]=input.value;preview();};
   remove.textContent='×';remove.setAttribute('aria-label','Quitar color '+(i+1));
   remove.onclick=()=>{st.stops.splice(i,1);st.drawStops();};
   wrap.append(input,remove);middle.append(wrap);
  });preview();
 };
 $(pfx+'Add').onclick=()=>{
  const colors=st.gradientColors(),last=colors.at(-1);
  st.stops.push(hex(colors.at(-2).map((v,i)=>Math.round((v+last[i])/2))));st.drawStops();
 };
 st.setCol=c=>{st.col=c.slice(0,3);startColor.value=hex(st.col);preview();$(pfx+'Col').value=hex(st.col);$(pfx+'Hex').textContent=hex(st.col);};
 $(pfx+'Col').oninput=e=>st.setCol(unhex(e.target.value));
 st.rec=[];
 st.addRec=()=>{const h=hex(st.col);st.rec=[h,...st.rec.filter(x=>x!==h)].slice(0,14);
  $(pfx+'Rec').innerHTML=st.rec.map(h=>`<button class="chip" style="background:${h}" data-h="${h}" aria-label="Usar ${h}"></button>`).join('');};
 $(pfx+'Rec').onclick=e=>{const b=e.target.closest('[data-h]');if(b)st.setCol(unhex(b.dataset.h));};
 st.setSize=n=>{st.size=n;$$(`input[name=${pfx}sz]`).forEach(r=>r.checked=+r.value===n);};
 $$(`input[name=${pfx}sz]`).forEach(r=>r.onchange=()=>st.setSize(+r.value));
 st.setTool=t=>{st.tool=t;gradient.hidden=!["line","rect","circle"].includes(t);$$(`input[name=${pfx}tool]`).forEach(r=>r.checked=r.value===t);$(hintEl).textContent=hints[t];bench().refresh();};
 $$(`input[name=${pfx}tool]`).forEach(r=>r.onchange=()=>st.setTool(r.value));
 st.op=100;$(pfx+'Op').oninput=e=>{st.op=+e.target.value;$(pfx+'OpV').textContent=st.op+'%';};
 st.setCol(st.col);$(hintEl).textContent=hints[st.tool];
}

// ---------- Editor de skins ----------
const E={k:'base',tool:'pen',col:[214,58,58],size:1,hit:new Set(),H:{base:Hist(),cloth:Hist()}};
const E_HINT={pen:'Pinta con el color elegido; con menos opacidad se mezcla con lo que ya hay. Alt + clic toma el color sin cambiar de herramienta.',
 erase:'Borra los píxeles; con menos opacidad solo los atenúa. En la segunda capa deja ver la capa base.',
 pick:'Toca un píxel para copiar su color.',
 fill:'Rellena con el color los píxeles iguales y conectados de la misma parte del cuerpo.'};
function ePaint(h){
 const D=S[E.k].data,a=E.op/100;
 for(const n of brushCells(h.n,E.size)){if(E.hit.has(n))continue;E.hit.add(n);const i=n*4; // cada píxel se toca una vez por trazo
  if(E.tool==='erase'){D[i+3]=Math.round(D[i+3]*(1-a));if(!D[i+3])D[i]=D[i+1]=D[i+2]=0;}else blendPx(D,i,E.col,a);}
}
function eBtns(){
 $('editSource').hidden=!S.cloth;$('editSource').value=E.k;
 $('adjust').disabled=!S[E.k];$("eReplace").disabled=!S[E.k];syncModel();const h=E.H[E.k];$('eUndo').disabled=!S[E.k]||!h.u.length;$('eRedo').disabled=!S[E.k]||!h.r.length;$('eDl').disabled=!S[E.k];}
function eDone(){schedule();drawPalettes();BASEV++;thumbs();update();bE.refresh();bF.refresh();bC.refresh();eBtns();}
function eUndo(back){const d=S[E.k];if(d&&hStep(E.H[E.k],d.data,back))eDone();}
const bE=makeBench($('benchE'),{id:'e',def:'3d',layers:true,
 tex:()=>S[E.k]||null,skin:()=>S[E.k],model:()=>mdlOf(S[E.k]),
 cells:h=>E.tool==='pen'||E.tool==='erase'?brushCells(h.n,E.size):[h.n],
 down(h,e){const d=S[E.k];if(!d)return false;
  if(E.tool==='pick'||e.altKey){const i=h.n*4;if(d.data[i+3])pickColor(E,[d.data[i],d.data[i+1],d.data[i+2]]);else $('eHint').textContent='Ese píxel es transparente.';return false;}
  hSnap(E.H[E.k],d.data);if(beginGradient(E,d.data,h))return true;
  if(E.tool==='fill'){flood(d.data,h.n,E.col,E.op/100);E.addRec();eDone();return false;}
  E.hit=new Set();ePaint(h);bE.refresh();return true;},
 move:h=>E.gradient?E.gradient(h):ePaint(h),
 up(){E.gradient=null;if(E.tool==='pen')E.addRec();eDone();},
 idle:is3=>!S[E.k]?'Esta skin está vacía: toca «Abrir PNG» o elige «Editar» en Mis skins.':is3?'Toca la skin para pintar. Arrastra fuera de ella para girarla.':''
});
wireTools('e',E,E_HINT,'eHint',()=>bE);
$('eUndo').onclick=()=>eUndo(true);$('eRedo').onclick=()=>eUndo(false);
$('eOpen').onclick=()=>pickFile(d=>setSkin(E.k,d));
$('eDl').onclick=()=>{if(!S[E.k])return;const a=document.createElement('a');a.href=canvasOf(S[E.k]).toDataURL();a.download=E.k==='base'?'mi_skin_editada.png':'skin_nueva_editada.png';a.click();};
$('edClose').onclick=()=>{$('previewSource').value=E.k;BASEV++;openCreator(false);location.hash='accesorios';};

// ---------- Accesorios › Crear ----------
const C={k:'dummy',tool:'sel',col:[59,180,255],size:1,hit:new Set(),edit:null,L:new Uint8ClampedArray(16384),H:Hist(),open:false,view:{a:'auto',h:'auto'}};
const C_HINT={sel:'Toca o arrastra sobre la skin para copiar esos píxeles al accesorio.',
 paint:'Pinta el accesorio con el color elegido; con menos opacidad queda semitransparente.',
 erase:'Quita píxeles del accesorio (con menos opacidad solo los atenúa). La skin no cambia.',
 pick:'Toca un píxel para copiar su color.'};
const cSrc=()=>C.k!=='dummy'&&S[C.k]?S[C.k]:DUMMY;
function cTex(){
 const s=cSrc().data,o=new ImageData(64,64),D=o.data,L=C.L,dim=$('cDim').checked&&L.some((v,i)=>i%4===3&&v);
 for(let i=0;i<16384;i+=4){
  for(let k=0;k<3;k++)D[i+k]=dim&&!L[i+3]?s[i+k]*.35+60:s[i+k];D[i+3]=s[i+3];
  if(L[i+3]&&(! $('maskOuter').checked||!(INV[i/4]?.b%2)||s[i+3]))blendPx(D,i,[L[i],L[i+1],L[i+2]],L[i+3]/255);
 }
 return o;
}
function cApply(h){
 const s=cSrc().data,L=C.L,a=C.op/100;
 for(const n of brushCells(h.n,C.size)){if(C.hit.has(n))continue;C.hit.add(n);const i=n*4;
  if(C.tool==='sel'){if(s[i+3])for(let k=0;k<4;k++)L[i+k]=s[i+k];}
  else if(C.tool==='paint')blendPx(L,i,C.col,a);
  else{L[i+3]=Math.round(L[i+3]*(1-a));if(!L[i+3])L[i]=L[i+1]=L[i+2]=0;}}
}
function cBtns(){$('cUndo').disabled=!C.H.u.length;$('cRedo').disabled=!C.H.r.length;}
function cUndo(back){if(hStep(C.H,C.L,back)){bC.refresh();cBtns();}}
const bC=makeBench($('benchC'),{id:'c',def:'3d',layers:true,
 tex:()=>cTex(),model:()=>mdlOf(cSrc()),
 overlay(x){x.lineWidth=2;x.strokeStyle='#3bb4ff';for(let n=0;n<4096;n++)if(C.L[n*4+3])x.strokeRect((n%64)*Z+2,(n>>6)*Z+2,Z-4,Z-4);},
 cells:h=>C.tool==='pick'?[h.n]:brushCells(h.n,C.size),
 down(h,e){
  if(C.tool==='pick'||e.altKey){const t=cTex().data,i=h.n*4,src=C.L[i+3]?C.L:cSrc().data;
   if(t[i+3])pickColor(C,[src[i],src[i+1],src[i+2]]);return false;}
  hSnap(C.H,C.L);if(beginGradient(C,C.L,h))return true;C.hit=new Set();cApply(h);bC.refresh();return true;},
 move:h=>C.gradient?C.gradient(h):cApply(h),
 up(){C.gradient=null;if(C.tool==='paint')C.addRec();cBtns();},
 idle:is3=>is3?'Toca la skin para seleccionar o pintar. Arrastra fuera de ella para girarla.':''
});
wireTools('c',C,C_HINT,'cHint',()=>bC);
const lPx=()=>{const px=[];for(let n=0;n<4096;n++){const i=n*4;if(C.L[i+3]&&INV[n])px.push([INV[n].b,INV[n].u,INV[n].v]);}return px;};
function cView(){ // mueve la cámara del editor a la vista elegida
 const r=resolveView(lPx(),{du:0,dv:0},C.view);
 bC.cam(v=>frameView(v,r.parts,r.yaw,r.pitch));
}
function cViewUI(){
 for(const[id,name,key,T]of[['cvA','cva','a',ANG],['cvH','cvh','h',ALT]]){
  $(id).innerHTML=Object.entries(T).map(([k,[t]])=>`<label><input type="radio" name="${name}" value="${k}" ${C.view[key]===k?'checked':''}><span>${t}</span></label>`).join('');
  $$(`input[name=${name}]`).forEach(r=>r.onchange=()=>{C.view[key]=r.value;cView();});
 }
}
cViewUI();
function cSync(){
 $('previewSource').parentElement.hidden=!S.cloth;
 if(!S.cloth)$('previewSource').value='base';
 $$('input[name=ck]').forEach(r=>{r.disabled=r.value!=='dummy'&&!S[r.value];r.checked=r.value===C.k;});}
$$('input[name=ck]').forEach(r=>r.onchange=()=>{C.k=r.value;drawPalettes();bC.refresh();});
$('cDim').onchange=()=>bC.refresh();
$('cUndo').onclick=()=>cUndo(true);$('cRedo').onclick=()=>cUndo(false);
$('cClear').onclick=()=>{if(!C.L.some(v=>v))return;hSnap(C.H,C.L);C.L.fill(0);bC.refresh();cBtns();};
function openCreator(on){
 C.open=on;$('creator').hidden=!on;$('wr').hidden=on;
 if(on){if(C.k==='dummy'||!S[C.k])C.k=S.base?'base':S.cloth?'cloth':'dummy';cSync();drawPalettes();cBtns();$('libMsg').textContent='';}
 bC.show(on&&SEC==='accesorios');
}
$('btnSkinA').onclick=()=>pickFile(d=>setSkin('base',d)); // sube tu skin principal sin salir de Accesorios
$('btnCreate').onclick=()=>{ // un accesorio nuevo hereda la categoría que se está viendo
 if(!C.edit&&!C.L.some(v=>v)){C.k=$('previewSource').value;$('accCat').value=CATN[CAT]?CAT:'';}
 openCreator(true);
};
$('maskOuter').onchange=()=>bC.refresh();
function cReset(){$('maskOuter').checked=false;C.edit=null;C.L.fill(0);C.H=Hist();$('accName').value='';$('accCat').value='';C.view={a:'auto',h:'auto'};cViewUI();cMode();cBtns();}
// Textos y botones según se cree uno nuevo o se edite uno existente (propio o compartido)
function cMode(){
 const e=C.edit;
 $('crTitle').textContent=e?'Editar accesorio':'Crear accesorio';
 $('btnSaveAcc').textContent=!e?'Guardar':e.shared?'Guardar copia local':'Guardar cambios';
 $('btnSaveNew').hidden=!(e&&!e.shared);
 $('btnPubAcc').hidden=!CAN;
 $('btnPubAcc').textContent=e&&e.shared?'Actualizar para todos':'Publicar para todos';
}
// Abre un accesorio existente en el creador, con su posición actual ya aplicada a los píxeles
function editAcc(id){
 const a=allAcc().find(x=>String(x.id)===id);if(!a)return;
 if(C.L.some((v,i)=>i%4===3&&v)&&!confirm('Tienes un accesorio sin guardar en el creador. ¿Reemplazarlo?'))return;
 const s=st(a.id);C.L.fill(0);
 for(const[b,u,v,r,g,bl,al]of a.px){const p=fwd(b,u+s.du,v+s.dv);if(!p)continue;const i=(p[1]*64+p[0])*4;C.L[i]=r;C.L[i+1]=g;C.L[i+2]=bl;C.L[i+3]=al;}
 $('maskOuter').checked=!!a.view?.maskOuter;C.H=Hist();C.edit={id:String(a.id),shared:!!a.shared,name:a.name};C.view={...viewOf(a)};cViewUI();
 $('accName').value=a.name;$('accCat').value=catOf(a);cMode();cBtns();openCreator(true);C.setTool('paint');cView();
}
$('crClose').onclick=()=>{
 if(C.edit){if(C.H.u.length&&!confirm('¿Descartar los cambios de este accesorio?'))return;cReset();}
 openCreator(false);
};

// ---------- Catálogo compartido (Supabase) ----------
// Pega aquí la URL del proyecto y la anon key (o publishable key). Son públicas por diseño:
// la seguridad depende de RLS. Si quedan vacías, la página funciona solo con accesorios locales.
const SUPABASE_URL='https://tevshhwxpymkyrvttqyo.supabase.co';
const SUPABASE_ANON_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRldnNoaHd4cHlta3lydnR0cXlvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MzA0MDAsImV4cCI6MjExMjUwNjQwMH0.dLmlviqNWFoRAdxEgrbQC9Ds5N_tuXfVtLFmpe8EAgc';
const viewErr=r=>!!(r&&r.error&&(/view|column|schema/i.test(String(r.error.message||''))||r.status===403||r.error.code==='42501'||r.error.code==='PGRST204'));
let sb=null,USER=null,HAS_VIEW=true; // HAS_VIEW pasa a false si la tabla aún no tiene la columna «view»
if(SUPABASE_URL&&SUPABASE_ANON_KEY){
 try{sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}});}
 catch(e){sb=null;$('libNote').textContent='No se pudo cargar la conexión con el catálogo compartido. Se muestran solo tus accesorios locales.';}
}
// Traduce un error de Supabase a un mensaje claro
function errText(r,what){
 const e=(r&&r.error)||r||{},st=(r&&r.status)||e.status,code=e.code||'',m=String(e.message||'');
 if(!navigator.onLine)return 'Sin conexión a internet. Revisa tu red e inténtalo de nuevo.';
 if(st===401||st===403||code==='42501'||/row-level security|permission denied|JWT/i.test(m))return 'No autorizado: tu cuenta no tiene permiso para '+what+'.';
 if(code==='23514'||code==='22P02')return 'El servidor rechazó el accesorio porque su formato no es válido.';
 if(!st||st>=500||/fetch|network|load failed/i.test(m))return 'El servidor no responde. Puede que el proyecto de Supabase esté pausado por inactividad; inténtalo más tarde.';
 return 'Error del servidor ('+(code||st)+'): '+m;
}
function authMsg(t){$('accMsg').textContent=t||'';}

// Categorías de accesorios. Un accesorio sin categoría solo aparece en «Todos».
const CATS=[['head','Cabeza'],['face','Cara'],['body','Cuerpo'],['arms','Brazos'],['legs','Piernas'],['feet','Pies']];
const CATN=Object.fromEntries(CATS);
// La categoría de un accesorio compartido viaja dentro de su columna «view» (view.cat); la de uno local, en a.cat
const catOf=a=>{const c=a.cat||(a.view&&a.view.cat)||'';return CATN[c]?c:'';};
const ORDN={az:'A-Z',za:'Z-A',new:'Recientes'};
let CAT='all',Q='',ORD='az',ONLY=false; // filtros del guardarropa: categoría, búsqueda, orden, solo puestos
$('accCat').innerHTML='<option value="">Sin categoría</option>'+CATS.map(([k,t])=>`<option value="${k}">${t}</option>`).join('');
let LIB=[],SHARED=[],CAN=false,ST={};
try{LIB=JSON.parse(localStorage.getItem('accLib')||'[]');ST=JSON.parse(localStorage.getItem('accState')||'{}');}catch(e){}
LIB.forEach((a,j)=>{if(!a.id){a.id='l'+Date.now()+j;ST[a.id]={on:!!a.on,du:a.du||0,dv:a.dv||0,cover:true};}}); // formato anterior
function saveLib(){persist();}
const st=id=>ST[id]||(ST[id]={on:false,du:0,dv:0,cover:true});
const allAcc=()=>[...SHARED.map(a=>({...a,shared:true})),...LIB];
function applyOne(D,a,s,original=D.slice()){
 for(const[b,u,v,r,g,bl,al]of a.px){const p=fwd(b,u+s.du,v+s.dv);if(!p)continue;
  const i=(p[1]*64+p[0])*4;
  if(a.view?.maskOuter&&b%2&&!original[i+3])continue;
  if(al>=255){D[i]=r;D[i+1]=g;D[i+2]=bl;D[i+3]=255;}else if(al>0)blendPx(D,i,[r,g,bl],al/255); // píxel semitransparente: se mezcla
  if(s.cover&&b%2===0&&al>=255){const q=fwd(b+1,u+s.du,v+s.dv);if(q)D[(q[1]*64+q[0])*4+3]=0;} // abre la segunda capa encima
 }
}
function equipped(){
 return allAcc().filter(a=>st(a.id).on).reverse().sort((a,b)=>(st(b.id).rank||0)-(st(a.id).rank||0));
}
function applyAcc(o){
 const source=o.data.slice();
 for(const a of equipped().reverse())applyOne(o.data,a,st(a.id),source);
}
function renderEquipped(){
 const root=$('equipped'),list=equipped();
 root.replaceChildren();root.hidden=!list.length;
 if(!list.length)return;
 const title=document.createElement('strong');title.textContent='Equipados · mayor prioridad arriba';root.append(title);
 function move(i,j){
  if(j<0||j>=list.length||i===j)return;
  list.splice(j,0,list.splice(i,1)[0]);
  list.forEach((a,k)=>st(a.id).rank=list.length-k);
  saveLib();renderLib();update();
 }
 let drag=null;
 list.forEach((a,i)=>{
  const row=document.createElement('div'),name=document.createElement('span');
  row.className='priority';row.draggable=true;row.dataset.index=i;
  name.textContent='⠿ '+a.name;row.append(name);
  row.ondragstart=e=>{drag=i;e.dataTransfer.setData('text/plain',String(i));};
  row.ondragover=e=>{if(drag!=null)e.preventDefault();};
  row.ondrop=e=>{e.preventDefault();if(drag!=null)move(drag,i);};
  row.ondragend=()=>drag=null;
  for(const [text,label,fn] of [['↑','Subir',()=>move(i,i-1)],['↓','Bajar',()=>move(i,i+1)],['×','Quitar',()=>{st(a.id).on=false;saveLib();renderLib();update();}]]){
   const b=document.createElement('button');b.textContent=text;b.title=label+' '+a.name;b.setAttribute('aria-label',b.title);b.onclick=fn;
   b.disabled=text==='↑'&&!i||text==='↓'&&i===list.length-1;row.append(b);
  }
  root.append(row);
 });
}


// ---------- Vistas previas 3D del armario ----------
// Un solo visor fuera de pantalla dibuja cada accesorio sobre un maniquí gris oscuro, encuadrando
// las partes del cuerpo que toca (brazo = torso + brazo, pierna = piernas, cabeza = cabeza), y guarda una imagen.
const ZONE=['head','head','body','body','rightArm','rightArm','leftArm','leftArm','rightLeg','rightLeg','leftLeg','leftLeg'];
let BASEV=0; // versión de tu skin principal: al cambiar, se redibujan las vistas previas
const THUMB={};let tv=null,tvFail=false,tq=[],traf=0,SEL=null;
const darkUI=()=>!matchMedia('(prefers-color-scheme:light)').matches;
const AUTO_VIEW={a:'auto',h:'auto'};
const viewOf=a=>{const v=st(a.id).view||a.view||AUTO_VIEW;return{a:v.a||'auto',h:v.h||'auto'};};
// Auto: encuadra las partes que toca el accesorio y elige ángulo y altura según en qué caras están sus píxeles
function autoView(px,s){
 const parts=new Set();let top=0,bot=0,sr=0,sf=0,sl=0,sb=0,n=0;
 for(const[b,u,v]of px){parts.add(ZONE[b]);n++;const[,,W,H,D]=BOX[b],L=2*D+2*W,uu=(((u+s.du)%L)+L)%L,vv=v+s.dv;
  if(vv<0)top++;else if(vv>=H)bot++;else if(uu<D)sr++;else if(uu<D+W)sf++;else if(uu<2*D+W)sl++;else sb++;}
 if(!n)return{parts:['head','body','rightArm','leftArm','rightLeg','leftLeg'],yaw:.5,pitch:.28};
 if(parts.has('rightArm')||parts.has('leftArm'))parts.add('body');
 if(parts.has('rightLeg')||parts.has('leftLeg')){parts.add('rightLeg');parts.add('leftLeg');}
 const ps=[...parts],right=ps.some(p=>/^right/.test(p)),left=ps.some(p=>/^left/.test(p)),side=right&&!left?-1:left&&!right?1:.6;
 // Solo gira a un lado o a la espalda si esa cara domina con claridad; si el accesorio rodea la parte, va de frente
 const fc=[[sb,Math.PI-side*.5],[sr,-1.2],[sl,1.2],[sf,side*.5]].sort((p,q)=>q[0]-p[0]);
 const yaw=fc[0][0]>0&&fc[0][0]>=1.6*fc[1][0]?fc[0][1]:side*.5;
 const pitch=top/n>.35?1.0:bot/n>.35?-.7:.28;
 return{parts:ps,yaw,pitch};
}
function resolveView(px,s,view){
 const r=autoView(px,s);
 if(view&&ANG[view.a]&&ANG[view.a][1]!==null)r.yaw=ANG[view.a][1];
 if(view&&ALT[view.h]&&ALT[view.h][1]!==null)r.pitch=ALT[view.h][1];
 return r;
}
// Coloca la cámara de un visor para encuadrar esas partes del cuerpo desde el ángulo y altura dados
function frameView(v,parts,yaw,pitch){
 const cam=v.camera,V=cam.position.constructor;
 if(v.playerWrapper)v.playerWrapper.rotation.y=0;
 v.scene.updateMatrixWorld(true);
 const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9],p=new V();
 for(const n of parts){const bp=v.playerObject.skin[n];
  for(const m of[bp.innerLayer,bp.outerLayer]){const g=m.geometry;if(!g.boundingBox)g.computeBoundingBox();const bb=g.boundingBox;
   for(const x of[bb.min.x,bb.max.x])for(const y of[bb.min.y,bb.max.y])for(const z of[bb.min.z,bb.max.z]){
    p.set(x,y,z).applyMatrix4(m.matrixWorld);mn[0]=Math.min(mn[0],p.x);mn[1]=Math.min(mn[1],p.y);mn[2]=Math.min(mn[2],p.z);mx[0]=Math.max(mx[0],p.x);mx[1]=Math.max(mx[1],p.y);mx[2]=Math.max(mx[2],p.z);}}}
 const c=[0,1,2].map(i=>(mn[i]+mx[i])/2),r=.5*Math.hypot(mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2]);
 const dist=Math.max(12,r/Math.sin(cam.fov/360*Math.PI)*1.08);
 cam.position.set(c[0]+Math.sin(yaw)*Math.cos(pitch)*dist,c[1]+Math.sin(pitch)*dist,c[2]+Math.cos(yaw)*Math.cos(pitch)*dist);
 if(v.controls){v.controls.target.set(c[0],c[1],c[2]);v.controls.update();}
 cam.lookAt(c[0],c[1],c[2]);cam.updateProjectionMatrix();
}
// Fondo con foco de luz: contrasta con el maniquí gris en modo claro y oscuro
function bgCanvas(dark){
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),g=x.createRadialGradient(128,110,10,128,128,190);
 g.addColorStop(0,dark?'#5a6a92':'#eef2fb');g.addColorStop(1,dark?'#232a40':'#a9b5d3');x.fillStyle=g;x.fillRect(0,0,256,256);return c;
}
function renderThumb(a,s,skin=null,poseName="idle"){
 if(tvFail)return '';
 if(!tv){
  try{tv=new skinview3d.SkinViewer({width:240,height:240,pixelRatio:Math.min(2,devicePixelRatio||1),enableControls:false,preserveDrawingBuffer:true});
   tv.autoRotate=false;tv.renderPaused=true;}
  catch(e){tvFail=true;tv=null;return '';}
 }
 const mine=skin||S[$('previewSource').value]; // las vistas previas usan tu skin principal; sin ella, el maniquí gris
 const d=new ImageData(new Uint8ClampedArray((mine||MODEL).data),64,64);if(!skin)applyOne(d.data,a,s);
 const dk=darkUI();if(tv._bgDark!==dk){tv.loadBackground(bgCanvas(dk));tv._bgDark=dk;}
 tv.loadSkin(canvasOf(d),{model:mine?mdlOf(mine):'default'});
 applyPose(tv,poseName);
 const r=skin?{parts:PARTS,yaw:-.35,pitch:.12}:resolveView(a.px,s,viewOf(a));
 frameView(tv,r.parts,r.yaw,r.pitch);
 tv.render();
 return tv.canvas.toDataURL('image/png');
}
const thumbKey=(a,s)=>[BASEV,s.du,s.dv,s.cover?1:0,darkUI()?1:0,a.px.length,JSON.stringify(viewOf(a))].join();
function thumbFor(a){
 const s=st(a.id),t=THUMB[a.id];
 if(!t||t.key!==thumbKey(a,s)){if(!tq.includes(a.id))tq.push(a.id);if(!traf)traf=requestAnimationFrame(drainThumbs);}
 return t?t.url:'';
}
function drainThumbs(){
 traf=0;const t0=performance.now();
 while(tq.length&&performance.now()-t0<30){
  const id=tq.shift(),a=allAcc().find(x=>String(x.id)===String(id));if(!a)continue;
  const s=st(a.id),url=renderThumb(a,s,null,mainPose.value);THUMB[a.id]={key:thumbKey(a,s),url};
  const img=document.querySelector(`img[data-th="${CSS.escape(String(a.id))}"]`);
  if(img&&url){img.src=url;img.hidden=false;if(img.nextElementSibling)img.nextElementSibling.hidden=true;}
 }
 if(tq.length)traf=requestAnimationFrame(drainThumbs);
}
matchMedia('(prefers-color-scheme:light)').addEventListener('change',()=>renderLib());
const esc=t=>t.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function renderCats(L){
 const n=k=>k==='all'?L.length:k==='none'?L.filter(x=>!catOf(x)).length:L.filter(x=>catOf(x)===k).length;
 const items=[['all','Todos'],...CATS];
 if(n('none')>0&&n('none')<L.length)items.push(['none','Sin categoría']);
 if(!items.some(i=>i[0]===CAT))CAT='all';
 $('cats').innerHTML=items.map(([k,t])=>`<button type="button" class="cat ${k===CAT?'on':''}" data-cat="${k}" aria-pressed="${k===CAT}"><span>${t}</span><b>${n(k)}</b></button>`).join('');
}
function renderLib(){
 renderEquipped();
 const L=allAcc();
 if(SEL&&!L.some(a=>String(a.id)===SEL))SEL=null;
 const nOn=L.filter(a=>st(a.id).on).length;
 $('btnOnly').textContent='Equipados ('+nOn+')';$('btnOnly').setAttribute('aria-pressed',String(ONLY));
 $('wrSort').textContent='Orden: '+ORDN[ORD];
 renderCats(L);
 if(!L.length){$('lib').innerHTML='<p class="wempty">Todavía no hay accesorios. Toca «Crear accesorio» para hacer uno.</p>';return;}
 let V=L.map((a,i)=>({a,i})).filter(({a})=>(CAT==='all'||(CAT==='none'?!catOf(a):catOf(a)===CAT))&&(!ONLY||st(a.id).on)&&(!Q||a.name.toLowerCase().includes(Q)));
 V.sort((p,q)=>ORD==='new'?q.i-p.i:(ORD==='za'?-1:1)*p.a.name.localeCompare(q.a.name,'es',{sensitivity:'base'}));
 const grid=V.map(({a})=>{const s=st(a.id),id=esc(String(a.id)),u=thumbFor(a),c=catOf(a);
  return `<button class="wc ${s.on?'on':''} ${String(a.id)===SEL?'sel':''}" data-a="sel" data-id="${id}" aria-pressed="${s.on}" aria-label="${esc(a.name)}, ${c?CATN[c]:'sin categoría'}${s.on?', puesto':''}">
  <span class="th"><img data-th="${id}" alt="" ${u?`src="${u}"`:'hidden'}><span ${u?'hidden':''}>${tvFail?'Sin vista previa':'Cargando…'}</span></span>
  ${s.on?'<b class="put" aria-hidden="true">Puesto</b>':''}
  <span class="wn"><span class="cn">${esc(a.name)}</span><span class="ck ${c?'k-'+c:''}">${c?CATN[c]:'Sin categoría'}</span></span></button>`;}).join('');
 const sel=V.find(x=>String(x.a.id)===SEL),a=sel&&sel.a;
 let det='';
 if(a){const s=st(a.id),id=esc(String(a.id)),c=catOf(a);
  det=`<div class="wdet"><div class="ttl">${esc(a.name)} <span class="tag">${a.shared?'Compartido':'Solo en este navegador'}</span> ${c?`<span class="tag">${CATN[c]}</span>`:''}</div>
 <label><input type="checkbox" data-a="cv" data-id="${id}" ${s.cover?'checked':''}> Cubrir la segunda capa</label>
 <div class="vsel"><label>Ángulo <select data-a="va" data-id="${id}">${Object.entries(ANG).map(([k,[t]])=>`<option value="${k}" ${viewOf(a).a===k?'selected':''}>${t}</option>`).join('')}</select></label>
 <label>Altura <select data-a="vh" data-id="${id}">${Object.entries(ALT).map(([k,[t]])=>`<option value="${k}" ${viewOf(a).h===k?'selected':''}>${t}</option>`).join('')}</select></label></div>
 <small style="margin:8px 0 2px">Para moverlo, arrástralo sobre el modelo 3D. La categoría se cambia desde «Editar».</small>
 <div class="mv"><button data-a="edit" data-id="${id}">Editar</button><button data-a="rs" data-id="${id}">Posición original</button>${!a.shared||CAN?`<button data-a="del" data-id="${id}" aria-label="Eliminar ${esc(a.name)}">✕</button>`:''}</div></div>`;}
 $('lib').innerHTML=(V.length?`<div class="wgrid">${grid}</div>`:`<p class="wempty">${ONLY?'No tienes accesorios puestos en esta categoría.':'No hay accesorios que coincidan.'}</p>`)+det;
}
async function loadShared(){
 if(!sb)return;
 let r;
 if(HAS_VIEW){r=await sb.from('accessories').select('id,name,px,view').order('created_at');
  if(viewErr(r))HAS_VIEW=false;}
 if(!HAS_VIEW||r.error)r=await sb.from('accessories').select('id,name,px').order('created_at'); // aún sin la columna view
 if(r.error)authMsg('No se pudo cargar el catálogo compartido. '+errText(r,'ver el catálogo')+' Se muestran solo tus accesorios locales.');
 else SHARED=Array.isArray(r.data)?r.data:[];
 renderLib();update();
}
// ¿El usuario con sesión está en la whitelist? Sin sesión siempre es false.
async function checkAllowed(){
 let ok=false;
 if(sb&&USER){const r=await sb.rpc('is_allowed');if(r.error)authMsg(errText(r,'comprobar tus permisos'));else ok=r.data===true;}
 CAN=ok;cMode();renderLib();renderAuth();
}
function renderAuth(){
 if(!sb){$('auth').hidden=true;return;}
 $('auth').hidden=false;$('authOut').hidden=!!USER;$('authIn').hidden=!USER;
 if(USER){$('authEmail').textContent=USER.email||'(sin correo)';$('authRole').textContent=CAN?'Puede publicar':'Solo lectura';}
}
function authErr(e){
 const m=String(e&&e.message||'');
 if(e&&e.status===429||/rate limit|too many/i.test(m))return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
 if(/signups? not allowed|not found|not allowed/i.test(m))return 'Ese correo no tiene cuenta. Pide que te inviten.';
 if(/expired|invalid/i.test(m))return 'El código no es válido o ya caducó. Pide otro.';
 return errText({error:e,status:e&&e.status},'iniciar sesión');
}
let pendingMail='';
$('btnLogin').onclick=()=>{$('authForm').hidden=false;$('authMail').focus();};
$('btnSend').onclick=async()=>{
 const em=$('authMail').value.trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em))return authMsg('Escribe un correo válido.');
 const b=$('btnSend');b.disabled=true;authMsg('Enviando…');
 const r=await sb.auth.signInWithOtp({email:em,options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});
 b.disabled=false;
 if(r.error)return authMsg(authErr(r.error));
 pendingMail=em;$('codeForm').hidden=false;$('authCode').focus();
 authMsg('Te enviamos un correo. Escribe el código aquí o abre el enlace en este mismo navegador.');
};
$('btnVerify').onclick=async()=>{
 const code=$('authCode').value.replace(/\s/g,'');
 if(!/^\d{6,10}$/.test(code))return authMsg('Escribe el código numérico del correo.');
 const b=$('btnVerify');b.disabled=true;authMsg('Comprobando…');
 const r=await sb.auth.verifyOtp({email:pendingMail||$('authMail').value.trim(),token:code,type:'email'});
 b.disabled=false;
 if(r.error)return authMsg(authErr(r.error));
 $('authCode').value='';$('authForm').hidden=true;$('codeForm').hidden=true;authMsg('Sesión iniciada.');
};
$('btnLogout').onclick=async()=>{
 const r=await sb.auth.signOut();
 if(r.error)await sb.auth.signOut({scope:'local'});
 authMsg('Sesión cerrada.');
};
[['authMail','btnSend'],['authCode','btnVerify']].forEach(([i,b])=>$(i).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$(b).click();}}));
async function initAuth(){
 if(!sb)return;
 // Regreso desde el enlace mágico: llega ?code=... (o un error) en la URL.
 const q=new URLSearchParams(location.search),h=new URLSearchParams(location.hash.slice(1));
 const err=q.get('error_description')||h.get('error_description');
 const back=q.has('code')||!!err||h.has('access_token');
 const {data}=await sb.auth.getSession();
 USER=data&&data.session?data.session.user:null;
 sb.auth.onAuthStateChange((ev,session)=>{
  const u=session?session.user:null,changed=(u&&u.id)!==(USER&&USER.id);USER=u;renderAuth();
  if(changed)setTimeout(checkAllowed,0); // fuera del callback, como recomienda Supabase
 });
 if(back){
  history.replaceState(null,'',location.pathname+'#accesorios');route(); // limpia la URL y vuelve a Accesorios
  if(err)authMsg('No se pudo iniciar sesión: '+err.replace(/\+/g,' ')+'. Pide otro código.');
  else if(USER)authMsg('Sesión iniciada.');
  else authMsg('El enlace caducó o se abrió en otro navegador. Usa el código del correo o pide otro.');
 }
 renderAuth();await checkAllowed();
}

function selPx(){
 const px=[],L=C.L;
 for(let n=0;n<4096;n++){const i=n*4;if(!L[i+3]||!INV[n])continue;px.push([INV[n].b,INV[n].u,INV[n].v,L[i],L[i+1],L[i+2],L[i+3]]);}
 if(!px.length){$('cHint').textContent='Primero selecciona o pinta los píxeles del accesorio.';return null;}
 return px;
}
const accName=()=>$('accName').value.trim().slice(0,40)||(C.edit&&C.edit.name)||'Accesorio '+(allAcc().length+1);
const cSaveView=()=>{const mask=$('maskOuter').checked;
 return !mask&&C.view.a==='auto'&&C.view.h==='auto'?null:{a:C.view.a,h:C.view.h,...(mask?{maskOuter:true}:{})};};
// Para publicar: la vista y la categoría viajan juntas en la columna «view», así no hace falta cambiar la tabla
const pubView=()=>{const v=cSaveView(),cat=$('accCat').value;return v||cat?{...(v||{a:'auto',h:'auto'}),...(cat?{cat}:{})}:null;};
function afterSave(t,id){
 if(id){SEL=String(id);const a=allAcc().find(x=>String(x.id)===SEL);if(a&&CAT!=='all'&&(CAT==='none'?catOf(a):catOf(a)!==CAT))CAT='all';} // que el accesorio guardado no quede oculto por el filtro
 Q='';$('wrQ').value='';cReset();saveLib();renderLib();update();openCreator(false);$('libMsg').textContent=t;}
function saveNewLocal(){
 const px=selPx();if(!px)return;
 let name=accName();if(C.edit&&C.edit.shared&&name===C.edit.name)name+=' (copia)';
 const a={id:'l'+Date.now(),name,px},vw=cSaveView(),cat=$('accCat').value;if(vw)a.view=vw;if(cat)a.cat=cat;
 LIB.push(a);st(a.id).rank=1+Math.max(0,...equipped().map(a=>st(a.id).rank||0));st(a.id).on=true;afterSave('«'+a.name+'» se guardó en este navegador y está activado.',a.id);
}
function updateLocal(){
 const px=selPx();if(!px)return;
 const a=LIB.find(x=>x.id===C.edit.id);if(!a)return saveNewLocal();
 const vw=cSaveView(),cat=$('accCat').value;a.name=accName();a.px=px;if(vw)a.view=vw;else delete a.view;if(cat)a.cat=cat;else delete a.cat;
 const s=st(a.id);s.du=0;s.dv=0;s.view=null;delete THUMB[a.id]; // la posición ya quedó dentro de los píxeles
 afterSave('«'+a.name+'» se actualizó.',a.id);
}
$('btnSaveAcc').onclick=()=>C.edit&&!C.edit.shared?updateLocal():saveNewLocal();
$('btnSaveNew').onclick=saveNewLocal;
// Publica un accesorio nuevo o actualiza uno compartido. La columna "view" es opcional en la tabla.
async function dbSave(name,px,vw,id){
 const q=(body,cols)=>id?sb.from('accessories').update(body).eq('id',id).select(cols):sb.from('accessories').insert(body).select(cols);
 let useView=HAS_VIEW&&(id?true:!!vw);
 let r=await q(useView?{name,px,view:vw||null}:{name,px},useView?'id,name,px,view':'id,name,px');
 if(useView&&!vw?.maskOuter&&viewErr(r)){HAS_VIEW=false;useView=false;r=await q({name,px},'id,name,px');} // sin columna o sin permiso sobre ella
 return{r,row:!r.error&&Array.isArray(r.data)?r.data[0]:null,noCol:!!vw&&!useView};
}
$('btnPubAcc').onclick=async()=>{
 if(!sb||!CAN)return;
 const px=selPx();if(!px)return;
 const upd=C.edit&&C.edit.shared?C.edit.id:null,b=$('btnPubAcc'),vw=pubView();
 if(vw?.maskOuter&&!HAS_VIEW){$('cHint').textContent='La máscara requiere la columna view en Supabase. Puedes guardar una copia local.';return;}
 b.disabled=true;$('cHint').textContent=upd?'Actualizando…':'Publicando…';
 const{r,row,noCol}=await dbSave(accName(),px,vw,upd);
 b.disabled=false;
 if(r.error){
  const denied=r.status===403||r.error.code==='42501';
  $('cHint').textContent=upd&&denied?'Supabase rechazó la actualización (403): a la tabla «accessories» le falta el permiso o la política UPDATE para tu cuenta.'
   :'No se pudo '+(upd?'actualizar':'publicar')+'. '+errText(r,upd?'editar accesorios':'publicar');return;}
 if(!row){$('cHint').textContent='No se actualizó: tu cuenta no tiene permiso para editar el catálogo (falta una política UPDATE en Supabase).';return;}
 if(upd)SHARED=SHARED.map(x=>String(x.id)===String(upd)?row:x);else SHARED.push(row);
 const s=st(row.id);s.on=true;s.view=noCol?vw:null;if(upd){s.du=0;s.dv=0;}delete THUMB[row.id];
 afterSave('«'+row.name+'» '+(upd?'se actualizó para todos.':'se publicó para todos y está activado.')+(noCol?' La vista y la categoría no se compartieron: la columna «view» no existe o no tiene permisos en Supabase.':''),row.id);
};
$('lib').addEventListener('click',async e=>{
 const t=e.target.closest('[data-a]');if(!t||e.target.closest('select'))return; // un clic en un menú no debe redibujar la lista
 const id=t.dataset.id,k=t.dataset.a,s=st(id);
 if(!['sel','cv','rs','del','edit'].includes(k))return;
 if(k==='sel'){s.on=!s.on;if(s.on)s.rank=1+Math.max(0,...equipped().map(a=>st(a.id).rank||0));SEL=id;saveLib();renderLib();update();return;} // poner / quitar
 if(k==='edit'){editAcc(id);return;}
 if(k==='cv')s.cover=t.checked;
 else if(k==='rs'){s.du=0;s.dv=0;}
 else if(k==='del'){
  if(id[0]==='l')LIB=LIB.filter(a=>a.id!==id);
  else{
   if(!sb||!CAN)return;
   if(!confirm('¿Eliminar este accesorio para todos?'))return;
   const r=await sb.from('accessories').delete().eq('id',id).select('id');
   if(r.error){authMsg('No se pudo eliminar. '+errText(r,'eliminar accesorios'));return;}
   if(!r.data||!r.data.length){authMsg('No se eliminó: ya no existía o no tienes permiso. Recargando el catálogo.');loadShared();return;}
   SHARED=SHARED.filter(a=>String(a.id)!==id);authMsg('Accesorio eliminado para todos.');
  }
  delete ST[id];delete THUMB[id];if(SEL===id)SEL=null;
 }
 saveLib();renderLib();update();
});
$('cats').onclick=e=>{const b=e.target.closest('[data-cat]');if(!b)return;CAT=b.dataset.cat;renderLib();};
$('wrQ').oninput=e=>{Q=e.target.value.trim().toLowerCase();renderLib();};
$('wrSort').onclick=()=>{ORD=ORD==='az'?'za':ORD==='za'?'new':'az';renderLib();};
$('btnOnly').onclick=()=>{ONLY=!ONLY;renderLib();};
renderLib();
$('lib').addEventListener('change',e=>{
 const t=e.target.closest('select[data-a]');if(!t)return;
 const a=allAcc().find(x=>String(x.id)===t.dataset.id);if(!a)return;
 const v={...viewOf(a)};v[t.dataset.a==='va'?'a':'h']=t.value;st(a.id).view=v;delete THUMB[a.id];saveLib();renderLib();
});

// ---------- Secciones ----------
const SECS={fusionador:['Fusionador','Prueba ropa nueva en tu skin'],editor:['Editor','Pinta y retoca tus skins'],accesorios:['Accesorios','Accesorios para cualquier skin']};
function route(){
 let r=location.hash.slice(1);if(!SECS[r])r='fusionador';SEC=r;document.body.classList.toggle('editingSkin',r==='editor');if(r!=='editor'&&!$('layoutReset').hidden)$('layoutEdit').click();$('layoutEdit').hidden=r!=='editor';
 for(const k in SECS){$('sec-'+k).hidden=k!==r;$('nav-'+k).classList.toggle('on',k===r);}
 $('crumb').textContent=SECS[r][0];$('title').textContent=SECS[r][1];
 if(r!=='accesorios')endDrag();
 if(r==='accesorios')$('slotA').appendChild($('stageBox'));
 if(r==='fusionador')$('slotF').appendChild($('stageBox'));
 if(viewer){if(viewer.renderPaused&&r!=='editor'&&viewer.clock)viewer.clock.getDelta();viewer.renderPaused=r==='editor'||(r==='fusionador'&&step!==6);}
 showStep();bE.show(r==='editor');bC.show(r==='accesorios'&&C.open);
 if(r==='editor')eBtns();
 if(r==='accesorios')renderLib();
 update();
}
addEventListener('hashchange',route);

// Atajos: Ctrl+Z / Ctrl+Y y teclas de herramienta en el Editor y en Crear accesorio
addEventListener('keydown',e=>{
 if($('replaceDialog').open)return;
 if(document.querySelector('dialog[open]'))return;
 if(e.target.closest('textarea,select,input:not([type=radio]):not([type=checkbox]):not([type=range]):not([type=color])'))return;
 const ed=SEC==='editor',cr=SEC==='accesorios'&&C.open;if(!ed&&!cr)return;
 const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
 if(mod&&(k==='z'||k==='y')){e.preventDefault();const back=k==='z'&&!e.shiftKey;ed?eUndo(back):cUndo(back);return;}
 if(mod||e.altKey)return;
 const T=ed?{b:'pen',e:'erase',i:'pick',g:'fill'}:{s:'sel',b:'paint',e:'erase',i:'pick'},X=ed?E:C;
 if(T[k]){e.preventDefault();X.setTool(T[k]);}
 else if(k==='1'||k==='2'||k==='3'){e.preventDefault();X.setSize(+k);}
});

// ---------- Mover un accesorio arrastrándolo sobre el modelo 3D ----------
// Si se toca un píxel de un accesorio activo, el arrastre lo mueve (sigue el punto agarrado sobre la superficie).
// Si se toca otra cosa, el evento sigue su camino y el modelo gira, igual que en el Editor.
const vWrap=$('viewWrap');let DRAG=null,dragRaf=0;
function accAt(n){
 return equipped().find(a=>{const s=st(a.id);
  return a.px.some(([b,u,v])=>{
   if(a.view?.maskOuter&&b%2&&!S[$('previewSource').value]?.data[n*4+3])return false;
   const p=fwd(b,u+s.du,v+s.dv);return p&&p[1]*64+p[0]===n;
  });
 });
}
const hitMain=e=>viewer&&LASTOUT?pick3(viewer,$('view'),e.clientX,e.clientY,'auto',LASTOUT):null;
const dragRedraw=()=>{if(!dragRaf)dragRaf=requestAnimationFrame(()=>{dragRaf=0;update();});};
vWrap.addEventListener('pointerdown',e=>{
 if(SEC!=='accesorios'||e.button>0)return;
 const h=hitMain(e);if(!h)return;
 const a=accAt(h.n),I=INV[h.n];if(!a||!I)return; // no es un accesorio: gira
 e.stopPropagation();e.preventDefault();if(setSpinMain)setSpinMain(false);
 const s=st(a.id),[,,W,,D]=BOX[I.b];SEL=String(a.id);
 DRAG={id:a.id,part:I.b>>1,u:I.u,v:I.v,du:s.du,dv:s.dv,L:2*D+2*W};
 vWrap.classList.add('drag');try{vWrap.setPointerCapture(e.pointerId);}catch(_){}
},true);
vWrap.addEventListener('pointermove',e=>{
 if(!DRAG){if(SEC==='accesorios'&&!e.buttons){const h=hitMain(e);vWrap.classList.toggle('over',!!(h&&accAt(h.n)));}return;}
 const h=hitMain(e),I=h&&INV[h.n];if(!I||(I.b>>1)!==DRAG.part)return; // fuera del cuerpo o en otra parte: se queda donde estaba
 let du=((I.u-DRAG.u)%DRAG.L+DRAG.L)%DRAG.L;if(du>DRAG.L/2)du-=DRAG.L; // el camino más corto alrededor de la parte
 const s=st(DRAG.id);s.du=DRAG.du+du;s.dv=DRAG.dv+(I.v-DRAG.v);dragRedraw();
});
function endDrag(){if(!DRAG)return;DRAG=null;vWrap.classList.remove('drag');saveLib();renderLib();update();}
vWrap.addEventListener('pointerup',endDrag);vWrap.addEventListener('pointercancel',endDrag);
vWrap.addEventListener('pointerleave',()=>vWrap.classList.remove('over'));
vWrap.addEventListener('keydown',e=>{ // alternativa de teclado: una flecha mueve un píxel
 const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
 if(!d||SEC!=='accesorios'||!SEL||!allAcc().some(a=>String(a.id)===SEL))return;
 e.preventDefault();const s=st(SEL);s.du+=d[0];s.dv+=d[1];saveLib();renderLib();update();
});

for(const id of ['stripOld','stripDuringSelection']){
 $(id).onchange=()=>{
  $('stripOld').checked=$('stripDuringSelection').checked=$(id).checked;
  update();
 };
}
// Use the target hue and saturation at the source HSL lightness.
function tintRGB(r,g,b,target){
 const l=(Math.max(r,g,b)+Math.min(r,g,b))/2;
 const hi=Math.max(...target),lo=Math.min(...target),mid=(hi+lo)/2;
 const range=Math.min(mid,255-mid);
 if(!range)return [l,l,l].map(Math.round);
 const scale=Math.min(l,255-l)/range;
 return target.map(v=>Math.round(l+(v-mid)*scale));
}
function dyeHair(data,source,palette,threshold,target){
 let count=0;
 each([...HAIR_B,...HAIR_O],i=>{
  if(!data[i+3]||!near(source,i,palette,threshold))return;
  data.set(tintRGB(source[i],source[i+1],source[i+2],target),i);
  count++;
 });
 return count;
}
function reverseGradient(state,end){
 const last=unhex(end.value);
 end.value=hex(state.col);
 state.stops.reverse();
 state.setCol(last);
 state.drawStops();
}
function replacePixels(src,chosen,target,shade){
 const out=src.slice();
 for(let i=0;i<src.length;i+=4){
  if(!src[i+3]||!chosen.has(hex([src[i],src[i+1],src[i+2]])))continue;
  out.set(shade?tintRGB(src[i],src[i+1],src[i+2],target):target,i);
 }
 return out;
}
$('eReverse').onclick=()=>reverseGradient(E,$('eEnd'));
$('hairToggle').onclick=()=>{
 const enabled=$('hairToggle').getAttribute('aria-pressed')!=='true';
 hairUI(enabled);update();
};
function hairUI(on){
 $('hairToggle').setAttribute('aria-pressed',String(on));
 $('hairToggle').textContent=on?'Restaurar color del cabello':'Reemplazar color del cabello';
 $('hairOptions').hidden=!on;
}
$('hairTint').oninput=update;
$('eReplace').onclick=()=>{
 const skin=S[E.k],dialog=$('replaceDialog'),palette=$('replacePalette');
 if(!skin)return;
 const src=skin.data.slice(),counts=new Map(),selected=new Set(),buttons=new Map();
 const preview=$('replacePreview'),context=preview.getContext('2d');
 const key=i=>hex([src[i],src[i+1],src[i+2]]);
 for(let i=0;i<src.length;i+=4)if(src[i+3]){
  const h=key(i);counts.set(h,(counts.get(h)||0)+1);
 }
 let result;
 function refresh(){
  result=replacePixels(src,selected,unhex($('replaceTarget').value),$('keepShades').checked);
  context.putImageData(new ImageData(result,64,64),0,0);
  $('replaceCount').textContent=selected.size+' de '+counts.size+' colores seleccionados';
  $('replaceApply').disabled=!result.some((v,i)=>v!==src[i]);
 }
 function toggle(h){
  if(!buttons.has(h))return;
  if(selected.has(h))selected.delete(h);else selected.add(h);
  buttons.get(h).setAttribute('aria-pressed',String(selected.has(h)));
  refresh();
 }
 palette.replaceChildren();
 for(const [h,n] of [...counts].sort((a,b)=>b[1]-a[1])){
  const button=document.createElement('button');
  button.style.background=h;button.title=h+' · '+n+' px';
  button.setAttribute('aria-label',button.title);
  button.setAttribute('aria-pressed','false');
  button.onclick=()=>toggle(h);buttons.set(h,button);palette.append(button);
 }
 preview.onclick=e=>{
  const r=preview.getBoundingClientRect();
  const i=4*(Math.floor(64*(e.clientX-r.left)/r.width)+64*Math.floor(64*(e.clientY-r.top)/r.height));
  if(src[i+3])toggle(key(i));
 };
 $('replaceTarget').value=hex(E.col);
 $('replaceTarget').oninput=$('keepShades').onchange=refresh;
 $('replaceClear').onclick=()=>{
  selected.clear();buttons.forEach(b=>b.setAttribute('aria-pressed','false'));refresh();
 };
 $('replaceApply').onclick=()=>{
  if(S[E.k]===skin&&selected.size){
   hSnap(E.H[E.k],skin.data);skin.data.set(result);eDone();
  }
  dialog.close();
 };
 refresh();dialog.showModal();
};
$('hat').onchange=$('fitArms').onchange=update;
function merge(){
 const canFit=mdlOf(W.base)==='default'&&mdlOf(W.cloth)==='slim';
 $('fitNote').textContent=canFit?'Alex → Steve · amplía ambos brazos y mangas.':'Solo se aplica con primera skin Steve y segunda Alex.';
 $('fitArms').disabled=!canFit;
 const clothing=canFit&&$('fitArms').checked?widenArms(unpack(pack(W.cloth))):W.cloth;

 const o=new ImageData(new Uint8ClampedArray(W.base.data),64,64),D=o.data,Cl=clothing.data,B=W.base.data;
 const th=tol(),pb=P.base,pc=P.cloth,hair=document.querySelector('input[name=hair]:checked').value;
 const requested=$('stripOld').checked,strip=requested&&pb.skin.length>0;
 $('stripHint').textContent=requested&&!strip?'Selecciona tu tono de piel en el paso 2.':
  requested&&!pc.skin.length?'Solo se detectan zonas transparentes. Marca la piel de la segunda skin en el paso 5.':
  'Usa tu tono de piel donde la segunda skin deja piel al descubierto. Solo afecta a las partes reemplazadas.';
 // Preparar una copia para que ni el pelo ni la capa exterior recuperen la ropa anterior.
 const original=strip?B.slice():B;
 for(const p in R){
  if(!$('p_'+p).checked)continue;
  const remove=strip&&p!=='head';
  const exposed=i=>!Cl[i+3]||near(Cl,i,pc.skin,th);
  const paintSkin=i=>{
   if(near(B,i,pb.skin,th)||near(B,i,pb.hair,th))return;
   original.set(pb.skin[0],i);original[i+3]=255;
  };
  each(R[p].b,i=>{
   if(remove&&exposed(i)&&(B[i+3]||Cl[i+3]))paintSkin(i);
   cp(D,!Cl[i+3]||(p!=='head'&&near(Cl,i,pc.skin,th))?original:Cl,i);
  });
  if(p==='head'&&!$('hat').checked)continue;
  R[p].o.forEach((rect,j)=>{
   const [x,y]=rect,[bx,by]=R[p].b[j],offset=4*((by-y)*64+bx-x);
   each([rect],i=>{
    const base=i+offset,skinOverlay=remove&&near(Cl,i,pc.skin,th);
    if(remove&&(exposed(base)||skinOverlay)&&!near(B,i,pb.hair,th))original[i+3]=0;
    cp(D,Cl,i);
    if(skinOverlay)D.set(pb.skin[0],i);
    if($('k_'+p).checked&&original[i+3]&&!near(B,i,pb.hair,th))cp(D,original,i);
   });
  });
 }
 const same=i=>D[i]===original[i]&&D[i+1]===original[i+1]&&D[i+2]===original[i+2]&&D[i+3]===original[i+3];
 if(hair==='mine'){
  // primero se quita el cabello que trae la skin nueva (lo que no vino de tu skin)
  each(HAIR_O,i=>{if(!same(i)&&near(Cl,i,pc.hair,th))D[i+3]=0;});
  each(HAIR_B,i=>{if(!same(i)&&near(Cl,i,pc.hair,th))cp(D,original,i);});
  each(HAIR_B,i=>{if(near(B,i,pb.hair,th))cp(D,B,i);});
  each(HAIR_O,i=>{if(near(B,i,pb.hair,th))cp(D,B,i);});
 }else{
  const sk=pb.skin[0];
  each(HAIR_B,i=>{
   if(near(Cl,i,pc.hair,th))cp(D,Cl,i);
   else if(sk&&near(B,i,pb.hair,th)&&same(i)){D[i]=sk[0];D[i+1]=sk[1];D[i+2]=sk[2];D[i+3]=255;}
  });
  each(HAIR_O,i=>{
   if(near(Cl,i,pc.hair,th))cp(D,Cl,i);
   else if(same(i)&&near(B,i,pb.hair,th))D[i+3]=0; // quitar tu cabello
  });
 }
 if($('hairToggle').getAttribute('aria-pressed')==='true'){
  const mine=hair==='mine';
  const count=dyeHair(D,mine?B:Cl,mine?pb.hair:pc.hair,th,unhex($('hairTint').value));
  $('hairMessage').textContent=count?'Se conservan las luces y sombras del cabello elegido.':'Marca los tonos de cabello en el paso '+(mine?3:6)+'.';
 }
 // El gorro tiene prioridad sobre el cabello y la antigua capa exterior.
 if($('hat').checked)each(R.head.o,i=>{
  if(Cl[i+3]&&!near(Cl,i,pc.hair,th))cp(D,Cl,i);
 });
 return o;
}

function update(){
 const fusion=SEC==='fusionador',source=fusion?W.base:S[$('previewSource').value];
 $('btnDl').disabled=!source;
 if(!source){LASTOUT=null;viewer?.resetSkin();$('cOut').getContext('2d').clearRect(0,0,64,64);msg('Sube tu skin para empezar.');return;}
 const out=fusion&&W.cloth?merge():new ImageData(source.data.slice(),64,64);
 if(!fusion)applyAcc(out);
 models.set(out,mdlOf(source));draw('cOut',out);LASTOUT=out;
 msg(fusion?'Resultado de la combinación.':'');
 if(viewer&&SEC!=='editor'&&(!fusion||step===6))viewer.loadSkin($('cOut'),{model:mdlOf(source)});
}
function thumbs(){if(W.base)draw('cBase',W.base);if(W.cloth)draw('cCloth',W.cloth);}
function setSkin(k,d){
 models.set(d,mdlOf(d));S[k]=d;E.k=k;$('previewSource').value=k;E.H[k]=Hist();
 if(C.k==='dummy'&&!C.L.some(v=>v))C.k=k;
 BASEV++;renderLib();drawPalettes();cSync();bE.refresh();bE.hint();bC.refresh();eBtns();update();schedule();
}
function setupDrop(id,cb){
 const z=$(id),inp=document.createElement('input');inp.type='file';inp.accept='image/png';
 inp.onchange=()=>{
  const file=inp.files[0];inp.value='';
  if(file)loadSrc(URL.createObjectURL(file),cb);
 };
 z.onclick=()=>inp.click();
 z.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inp.click();}};
 z.ondragover=e=>{e.preventDefault();z.classList.add('over');};
 z.ondragleave=()=>z.classList.remove('over');
 z.ondrop=e=>{e.preventDefault();z.classList.remove('over');const f=e.dataTransfer.files[0];if(f)loadSrc(URL.createObjectURL(f),cb);};
}
const titles=['Selecciona tu skin','Elige los colores de tu piel','Elige los colores de tu cabello','Selecciona la segunda skin','Elige los colores de piel de la segunda skin','Elige los colores de cabello de la segunda skin','Elige qué mantener y qué reemplazar'];
function showStep(){
 const input=step===0||step===3,final=step===6,color=!input&&!final;
 F.k=step<3?'base':'cloth';F.mode=step%3===2?'hair':'skin';
 $('stripStep').hidden=step!==4;
 $('counter').textContent='Paso '+(step+1)+' de 7';$('progress').value=step+1;
 $('stepTitle').textContent=titles[step];
 $('uploadStep').hidden=!input;$('colorStep').hidden=!color;$('resultStep').hidden=!final;
 $('dropBase').hidden=step!==0;$('dropCloth').hidden=step!==3;
 $('presetSlot').hidden=step!==0;$('presetTools').hidden=step!==2;
 $('fromEditor').disabled=!S.base;
 $('uploadState').textContent=W[F.k]?'Skin cargada. Puedes continuar o cambiarla.':'Selecciona una skin para continuar.';
 $('colorNote').textContent='';$('fHint').textContent=F_HINT[F.mode];
 for(const m of ['skin','hair'])$('ch_'+m).parentElement.hidden=m!==F.mode;
 $('prevStep').hidden=!step;$('nextStep').hidden=final;
 $('nextStep').disabled=input&&!W[F.k];
 $('nextStep').textContent=step===5?'Combinar skins':'Siguiente';
 bF.show(SEC==='fusionador'&&color);fRefresh();
 if(viewer&&SEC==='fusionador')viewer.renderPaused=!final;
 if(final&&SEC==='fusionador')update();
}
function changeStep(n){
 step=n;showStep();schedule();$('counter').parentElement.scrollIntoView({block:'start'});
}
$('nextStep').onclick=()=>changeStep(step+1);
$('prevStep').onclick=()=>changeStep(step-1);
function chooseInput(k,d){
 models.set(d,mdlOf(d));
 if(k==='base')W.base=d;else{S.cloth=d;E.H.cloth=Hist();BASEV++;cSync();bC.refresh();}
 P[k]={skin:[],hair:[]};thumbs();showStep();update();schedule();
}
setupDrop('dropBase',d=>chooseInput('base',d));
setupDrop('dropCloth',d=>chooseInput('cloth',d));
$('fromEditor').onclick=()=>chooseInput(F.k,unpack(pack(S.base)));
$('saveResult').onclick=()=>$('stash').click();
function selectSkin(d,destination){
 if(S.base&&!confirm('¿Reemplazar la skin seleccionada en el editor? Guarda una copia si quieres conservarla.'))return false;
 for(const s of Object.values(ST))s.on=false;
 openCreator(false);setSkin('base',d);location.hash=destination;persist();return true;
}
$('newFusion').onclick=()=>{
 if(!confirm('¿Empezar otra fusión? Guarda o descarga el resultado actual antes de continuar si quieres conservarlo.'))return;
 hairUI(false);$('hairTint').value=$('hairTint').defaultValue;
 W.base=null;S.cloth=null;E.k='base';
 for(const k of ['base','cloth'])P[k]={skin:[],hair:[]};
 E.H.cloth=Hist();
 if(C.k==='cloth')C.k=S.base?'base':'dummy';
 cSync();bC.refresh();
 for(const id of ['cBase','cCloth']){
  const canvas=$(id);
  canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
 }
 $('fitArms').checked=false;$('hat').checked=true;
 for(const input of $$('#combine input'))input.checked=input.defaultChecked;
 $('stripOld').checked=$('stripDuringSelection').checked=false;
 $('stripHint').textContent='';
 $('tol').value=$('tol').defaultValue;
 $('tolV').textContent=tol();
 changeStep(0);update();persist();
 $('dropBase').focus({preventScroll:true});
};
$('editResult').onclick=()=>selectSkin(unpack(pack(LASTOUT)),'editor');
$('wearResult').onclick=()=>selectSkin(unpack(pack(LASTOUT)),'accesorios');
$('btnNaked').onclick=()=>{
 const t=P.base.skin[0];if(!t)return $('colorNote').textContent='Selecciona un color de piel en el paso anterior.';
 if(!confirm('¿Quitar la ropa de la primera skin del fusionador? Guarda un preset si quieres recuperar la original.'))return;
 const d=W.base.data,th=tol();
 for(const p of ['torso','arms','legs']){
  each(R[p].b,i=>{if(d[i+3]&&!near(d,i,P.base.hair,th))d.set(t,i);});
  each(R[p].o,i=>{if(!near(d,i,P.base.hair,th))d[i+3]=0;});
 }
 thumbs();fRefresh();update();$('colorNote').textContent='Ropa retirada de la primera skin.';
};
let preset=null;
const recall=document.createElement('button');
recall.textContent='Cargar preset';recall.hidden=true;$('presetSlot').append(recall);
$('btnSave').onclick=()=>{
 preset={...pack(W.base),palette:structuredClone(P.base)};
 recall.hidden=false;persist();$('colorNote').textContent='Preset actualizado.';
};
recall.onclick=()=>{
 chooseInput('base',unpack(preset));P.base=structuredClone(preset.palette);fRefresh();update();
};
$('btnDl').onclick=()=>{const a=document.createElement('a');a.href=$('cOut').toDataURL();a.download='skin_fusionada.png';a.click();};
$$('#combine input').forEach(c=>c.onchange=update);

// START
// Degradados sobre la textura. Cada movimiento reconstruye la vista previa original.
function beginGradient(state,data,start){
 const tool=state.tool;
 if(!['line','rect','circle'].includes(tool))return false;
 const original=data.slice(),colors=state.gradientColors();
 // Las dos capas de la misma pieza tienen el mismo dibujo en distintas zonas del PNG.
 // Medimos la forma en coordenadas de la base y elegimos el destino píxel a píxel.
 const box=start.outer===undefined?null:INV[start.n]?.b;
 const base=box==null?null:box&~1;
 const layer=start.layer||'auto';
 const offset=base==null?0:BOX[base+1][0]-BOX[base][0]+64*(BOX[base+1][1]-BOX[base][1]);
 const visible=base!=null&&layer==='auto'&&start.outerVisible!==false
  ?(state===C?cTex().data:original):null;
 function position(hit){
  if(base==null)return hit;
  const id=INV[hit.n]?.b;
  if(id!==base&&id!==base+1)return null;
  const n=hit.n-(id===base+1?offset:0);
  return {x:n%64,y:n>>6};
 }
 const origin=position(start);
 state.gradient=hit=>{
  const end=position(hit);if(!end)return;
  data.set(original);
  const dx=end.x-origin.x,dy=end.y-origin.y,r=Math.hypot(dx,dy);
  function pixel(x,y,t){
   if(x<0||x>=64||y<0||y>=64)return;
   let n=y*64+x;
   if(base!=null){
    if(INV[n]?.b!==base)return;
    if(layer==='outer'||(visible&&visible[(n+offset)*4+3]))n+=offset;
   }
   const at=Math.min(1,Math.max(0,t))*(colors.length-1),j=Math.min(colors.length-2,Math.floor(at));
   blendPx(data,n*4,colors[j].map((v,i)=>Math.round(v+(colors[j+1][i]-v)*(at-j))),state.op/100);
  }
  if(!r)return pixel(origin.x,origin.y,0);
  if(tool==='line'){
   const steps=Math.max(Math.abs(dx),Math.abs(dy));
   for(let i=0;i<=steps;i++)pixel(origin.x+Math.round(dx*i/steps),origin.y+Math.round(dy*i/steps),i/steps);
  }else{
   for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const a=x-origin.x,b=y-origin.y;
    if(tool==='circle'){
     const distance=Math.hypot(a,b);
     if(distance<=r)pixel(x,y,distance/r);
    }else if(a*(a-dx)<=0&&b*(b-dy)<=0)pixel(x,y,(a*dx+b*dy)/(r*r));
   }
  }
 };
 state.gradient(start);return true;
}
function syncModel(){
 const d=S[E.k];
 $('model').disabled=!d;$('model').value=mdlOf(d);
 $('adapt').disabled=!d||mdlOf(d)!=='slim';
}
$('model').onchange=()=>{
 const d=S[E.k];if(!d)return;
 hSnap(E.H[E.k],d.data);models.set(d,$('model').value);eDone();renderLib();
};
$('adapt').onclick=()=>{
 const d=S[E.k];if(!d||mdlOf(d)!=='slim')return;
 hSnap(E.H[E.k],d.data);widenArms(d);eDone();renderLib();
};
function widenArms(d){
 const src=d.data.slice();
 // Cada cara se expande por separado para conservar las costuras de ambas mangas.
 for(const [x,y] of BOX.slice(4,8)){
  function face(a,b,top,height,width){
   for(let j=top;j<top+height;j++)for(let i=0;i<4;i++){
    const index=((y+j)*64+x);
    const u=Math.floor((i+.5)*width/4);
    d.data.set(src.subarray((index+a+u)*4,(index+a+u+1)*4),(index+b+i)*4);
   }
  }
  face(4,4,0,4,3);face(7,8,0,4,3);
  face(4,4,4,12,3);face(7,8,4,12,4);face(11,12,4,12,3);
 }
 models.set(d,'default');return d;
};

let saved=[],palettes=[],active=-1;
function pickColor(state,rgb){
 state.setCol(rgb);state.addRec();
 if(!palettes[active]){
  active=palettes.findIndex(p=>p.name==='Cuentagotas');
  if(active<0)active=palettes.push({name:'Cuentagotas',colors:[]})-1;
 }
 const list=palettes[active].colors,c=hex(rgb);
 if(!list.includes(c))list.push(c);
 drawPalettes();persist();
}
function drawPalettes(){
 for(const [prefix,state] of [['e',E],['c',C]]){
  const root=$(prefix+'Pal'),q=s=>root.querySelector(s),sel=q('select'),row=q('.rec');
  sel.replaceChildren(new Option('Automática · 24 más usados','-1'));
  palettes.forEach((p,i)=>sel.add(new Option(p.name,i)));
  sel.value=active;sel.onchange=()=>{active=+sel.value;drawPalettes();};
  const current=palettes[active],source=state===E?S[E.k]:cSrc();
  const colors=current?current.colors:source?freq(source,[[0,0,64,64]]).slice(0,24).map(hex):[];
  row.replaceChildren();
  colors.forEach(color=>{
   const b=document.createElement('button');b.className='chip';b.style.background=color;b.title=color;
   b.setAttribute('aria-label',color);b.onclick=()=>{
    if(current&&root.dataset.removing==='yes'){current.colors.splice(current.colors.indexOf(color),1);drawPalettes();persist();}
    else state.setCol(unhex(color));
   };row.append(b);
  });
  const create=colors=>{
   const name=prompt('Nombre de la paleta')?.trim();if(!name)return;
   active=palettes.push({name:name.slice(0,50),colors})-1;drawPalettes();persist();
  };
  q('[data-new]').onclick=()=>create([hex(state.col)]);
  q('[data-auto]').disabled=!!current||!colors.length;
  q('[data-auto]').onclick=()=>create(colors);
  const remove=q('[data-remove]');remove.disabled=!current;
  if(!current){root.dataset.removing='no';remove.setAttribute('aria-pressed','false');remove.textContent='Borrar colores';}
  remove.onclick=()=>{const next=root.dataset.removing!=='yes';root.dataset.removing=next?'yes':'no';
   remove.setAttribute('aria-pressed',next);remove.textContent=next?'Terminar borrado':'Borrar colores';};
  q('[data-add]').disabled=q('[data-del]').disabled=!current;
  q('[data-add]').onclick=()=>{
   const c=hex(state.col);if(!current.colors.includes(c))current.colors.push(c);drawPalettes();persist();
  };
  q('[data-del]').onclick=()=>{
   if(!confirm('¿Eliminar esta paleta?'))return;
   palettes.splice(active,1);active=-1;drawPalettes();persist();
  };
  root.ontoggle=()=>{if(root.open)drawPalettes();};
 }
}

const encode=data=>btoa(String.fromCharCode(...data));
function decode(s){
 if(typeof s!=='string'||s.length!==21848)throw Error();
 const bytes=atob(s);if(bytes.length!==16384)throw Error();
 return Uint8ClampedArray.from(bytes,c=>c.charCodeAt(0));
}
const pack=(d,model=mdlOf(d))=>d?{model,data:encode(d.data)}:null;
function unpack(item){
 if(!item)return null;
 const d=new ImageData(decode(item.data),64,64);models.set(d,item.model);return d;
}
$('stash').onclick=()=>{
 const editing=SEC==='editor',d=editing?S[E.k]:SEC==='fusionador'&&step<6?W[F.k]:LASTOUT;
 if(!d)return alert('Primero abre una skin.');
 const name=prompt(editing?'Guardar la skin del editor':'Guardar skin','Skin '+(saved.length+1))?.trim();
 if(!name)return;
 saved.push({...pack(d),name:name.slice(0,60)});
 persist();
};
let bigViewer=null,selected=0,choosing=false,cardFrame=0;
function selectCard(i){
 selected=i;
 const item=saved[i],d=unpack(item);
 $('chosenName').textContent=item.name;
 $('items').querySelectorAll('button').forEach((b,j)=>{b.classList.toggle('sel',j===i);b.setAttribute('aria-pressed',j===i);});
 try{
  if(!bigViewer)bigViewer=new skinview3d.SkinViewer({canvas:$('largeSkin'),width:360,height:440});
  bigViewer.renderPaused=false;bigViewer.loadSkin(canvasOf(d),{model:item.model});
  applyPose(bigViewer,galleryPose.value);frameView(bigViewer,PARTS,-.35,.12);
  $('largeSkin').hidden=false;$('flatSkin').hidden=true;
 }catch{
  $('largeSkin').hidden=true;$('flatSkin').hidden=false;$('flatSkin').src=canvasOf(d).toDataURL();
 }
}
function gallery(use=false){
 choosing=use;cancelAnimationFrame(cardFrame);
 const row=$('items');row.replaceChildren();
 $('chosen').hidden=!saved.length;$('useSaved').hidden=!use;
 if(!$('shelf').open)$('shelf').showModal();
 if(!saved.length){row.textContent='Usa «Guardar skin» para guardar tu primera versión.';if(bigViewer)bigViewer.renderPaused=true;return;}
 const images=saved.map((item,i)=>{
  const b=document.createElement('button');b.className='wc';
  b.innerHTML='<span class="th"><img alt=""></span><span class="wn"><span class="cn"></span></span>';
  b.querySelector('.cn').textContent=item.name;b.title=item.name;b.onclick=()=>selectCard(i);
  row.append(b);return b.querySelector('img');
 });
 selectCard(Math.min(selected,saved.length-1));
 let n=0;
 function next(){
  const d=unpack(saved[n]);
  images[n].src=renderThumb(null,null,d,galleryPose.value)||canvasOf(d).toDataURL();
  if(++n<images.length)cardFrame=requestAnimationFrame(next);
 }
 next();
}
$('shelf').onclose=()=>{cancelAnimationFrame(cardFrame);if(bigViewer)bigViewer.renderPaused=true;};
$('gallery').onclick=()=>gallery();
$('fromGallery').onclick=()=>gallery(true);
$('useSaved').onclick=()=>{chooseInput(F.k,unpack(saved[selected]));$('shelf').close();};
$('editSaved').onclick=()=>{if(selectSkin(unpack(saved[selected]),'editor'))$('shelf').close();};
$('downloadSaved').onclick=()=>{
 const item=saved[selected],a=document.createElement('a');
 a.href=canvasOf(unpack(item)).toDataURL();a.download=item.name+'.png';a.click();
};
$('deleteSaved').onclick=()=>{
 if(!confirm('¿Eliminar esta skin guardada?'))return;
 saved.splice(selected,1);gallery(choosing);persist();
};
$$('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
function touchMode(){document.body.classList.toggle('touch',$('touch').checked);}
$('touch').checked=matchMedia('(pointer:coarse)').matches;
$('touch').onchange=touchMode;

const KEY='htz.workspace.1';
// Mantener el orden del formato de transferencia anterior, aunque cambie el DOM.
const controls=()=>[$('touch'),...$$('#combine input'),$('tol'),$('eEnd'),$('cEnd'),$('cDim')];
const checked=c=>['checkbox','radio'].includes(c.type);
function snapshot(){
 return {version:1,fitArms:$('fitArms').checked,hat:$('hat').checked,maskOuter:$('maskOuter').checked,hairEnabled:$('hairToggle').getAttribute('aria-pressed')==='true',hairTint:$('hairTint').value,stripOld:$('stripOld').checked,preset,first:pack(W.base),step,stops:[E.stops,C.stops],base:pack(S.base),cloth:pack(S.cloth),saved,palettes,active,P,
  editor:E.k,preview:$('previewSource').value,colors:[E.col,C.col],settings:controls().map(c=>checked(c)?c.checked:c.value),
  draft:encode(C.L),source:C.k,name:$('accName').value,category:$('accCat').value,view:C.view,
  lib:LIB,state:ST};
}
let timer,previous='',ready=false;
function persist(){
 if(!ready)return;
 clearTimeout(timer);
 try{
  const json=JSON.stringify(snapshot());
  if(previous!==json)localStorage.setItem(KEY,json);
  previous=json;$('status').textContent='Guardado en este navegador';
 }catch{$('status').textContent='Sin guardar · copia tu progreso antes de salir';}
}
function schedule(){clearTimeout(timer);timer=setTimeout(persist,180);}
for(const event of ['change','input','click','pointerup','pointercancel','keyup'])document.addEventListener(event,schedule,true);
addEventListener('pagehide',persist);
document.addEventListener('visibilitychange',()=>{if(document.hidden)persist();});
function validate(w){
 const check=ok=>{if(!ok)throw Error();};
 const array=Array.isArray,str=v=>typeof v==='string',rgb=c=>array(c)&&c.length===3&&c.every(n=>Number.isInteger(n)&&n>=0&&n<=255);
 const id=v=>/^[a-zA-Z0-9_-]+$/.test(v)&&!(v in Object.prototype);
 const view=v=>!v||(str(v.a)&&str(v.h)&&Object.hasOwn(ANG,v.a)&&Object.hasOwn(ALT,v.h));
 check(w.version===1&&['base','cloth'].includes(w.editor)&&['base','cloth','dummy'].includes(w.source));
 check(array(w.saved)&&array(w.palettes)&&array(w.lib)&&array(w.settings)&&w.settings.length===controls().length);
 if(w.preset)for(const t of ['skin','hair'])check(w.preset.palette[t].every(rgb));
 controls().forEach((c,i)=>check(checked(c)?typeof w.settings[i]==='boolean':str(w.settings[i])));
 check(controls().filter((c,i)=>c.name==="hair"&&w.settings[i]).length===1);
 for(const item of [w.first,w.base,w.cloth,w.preset,...w.saved])if(item){check(['slim','default'].includes(item.model));decode(item.data);}
 check(w.saved.every(s=>str(s.name))&&w.colors.length===2&&w.colors.every(rgb));
 check(w.palettes.every(p=>str(p.name)&&p.colors.every(c=>str(c)&&/^#[0-9a-f]{6}$/i.test(c)))&&Number.isInteger(w.active)&&w.active>=-1&&w.active<w.palettes.length);
 for(const k of ['base','cloth'])for(const t of ['skin','hair'])check(w.P[k][t].every(rgb));
 check(str(w.name)&&str(w.category)&&w.view&&view(w.view));decode(w.draft);
 check(w.state&&typeof w.state==='object'&&!array(w.state));
 for(const [k,s] of Object.entries(w.state))check(id(k)&&Number.isSafeInteger(s.du)&&Number.isSafeInteger(s.dv)&&view(s.view));
 for(const a of w.lib){
  check(!a.shared&&str(a.id)&&id(a.id)&&str(a.name)&&view(a.view)&&(!a.cat||Object.hasOwn(CATN,a.cat)));
  check(a.px.every(p=>array(p)&&p.length===7&&p.every(Number.isSafeInteger)&&p[0]>=0&&p[0]<12));
 }
 return w;
}
function hydrate(w){
 $('fitArms').checked=w.fitArms===true;$('hat').checked=w.hat!==false;$('maskOuter').checked=w.maskOuter===true;
 hairUI(w.hairEnabled===true);
 $('hairTint').value=/^#[0-9a-f]{6}$/i.test(w.hairTint)?w.hairTint:'#d63a3a';
 $('stripOld').checked=$('stripDuringSelection').checked=w.stripOld===true;
 BASEV++;
 preset=w.preset||null;recall.hidden=!preset;
 W.base=unpack('first' in w?w.first:w.base);S.cloth=unpack(w.cloth);
 $('previewSource').value=w.preview==='cloth'&&w.cloth?'cloth':'base';
 S.base=unpack(w.base);E.k=w.editor==='cloth'&&w.cloth?'cloth':'base';
 step=Number.isInteger(w.step)&&w.step>=0&&w.step<=6?w.step:0;
 if(!W.base)step=0;else if(!W.cloth&&step>3)step=3;
 P.base=w.P.base;P.cloth=w.P.cloth;
 saved=w.saved;palettes=w.palettes;active=w.active;LIB=w.lib;ST=w.state;
 C.L.set(decode(w.draft));C.k=w.source;C.view=w.view;
 $('accName').value=w.name;$('accCat').value=w.category;
 E.setCol(w.colors[0]);C.setCol(w.colors[1]);
 controls().forEach((c,i)=>c[checked(c)?'checked':'value']=w.settings[i]);
 $('tolV').textContent=tol();
 [E,C].forEach((state,i)=>{const list=w.stops?.[i];if(Array.isArray(list)&&list.every(c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c)))state.stops=list;state.drawStops();});
 thumbs();update();eBtns();cBtns();cViewUI();
}
$('transfer').onclick=()=>{$('code').value='';$('notice').textContent='';$('backup').showModal();};
$('copy').onclick=async()=>{
 const data=new TextEncoder().encode(JSON.stringify(snapshot()));
 const blob=new Blob([data]);
 const compressed=typeof CompressionStream!=='undefined';
 const payload=compressed?await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob():blob;
 const reader=new FileReader();
 reader.onload=async()=>{
  const code=(compressed?'HTZ1Z.':'HTZ1B.')+reader.result.split(',')[1];
  $('code').value=code;$('code').select();
  try{await navigator.clipboard.writeText(code);$('notice').textContent='Código copiado.';}
  catch{$('notice').textContent='Copia el texto seleccionado.';}
 };
 reader.readAsDataURL(payload);
};
$('restore').onclick=async()=>{
 try{
  const code=$('code').value.trim();
  if(!/^HTZ1[ZB]\./.test(code)||code.length>16000000)throw Error();
  const raw=Uint8Array.from(atob(code.slice(6)),c=>c.charCodeAt(0));
  let stream=new Blob([raw]).stream();
  if(code[4]==='Z')stream=stream.pipeThrough(new DecompressionStream('gzip'));
  const reader=stream.getReader(),chunks=[];let size=0;
  while(true){
   const {done,value}=await reader.read();if(done)break;
   if((size+=value.length)>12000000){await reader.cancel();throw Error();}
   chunks.push(value);
  }
  const w=validate(JSON.parse(await new Blob(chunks).text()));
  if(!confirm('Esto reemplazará tu progreso local. ¿Importar la copia?'))return;
  localStorage.setItem(KEY,JSON.stringify(w));ready=false;location.reload();
 }catch(e){$('notice').textContent=e.name==='QuotaExceededError'?'Espacio insuficiente.':'Código inválido o incompatible.';}
};
$('settings').onclick=()=>{$('offline').hidden=!!sb;$('account').showModal();};
const mainPose=poseSelector(document.querySelector('#stageBox .vbar'),()=>viewer,()=>{BASEV++;renderLib();});
const galleryPose=poseSelector($('chosen'),()=>bigViewer,()=>gallery(choosing));
$('chosenName').after(galleryPose.parentElement);

// Importación pública de texturas. Ningún dato de sesión se envía con la consulta.
let targetArea='',foundSkin=null,lookupController=null,nickViewer=null;
function lookup(area){
 targetArea=area;$('where').hidden=area==='F';
 $('nickTarget').value=area==='F'?F.k:area==='C'&&C.k==='cloth'?'cloth':'base';
 $('nickMsg').textContent='';$('nickResult').hidden=true;foundSkin=null;
 $('lookup').showModal();$('nick').focus();
}
for(const area of ['F','A','C','E'])$('nick'+area).onclick=()=>lookup(area);
$('lookup').onclose=()=>{lookupController?.abort();if(nickViewer)nickViewer.renderPaused=true;};
$('nick').oninput=()=>{lookupController?.abort();foundSkin=null;$('nickResult').hidden=true;$('nickMsg').textContent='';};
$('nickForm').onsubmit=async e=>{
 e.preventDefault();
 const name=$('nick').value.trim();if(!/^[a-zA-Z0-9_]{1,16}$/.test(name))return;
 lookupController?.abort();
 const controller=lookupController=new AbortController();
 $('nickResult').hidden=true;$('nickMsg').textContent='Buscando a '+name+'…';
 for(const host of ['mc-heads.net','minotar.net']){
  const attempt=new AbortController(),cancel=()=>attempt.abort();
  controller.signal.addEventListener('abort',cancel,{once:true});
  const timeout=setTimeout(cancel,9000);
  try{
   const res=await fetch('https://'+host+'/skin/'+name,{signal:attempt.signal,credentials:'omit',referrerPolicy:'no-referrer'});
   if(!res.ok||res.headers.get('x-account-valid')==='false')continue;
   const blob=await res.blob();if(blob.size>1000000)continue;
   const image=await createImageBitmap(blob);
   if(controller.signal.aborted){image.close();return;}
   const d=toImageData(image);image.close();if(!d)continue;
   foundSkin=d;$('nickMsg').textContent=name+' · '+(mdlOf(d)==='slim'?'Alex':'Steve');
   $('nickResult').hidden=false;
   try{
    if(!nickViewer)nickViewer=new skinview3d.SkinViewer({canvas:$('nickCanvas'),width:240,height:265});
    nickViewer.renderPaused=false;nickViewer.loadSkin(canvasOf(d),{model:mdlOf(d)});applyPose(nickViewer,nickPose.value);
   }catch{
    $('nickCanvas').width=$('nickCanvas').height=64;draw('nickCanvas',d);
   }
   return;
  }catch{if(controller.signal.aborted)return;}
  finally{clearTimeout(timeout);controller.signal.removeEventListener('abort',cancel);}
 }
 $('nickMsg').textContent='No se pudo cargar la skin. Revisa el nick o usa un PNG.';
};
const nickPose=poseSelector($('nickResult'),()=>nickViewer);
$('useNick').onclick=()=>{
 if(!foundSkin)return;
 const k=$('nickTarget').value;
 if(targetArea==='F')chooseInput(k,foundSkin);
 else{
  if(S[k]&&!confirm('¿Reemplazar la skin de este espacio?'))return;
  if(k==='cloth')chooseInput(k,foundSkin);else setSkin(k,foundSkin);
  if(targetArea==='E'){E.k=k;drawPalettes();eBtns();bE.refresh();bE.hint();}
  if(targetArea==='C'){C.k=k;cSync();bC.refresh();drawPalettes();}
  if(targetArea==='A'){$('previewSource').value=k;changeSource();}
 }
 $('lookup').close();schedule();
};

function updateColors(){
 const data=S[E.k].data,d=new ImageData(data.slice(),64,64);
 const angle=+$('tone').value*Math.PI/180,sat=1+Number($('sat').value)/100,contrast=1+Number($('contrast').value)/100;
 for(const id of ['tone','sat','contrast'])$(id+'Value').textContent=$(id).value+(id==='tone'?'°':'%');
 // Rotación alrededor del eje neutro y ajuste de saturación a luminancia constante.
 const cos=Math.cos(angle),sin=Math.sin(angle)/Math.sqrt(3);
 for(let i=0;i<data.length;i+=4){
  if(!data[i+3])continue;
  const rgb=[data[i],data[i+1],data[i+2]],mean=(rgb[0]+rgb[1]+rgb[2])/3;
  const rot=rgb.map((v,k)=>mean+(v-mean)*cos+(rgb[(k+2)%3]-rgb[(k+1)%3])*sin);
  const l=.2126*rot[0]+.7152*rot[1]+.0722*rot[2];
  for(let k=0;k<3;k++)d.data[i+k]=128+(l+(rot[k]-l)*sat-128)*contrast;
 }
 draw('adjustCanvas',d);return d;
}
for(const [id,title,max] of [['tone','Tono',180],['sat','Saturación',100],['contrast','Contraste',100]]){
 const label=document.createElement('label');label.innerHTML=title+' <output id="'+id+'Value"></output><input type="range" min="-'+max+'" max="'+max+'" id="'+id+'" value="0">';
 $('sliders').append(label);$(id).oninput=updateColors;
}
$('zero').onclick=()=>{$$('#sliders input').forEach(r=>r.value=0);updateColors();};
$('adjust').onclick=()=>{if(!S[E.k])return;$('zero').click();$('adjustments').showModal();};
$('commitColor').onclick=()=>{
 const d=S[E.k],out=updateColors();hSnap(E.H[E.k],d.data);d.data.set(out.data);$('adjustments').close();eDone();
};
function changeSource(){
 BASEV++;renderLib();update();
}
$('previewSource').onchange=changeSource;
$('editSource').onchange=()=>{
 E.k=$('editSource').value;eBtns();drawPalettes();bE.refresh();bE.hint();
};

// Distribución de controles: cada herramienta se puede arrastrar entre las dos barras.
function editorLayout(){
 const area=document.querySelector('#sec-editor .edbody'),center=area.firstElementChild,old=area.lastElementChild;
 const left=document.createElement('aside'),right=document.createElement('aside');
 left.className=right.className='dock';left.id='dockLeft';right.id='dockRight';
 area.prepend(left);area.append(right);center.className='workSurface';
 const fields=[...old.querySelectorAll(':scope > fieldset')];
 const controls=[];
 function dock(el,where){
  el.dataset.dock=controls.length;controls.push(el);where.append(el);
 }
 for(const label of old.querySelectorAll('.tools label'))dock(label,left);
 dock($('eGradient'),left);
 dock(fields[3],left);dock(fields[4],left);
 for(const b of ['eOpen','nickE','eDl','edClose'])dock($(b),left);
 dock($('editSource'),left);
 dock($('eCol').parentElement,right);dock($('eReplace'),right);dock($('adjust'),right);
 dock($('eRec'),right);dock($('ePal'),right);
 const bench=$('benchE');
 dock(bench.querySelector('.parts'),right);
 dock($('model').parentElement,right);dock($('adapt'),right);
 dock($('eHint'),right);
 old.remove();center.lastElementChild.remove();
 const nav=bench.querySelector('.navtools');
 for(const b of [...nav.children])b.dataset.dock=controls.push(b)-1;
 const rows=[left,right,nav];
 // Mantener visibles los controles habituales. Las paletas extensas conservan su propio desplazamiento.
 let resizeFrame=0;
 function fit(){
  cancelAnimationFrame(resizeFrame);
  resizeFrame=requestAnimationFrame(()=>{
   if(!area.clientHeight)return;
   for(const rail of [left,right]){
    rail.style.zoom='1';
    for(const z of [.95,.9,.85,.8,.75]){
     if(rail.scrollHeight<=rail.clientHeight+1)break;
     rail.style.zoom=String(z);
    }
   }
  });
 }
 new ResizeObserver(fit).observe(area);
 for(const r of rows)new MutationObserver(fit).observe(r,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open']});
 fit();
 const help=document.createElement('small');help.className='layoutHelp';help.hidden=true;
 help.textContent='Arrastra cada control a otra posición o barra. Pulsa Listo para terminar.';
 $('layoutEdit').parentElement.after(help);
 const getOrder=()=>rows.map(r=>[...r.children].map(el=>Number(el.dataset.dock)));
 const defaults=getOrder(),key='htz.layout.v7';
 function restore(order){
  if(!Array.isArray(order)||order.length!==3||!order.every(Array.isArray))return;
  const flat=order.flat();
  if(flat.length!==controls.length||new Set(flat).size!==flat.length||!flat.every(i=>Number.isInteger(i)&&controls[i]))return;
  order.forEach((ids,i)=>ids.forEach(id=>rows[i].append(controls[id])));
 }
 try{restore(JSON.parse(localStorage.getItem(key)));}catch{}
 function save(){try{localStorage.setItem(key,JSON.stringify(getOrder()));}catch{$('status').textContent='No se pudo guardar la distribución.';}}
 let editing=false,drag=null;
 $('layoutEdit').onclick=()=>{
  editing=!editing;help.hidden=!editing;area.classList.toggle('arrange',editing);
  $('layoutReset').hidden=!editing;$('layoutEdit').textContent=editing?'Listo':'Editar botones';
  if(!editing)save();
 };
 $('layoutReset').onclick=()=>{restore(defaults);save();};
 area.addEventListener('click',e=>{if(editing&&e.target.closest('[data-dock]')){e.preventDefault();e.stopImmediatePropagation();}},true);
 area.addEventListener('pointerdown',e=>{
  const item=e.target.closest('[data-dock]');
  if(!editing||!item||e.button!==0)return;
  e.preventDefault();e.stopPropagation();drag=item;item.classList.add('dragging');area.setPointerCapture(e.pointerId);
 },true);
 function destination(e){
  const hit=document.elementFromPoint(e.clientX,e.clientY);
  const r=hit?.closest('.dock,.navtools');
  if(!rows.includes(r)||r===nav&&drag.tagName!=='BUTTON')return null;
  return {r,item:hit.closest('[data-dock]')};
 }
 area.addEventListener('pointermove',e=>{
  if(!drag)return;
  const dest=destination(e);
  for(const r of rows)r.classList.toggle('target',r===dest?.r);
 });
 function stop(){drag?.classList.remove('dragging');drag=null;rows.forEach(r=>r.classList.remove('target'));}
 area.addEventListener('pointerup',e=>{
  if(!drag)return;
  const d=destination(e);
  if(d&&d.item!==drag&&!drag.contains(d.r)){
   const rect=d.item?.getBoundingClientRect();
   const after=rect&&(d.r===nav?e.clientX>rect.left+rect.width/2:e.clientY>rect.top+rect.height/2);
   d.r.insertBefore(drag,after?d.item.nextSibling:d.item);save();
  }
  stop();
 });
 area.addEventListener('pointercancel',stop);
}
editorLayout();

let restored=false;
try{
 const raw=localStorage.getItem(KEY);
 if(raw){hydrate(validate(JSON.parse(raw)));restored=true;$('status').textContent='Progreso recuperado';}
}catch{$('status').textContent='No se pudo abrir el progreso local.';}
touchMode();drawPalettes();route();renderChips();cSync();ready=true;
if(!restored)try{const s=localStorage.getItem('miSkin');if(s)loadSrc(s,d=>{W.base=d;thumbs();showStep();setSkin('base',d);const p=localStorage.getItem('miPal');if(p)P.base=JSON.parse(p);preset={...pack(d),palette:structuredClone(P.base)};recall.hidden=false;fRefresh();update();msg('Cargué tu preset guardado.');});}catch(e){}

renderAuth();loadShared();initAuth();
