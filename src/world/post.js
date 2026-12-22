// The lens: HDR scene -> depth of field -> bloom -> one final pass (speed blur, water on the glass, tone map, grade, grain).
import * as THREE from 'three';
import { U } from './air.js';
import { NOISE } from './glsl.js';

const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';

export function createPost(renderer, q) {
  const scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.samples });
  if (q.ao || q.dof) { scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); scene.depthTexture.minFilter = scene.depthTexture.magFilter = THREE.NearestFilter; }
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const mesh = new THREE.Mesh(tri); mesh.frustumCulled = false; const stage = new THREE.Scene(); stage.add(mesh);
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const draw = (m, t) => { mesh.material = m; renderer.setRenderTarget(t); renderer.render(stage, cam); };

  const LEVELS = q.bloom, mips = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  const down = pass(/* glsl */`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float first;
    vec3 s(vec2 o){ return min(texture2D(t,v+o*px).rgb,vec3(40.)); }
    vec3 k(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))*first); }
    void main(){ // 13-tap downsample (Jimenez), weighted on the first level so single bright pixels do not flicker
      vec3 a=k(s(vec2(-2,2))),b=k(s(vec2(0,2))),c=k(s(vec2(2,2))),d=k(s(vec2(-2,0))),e=k(s(vec2(0))),f=k(s(vec2(2,0))),g=k(s(vec2(-2,-2))),h=k(s(vec2(0,-2))),i=k(s(vec2(2,-2))),j=k(s(vec2(-1,1))),l=k(s(vec2(1,1))),m=k(s(vec2(-1,-1))),n=k(s(vec2(1,-1)));
      vec3 o=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+l+m+n)*.125;
      if(first>.5){ o=o/max(1.-max(o.r,max(o.g,o.b)),.02); float y=max(o.r,max(o.g,o.b)); o*=smoothstep(.75,2.2,y); }
      gl_FragColor=vec4(o,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
  const up = pass(/* glsl */`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float k;
    void main(){ vec3 o=texture2D(t,v).rgb*4.; o+=texture2D(t,v+px*vec2(-1,-1)).rgb+texture2D(t,v+px*vec2(1,-1)).rgb+texture2D(t,v+px*vec2(-1,1)).rgb+texture2D(t,v+px*vec2(1,1)).rgb; o+=2.*(texture2D(t,v+px*vec2(0,-1)).rgb+texture2D(t,v+px*vec2(0,1)).rgb+texture2D(t,v+px*vec2(-1,0)).rgb+texture2D(t,v+px*vec2(1,0)).rgb); gl_FragColor=vec4(o/16.*k,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
  up.blending = THREE.CustomBlending; up.blendSrc = up.blendDst = THREE.OneFactor; up.blendEquation = THREE.AddEquation; up.transparent = true;

  // Depth of field: what is nearer or farther than the subject melts into discs of light, as through a real lens.
  // One pass at half size (after Dennis Gustafsson, "Bokeh depth of field in a single pass", 2018).
  const DOF = { tScene: { value: null }, tDepth: { value: scene.depthTexture ?? null }, uNF: { value: new THREE.Vector2(1, 100) }, uFocus: { value: new THREE.Vector3(10, 0, 10) }, px: { value: new THREE.Vector2() }, uMax: { value: 11 } };
  const dofRT = q.dof ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }) : null;
  // Sharp from uFocus.x to uFocus.z metres; uFocus.y is the aperture.
  const COC = 'uniform sampler2D tDepth; uniform vec2 uNF; uniform vec3 uFocus; float lz(vec2 p){ float d=texture2D(tDepth,p).r; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); } float coc(float z){ return clamp(z<uFocus.x?(1./uFocus.x-1./z)*uFocus.y:max(1./uFocus.z-1./z,0.)*uFocus.y,-1.,1.); }';
  const dof = q.dof ? pass(/* glsl */`varying vec2 v; uniform sampler2D tScene; uniform vec2 px; uniform float uMax; ${COC}
    vec3 tap(vec2 p){ return min(texture2D(tScene,p).rgb,vec3(30.)); }
    void main(){
      float z0=lz(v), s0=abs(coc(z0))*uMax; vec3 c=tap(v); float n=1.;
      if(s0<.35){ gl_FragColor=vec4(c,1.); return; }
      float r=.6;
      for(int i=0;i<160;i++){ if(r>=uMax) break;
        float a=float(i)*2.39996323; vec2 p=v+vec2(cos(a),sin(a))*px*r;
        float z=lz(p), s=abs(coc(z))*uMax; if(z>z0) s=min(s,s0*2.); // what is behind may not spill over what is in front
        float m=smoothstep(r-.5,r+.5,s); c+=mix(c/n,tap(p),m); n+=1.; r+=.85/r; }
      gl_FragColor=vec4(c/n,1.); }`, DOF) : null;

  const G = {
    tScene: { value: null }, tBloom: { value: null }, tAO: { value: null }, tDof: { value: dofRT?.texture ?? null }, uDof: { value: 0 }, tDepth: DOF.tDepth, uNF: DOF.uNF, uFocus: DOF.uFocus, uAO: { value: q.ao ? 1 : 0 }, uSmooth: { value: q.samples ? 1 : 0 }, uRes: { value: new THREE.Vector2() }, uTime: U.uTime, uRain: U.uRain, uNight: U.uNight, uScan: U.uScan,
    uExposure: { value: 1 }, uBloom: { value: 0.075 }, uSpeed: { value: 0 }, uLens: { value: 0 }, uSunUv: { value: new THREE.Vector3(0, 0, 0) }, uFade: { value: 0 }, uShade: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  const final = pass(/* glsl */`
    ${NOISE}
    varying vec2 v; uniform sampler2D tScene,tBloom,tAO,tDof; uniform float uDof; ${COC} uniform vec2 uRes; uniform float uAO,uSmooth; uniform float uTime,uRain,uNight,uExposure,uBloom,uSpeed,uLens,uFade; uniform vec3 uSunUv; uniform vec4 uScan,uShade;
    // ACES fitted (Stephen Hill)
    vec3 aces(vec3 c){ const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c=a*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081); return clamp(b*c,0.,1.); }
    // Water on the lens: small resting beads, and a few drops that run.
    vec3 drops(vec2 uv){ float a=uRes.x/uRes.y; vec2 n=vec2(0.); float wet=0.;
      vec2 g=uv*vec2(a,1.)*15.; vec2 id=floor(g); vec2 f=fract(g)-.5; float h=h21(id); vec2 o=(vec2(h21(id+3.1),h21(id+7.7))-.5)*.7; float life=fract(h*7.+uTime*.07); float r=.05+.09*h; float d=length((f-o)*vec2(1.,.85)); float drop=smoothstep(r,r*.2,d)*smoothstep(0.,.06,life)*smoothstep(1.,.5,life)*step(.66,h); n+=(f-o)*drop*1.5; wet+=drop;
      vec2 c=uv*vec2(a*9.,1.8); float col=floor(c.x); float sp=.16+.3*h11(col+3.); c.y+=uTime*sp+h11(col)*10.; float row=floor(c.y); vec2 cf=vec2(fract(c.x)-.5,fract(c.y)-.5); float h2=h21(vec2(col,row)+11.); vec2 pp=vec2((h2-.5)*.5+sin(c.y*7.)*.05,-.1); vec2 dd=(cf-pp)*vec2(1.,2.2); float run=smoothstep(.11,.02,length(dd))*step(.80,h2); n+=dd*run*2.; wet+=run;
      float tail=smoothstep(.03,.0,abs(cf.x-pp.x))*smoothstep(-.1,.45,cf.y)*smoothstep(.5,.2,cf.y)*step(.80,h2); n.x+=(cf.x-pp.x)*tail*1.4; wet+=tail*.2;
      return vec3(n,wet); }
    // Edges. Multisampling averages light before the lens does, so a bright sign against a dark street still
    // comes out jagged; this looks along the edge and averages what the eye will actually see. (FXAA, after Lottes.)
    vec3 tapped(vec2 p){ vec3 c=texture2D(tScene,p).rgb; return c/(1.+max(c.r,max(c.g,c.b))); }
    vec3 smoothed(vec2 p){ vec2 px=1./uRes; vec3 k=vec3(.3,.59,.11); vec3 m=tapped(p); float lm=dot(m,k),nw=dot(tapped(p+px*vec2(-1,1)),k),ne=dot(tapped(p+px),k),sw=dot(tapped(p-px),k),se=dot(tapped(p+px*vec2(1,-1)),k);
      float lo=min(lm,min(min(nw,ne),min(sw,se))),hi=max(lm,max(max(nw,ne),max(sw,se))); vec3 o=m;
      if(hi-lo>max(.025,hi*.10)){ vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float cut=max((nw+ne+sw+se)*.03125,.0078); d=clamp(d/(min(abs(d.x),abs(d.y))+cut),-8.,8.)*px; vec3 a=.5*(tapped(p-d*.16667)+tapped(p+d*.16667)); vec3 b=a*.5+.25*(tapped(p-d*.5)+tapped(p+d*.5)); float lb=dot(b,k); o=(lb<lo||lb>hi)?a:b; }
      return o/max(1.-max(o.r,max(o.g,o.b)),.01); }
    void main(){
      vec2 uv=v; vec2 cc=uv-.5; float r2=dot(cc,cc);
      vec3 dr=uLens>.01?drops(uv)*uLens:vec3(0.);
      vec2 base=uv-dr.xy*.05;
      // Speed: a few taps towards the middle, stronger at the edges.
      vec3 col; float ca=.0011*(1.+uSpeed*2.)*smoothstep(.02,.35,r2);
      float sb=uSpeed*.045*smoothstep(.03,.42,r2); float j=h21(gl_FragCoord.xy+fract(uTime)*61.);
      if(sb>.0006){ col=vec3(0.); for(int i=0;i<6;i++){ float k=(float(i)+j)/6.; col+=texture2D(tScene,base-cc*sb*k).rgb; } col/=6.; }
      else if(uSmooth>.5){ col=smoothed(base); col.r=mix(col.r,texture2D(tScene,base-cc*ca).r,.5); col.b=mix(col.b,texture2D(tScene,base+cc*ca).b,.5); }
      else { col=vec3(texture2D(tScene,base-cc*ca).r,texture2D(tScene,base).g,texture2D(tScene,base+cc*ca).b); }
      if(uDof>.5){ float k=smoothstep(.04,.2,abs(coc(lz(base)))); if(k>0.) col=mix(col,texture2D(tDof,base).rgb,k); }
      if(uAO>.5){ float ao=texture2D(tAO,base).r; float y0=dot(col,vec3(.3,.6,.1)); col*=mix(ao,1.,smoothstep(.5,2.5,y0)); }
      vec3 bl=texture2D(tBloom,base).rgb;
      col+=bl*uBloom; 
      // Sun flare: a thin anamorphic streak and a soft ghost when the sun is in view.
      if(uSunUv.z>.01){ vec2 sd=uv-uSunUv.xy; sd.x*=uRes.x/uRes.y; float st=exp(-abs(sd.y)*210.)*exp(-abs(sd.x)*2.6); col+=vec3(1.,.5,.25)*st*.22*uSunUv.z; vec2 gp=uv-(1.-uSunUv.xy); gp.x*=uRes.x/uRes.y; col+=vec3(.5,.25,.12)*smoothstep(.09,.085,length(gp))*smoothstep(.0,.085,length(gp))*.035*uSunUv.z; col+=vec3(1.,.42,.18)*exp(-dot(sd,sd)*10.)*.09*uSunUv.z; }
      // Shafts of light: the bright sky, smeared away from the sun, cut by whatever stands in front of it.
      if(uSunUv.z>.01){ vec3 sh=vec3(0.); vec2 to=uSunUv.xy-uv; float k0=1.; for(int i=0;i<14;i++){ float k=(float(i)+j)/14.; sh+=texture2D(tBloom,uv+to*k*.9).rgb*(1.-k); } sh/=14.; float near_=smoothstep(1.1,.0,length(to*vec2(uRes.x/uRes.y,1.))); col+=min(sh,vec3(1.5))*vec3(1.,.72,.45)*near_*uSunUv.z*.085; }
      col*=uExposure;
      col=aces(col*1.22);
      // Grade: teal in the shadows, warmth in the highlights, a touch of contrast and colour.
      float y=dot(col,vec3(.2126,.7152,.0722));
      col=mix(col,col*mix(vec3(.90,1.0,1.09),vec3(1.06,1.0,.93),smoothstep(.05,.75,y)),.65);
      col=mix(vec3(y),col,1.10);
      col=mix(col,col*col*(3.-2.*col),.16);
      // Shade a side of the frame so text can sit on it: x left, y right, z top, w bottom.
      float sh=uShade.x*smoothstep(.62,.0,uv.x)+uShade.y*smoothstep(.42,.86,uv.x)+uShade.z*smoothstep(.45,1.,uv.y)+uShade.w*smoothstep(.5,.0,uv.y);
      col*=1.-clamp(sh,0.,.9);
      col*=1.-smoothstep(.16,.72,r2)*.55;
      col=pow(max(col,0.),vec3(1./2.2));
      col+=(h21(gl_FragCoord.xy+fract(uTime*7.)*93.)-.5)*.02;
      col*=1.-uFade;
      gl_FragColor=vec4(col,1.);
    }`, G);

  // Contact shadows (scalable ambient obscurance, after McGuire et al. 2012), at half size, then a depth-aware blur.
  let ao = null;
  if (q.ao) {
    const a = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), b = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const u = { tDepth: { value: scene.depthTexture }, uProj: { value: new THREE.Vector4() }, uNF: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() } };
    const Z = 'uniform sampler2D tDepth; uniform vec2 uNF; float lz(vec2 p){ float d=texture2D(tDepth,p).r; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }';
    const gen = pass(`${NOISE}${Z} varying vec2 v; uniform vec4 uProj; uniform vec2 px;
      vec3 vp(vec2 p){ float z=lz(p); return vec3((p*2.-1.)*uProj.xy*z,-z); }
      void main(){ float z=lz(v); if(z>90.){ gl_FragColor=vec4(1.,1.,0.,1.); return; } vec3 P=vp(v); vec3 N=normalize(cross(dFdx(P),dFdy(P)));
        float R=.85; float rp=min(R/(uProj.y*z*2.),.16); float ph=h21(gl_FragCoord.xy)*6.2832; float o=0.;
        for(int i=0;i<12;i++){ float k=(float(i)+.5)/12.; float an=ph+k*2.3999*12.; vec2 q=v+vec2(cos(an)*uProj.y/uProj.x,sin(an))*rp*k; vec3 d=vp(q)-P; float vv=dot(d,d), vn=dot(d,N)-.012*z*.12; float f=max(R*R-vv,0.); o+=f*f*f*max(vn/(vv+.015),0.); }
        float A=max(0.,1.-o*(5./pow(R,6.))*.62/12.); A=mix(1.,A,.85); A=mix(A,1.,smoothstep(45.,90.,z)); gl_FragColor=vec4(A,fract(z*.05),z/90.,1.); }`, u);
    const blur = pass('varying vec2 v; uniform sampler2D t; uniform vec2 px; void main(){ vec4 c=texture2D(t,v); float s=0.,w=0.; for(int x=-2;x<=2;x++) for(int y=-2;y<=2;y++){ vec4 q=texture2D(t,v+vec2(x,y)*px); float k=exp(-abs(q.b-c.b)*260.); s+=q.r*k; w+=k; } gl_FragColor=vec4(vec3(s/w),1.); }', { t: { value: a.texture }, px: u.px });
    G.tAO.value = b.texture;
    ao = { passes: [[gen, a], [blur, b]], size(w, h) { a.setSize(w >> 1, h >> 1); b.setSize(w >> 1, h >> 1); u.px.value.set(2 / w, 2 / h); }, run(camera) { const e = camera.projectionMatrix.elements; u.uProj.value.set(1 / e[0], 1 / e[5], 0, 0); u.uNF.value.set(camera.near, camera.far); draw(gen, a); draw(blur, b); }, dispose() { a.dispose(); b.dispose(); gen.dispose(); blur.dispose(); } };
  }

  return {
    target: scene, uniforms: G,
    size(w, h) {
      scene.setSize(w, h); G.uRes.value.set(w, h);
      ao?.size(w, h);
      if (dofRT) { dofRT.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); DOF.px.value.set(1 / dofRT.width, 1 / dofRT.height); DOF.uMax.value = Math.min(14, 11 * (h / 1400) + 3); }
      let a = w, b = h; for (const m of mips) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); m.setSize(a, b); }
    },
    /** Build every pass's shader at once, without holding up the page. */
    compile() {
      const was = renderer.getRenderTarget(), jobs = [];
      for (const [m, t] of [[down, mips[0]], [up, mips[0]], [final, null], ...(ao?.passes ?? []), ...(dof ? [[dof, dofRT]] : [])]) { mesh.material = m; renderer.setRenderTarget(t); jobs.push(renderer.compileAsync(stage, cam)); }
      renderer.setRenderTarget(was);
      return Promise.all(jobs);
    },
    render(camera) {
      if (G.uAO.value) ao?.run(camera);
      DOF.uNF.value.set(camera.near, camera.far);
      G.uDof.value = dof && DOF.uFocus.value.y > 0.01 ? 1 : 0;
      if (G.uDof.value) { DOF.tScene.value = scene.texture; draw(dof, dofRT); }
      let src = scene; mips.forEach((m, i) => { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; draw(down, m); src = m; });
      const auto = renderer.autoClear; renderer.autoClear = false;
      for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.t.value = mips[i].texture; up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); up.uniforms.k.value = 0.85; draw(up, mips[i - 1]); }
      renderer.autoClear = auto;
      G.tScene.value = scene.texture; G.tBloom.value = mips[0].texture; draw(final, null);
    },
    dispose() { ao?.dispose(); dofRT?.dispose(); dof?.dispose(); scene.dispose(); mips.forEach((m) => m.dispose()); [down, up, final].forEach((m) => m.dispose()); tri.dispose(); },
  };
}
