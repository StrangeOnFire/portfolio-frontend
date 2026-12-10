// The Arabian Sea outside the road and the bay inside it: one polar grid that follows the camera.
// Waves are sharpened sines whose phase is dragged towards the crests; the same function shapes the
// mesh (a few octaves) and shades the pixel (many), so near water has detail and far water has none to alias.
import * as THREE from 'three';
import { NOISE, AIR_PARS } from './glsl.js';
import { U } from './air.js';
import { SKY } from './sky.js';
import { WATER, waterMap } from './route.js';

const WAVES = /* glsl */`
// p metres -> (height 0..1, slope). px = metres per pixel: octaves smaller than a few pixels fade out.
vec3 waves(vec2 p, float t, int n, float px, out float lost){
  float f=.115,w=1.,sw=0.,sp=1.05,h=0.; vec2 g=vec2(0.),q=p; lost=0.;
  for(int i=0;i<n;i++){
    float k=float(i), a=-2.15+sin(k*2.4)*(.35+k*.09);
    vec2 d=vec2(sin(a),cos(a));
    float ph=dot(d,q)*f+t*sp, e=exp(sin(ph)-1.), de=e*cos(ph);
    float keep=1.-smoothstep(.5,1.6,f*px);
    h+=e*w; g+=d*de*w*f*keep; sw+=w; lost+=w*f*(1.-keep);
    q-=d*de*w*.42/f*.12;
    w*=.79; f*=1.21; sp*=1.085;
  }
  lost/=sw; return vec3(h/sw,g/sw);
}
`;

export function createOcean(sky, quality) {
  // Polar grid: rings spread out with distance.
  const rings = quality.ocean[0], segs = quality.ocean[1], pos = [], idx = [];
  const grow = Math.pow(4200 / 2, 1 / rings);
  for (let i = 0; i <= rings; i++) { const r = 2 * Math.pow(grow, i); for (let j = 0; j < segs; j++) { const a = ((j + (i % 2) * 0.5) / segs) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = i * segs + j, b = i * segs + ((j + 1) % segs), c = a + segs, d = b + segs; idx.push(a, b, c, b, d, c); }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);

  const map = new THREE.DataTexture(waterMap(), WATER.res, WATER.res, THREE.RGBAFormat); map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  const uniforms = {
    ...U, ...sky.uniforms, uMap: { value: map }, uCam: { value: new THREE.Vector2() },
    uDeep: { value: new THREE.Color(0.006, 0.026, 0.036) }, uShallow: { value: new THREE.Color(0.02, 0.12, 0.11) },
    uGlow: { value: 0 }, uBeat: { value: 0 }, uOct: { value: quality.oct },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
    ${NOISE}${WAVES}
    uniform vec2 uCam; uniform float uTime; uniform sampler2D uMap; varying vec3 vW; varying float vH;
    void main(){
      vec3 p=position; p.xz+=uCam; float l=length(position.xz);
      vec4 m=texture2D(uMap,(p.xz-vec2(${WATER.cx}.,${WATER.cz}.))/${WATER.size}.+.5);
      float amp=mix(.95,.3,m.g)*mix(.25,1.,smoothstep(0.,.35,m.r))*smoothstep(700.,60.,l);
      float lost; vec3 w=waves(p.xz,uTime,7,0.,lost);
      p.y+=(w.x-.42)*amp*1.15; vH=w.x;
      vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: /* glsl */`
    precision highp float;
    ${NOISE}${WAVES}${AIR_PARS}${SKY}
    uniform sampler2D uMap,uMirror; uniform mat4 uMirrorM; uniform float uMirrorOn,uNight,uRain,uGlow,uBeat; uniform vec3 uDeep,uShallow,uSunCol,uDiscDir,uMoonDir; uniform float uMoon; uniform int uOct;
    varying vec3 vW; varying float vH;
    void main(){
      vec3 toCam=cameraPosition-vW; float dist=length(toCam); vec3 V=toCam/dist;
      vec4 m=texture2D(uMap,(vW.xz-vec2(${WATER.cx}.,${WATER.cz}.))/${WATER.size}.+.5);
      float shore=m.r*${WATER.range}., bay=m.g;
      float calm=mix(1.,.42,bay);
      float lost; vec3 w=waves(vW.xz,uTime,uOct,dist*.0011/max(V.y,.03)*.35,lost);
      vec2 slope=w.yz*1.15*calm;
      // Rain rings
      if(uRain>.01&&dist<60.){ vec2 rp=vW.xz*1.6; vec2 ip=floor(rp); vec2 fp=fract(rp)-.5; float h=h21(ip); float tt=fract(uTime*1.3+h); float r=length(fp); float ring=sin((r-tt*.5)*42.)*smoothstep(.06,0.,abs(r-tt*.5))*(1.-tt); slope+=normalize(fp+1e-4)*ring*.35*uRain*smoothstep(60.,10.,dist); }
      vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
      // Far away only the visible, camera-facing side of each wave is seen: keep the normal from tipping back.
      N=normalize(mix(N,vec3(0.,1.,0.),smoothstep(300.,1600.,dist)*.6)); if(dot(N,V)<.02) N=normalize(N+V*(.02-dot(N,V)));
      float rough=clamp(.035+lost*2.4*calm,.035,.34);
      float ndv=max(dot(N,V),.001);
      float F=.02+.98*pow(1.-ndv,5.)/(1.+rough*5.5);
      vec3 R=reflect(-V,N); R.y=abs(R.y)+.004; R=normalize(R);
      vec3 sky=skyTex(R,1.5+rough*9.);
      // Colour of the water itself, lit by the sky overhead and by sun coming through the crests.
      vec3 up=texture2D(uAir,vec2(.5,.8)).rgb, ahead=airColor(-V);
      float crest=clamp((w.x-.35)*1.7,0.,1.);
      float thru=pow(max(dot(-V,normalize(vec3(uSunDir.x,.12,uSunDir.z))),0.),4.);
      vec3 body=mix(uDeep,uShallow,smoothstep(30.,0.,shore)*.55+crest*.22)*(up*1.15+.02);
      body+=uShallow*uSunCol*(crest*crest*thru*.55+crest*.035);
      // Living light: on the last stretch the bay wakes up and beats.
      if(uGlow>.001){ float f=fbm(vW.xz*.03+uTime*.05)*.7+fbm(vW.xz*.11-uTime*.08)*.45; float lap=fbm(vW.xz*.16+vec2(uTime*.18,-uTime*.12)); float edge=exp(-max(shore-4.*lap,0.)*.075); float fine=pow(vnoise(vW.xz*.8+uTime*.4)*vnoise(vW.xz*1.7-uTime*.3),3.)*6.;
        float ring=exp(-abs(shore-(1.-uBeat)*70.)*.10)*uBeat; float pulse=.62+.55*uBeat;
        vec3 g=mix(vec3(.0,.17,.16),vec3(.03,.52,.42),smoothstep(.35,.85,f))*(.3+.55*f); g=mix(g,vec3(.30,.78,.20)*(.45+.75*lap),clamp(edge,0.,1.)); g+=vec3(.5,1.,.45)*(ring*.45+fine*(.14+.5*edge)+pow(crest,4.)*.4);
        body+=g*bay*uGlow*pulse*.72; }
      vec3 col=mix(body,sky,F);
      // City lights on still water, from the same mirror the wet road uses.
      if(uMirrorOn>.5&&bay>.3&&dist<420.){ vec4 q=uMirrorM*vec4(vW,1.); vec2 uv=q.xy/q.w+N.xz*vec2(.06,.12); vec3 r=texture2D(uMirror,uv,1.5).rgb; col=mix(col,r,F*bay*uNight*.85); }
      // Sun or moon glitter (GGX)
      vec3 Ls=normalize(mix(uDiscDir,uMoonDir,step(.5,uMoon))); Ls.y=max(Ls.y,.035); Ls=normalize(Ls);
      vec3 H=normalize(V+Ls); float nh=max(dot(N,H),0.); float al=max(rough*rough*1.3,.0022); float dn=nh*nh*(al-1.)+1.; float spec=al/(3.14159*dn*dn)*F*.35;
      vec3 gl=mix(vec3(1.,.52,.24)*(1.-uNight)*9.,vec3(.5,.65,1.)*.5*uMoon,step(.5,uMoon));
      col+=gl*min(spec,30.);
      // Foam: lace along the shore, a little on the crests of open water.
      float lace=fbm(vW.xz*.9+vec2(uTime*.12,0.))*.6+fbm(vW.xz*2.7-uTime*.1)*.4;
      float wash=sin(shore*.55-uTime*.9+fbm(vW.xz*.12)*5.)*.5+.5;
      float foam=smoothstep(11.,0.,shore)*smoothstep(.34,.72,lace*(.65+.5*wash))*(1.-bay*.7);
      foam+=smoothstep(.62,.95,w.x)*smoothstep(.42,.7,lace)*.4*(1.-bay)*smoothstep(260.,30.,dist);
      vec3 lit=(up*.75+ahead*.35+uSunCol*.06);
      col=mix(col,lit*.8,clamp(foam,0.,1.)*.8);
      col=throughAir(machineVision(col,vW),vW);
      gl_FragColor=vec4(col,1.);
    }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.layers.set(1); mesh.renderOrder = -5;
  return { mesh, uniforms, update(cam) { uniforms.uCam.value.set(cam.position.x, cam.position.z); } };
}
