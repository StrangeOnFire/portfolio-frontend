// GLSL shared by every material: noise, the sky lookup, and the air between the camera and things.
export const NOISE = /* glsl */`
float h11(float n){ return fract(sin(n)*43758.5453); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
// Dissolve what the camera is about to fly through: k is how much of it to keep.
#define DISSOLVE(k) { float k_=k; if(k_<.999&&h21(floor(gl_FragCoord.xy)+.5)>k_) discard; }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.7; a*=.5; } return s; }
`;

// World position -> colour seen through haze. uAir is a tiny panorama of the blurred sky, so distance
// always fades to whatever colour the sky is in that direction.
export const AIR_PARS = /* glsl */`
uniform sampler2D uAir; uniform vec4 uFog; uniform vec3 uSunDir; uniform vec3 uSunGlow; uniform float uTime;
uniform vec4 uScan; uniform vec4 uScanPos; uniform vec3 uScanCol;
vec3 airColor(vec3 d){ vec2 uv=vec2(atan(d.x,-d.z)*.15915494+.5, clamp(asin(clamp(d.y,-1.,1.))*.63661977,0.,1.)); vec3 c=texture2D(uAir,vec2(uv.x,uv.y*.94+.03)).rgb; float s=max(dot(d,uSunDir),0.); return c+uSunGlow*(pow(s,6.)*.35+pow(s,48.)*.5); }
vec3 throughAir(vec3 col, vec3 w){
  vec3 v=w-cameraPosition; float l=length(v); vec3 d=v/l;
  float k=uFog.y, dy=abs(d.y)<1e-3?1e-3:d.y;
  float depth=uFog.x*exp(-max(cameraPosition.y,0.)*k)*(1.-exp(-l*dy*k))/(dy*k);
  float f=1.-exp(-max(depth,0.)); f=min(f,uFog.z);
  return mix(col,airColor(d),f);
}
// What the machine sees: the real place, dim and cold, with a lidar's returns scattered over it.
vec3 machineVision(vec3 col, vec3 w){
#ifdef NO_SCAN
  return col;                       // the sensor does not see the thing it is bolted to
#else
  if(uScan.x<.002) return col;
  vec3 r=w-uScanPos.xyz; float l=length(r), az=atan(r.x,r.z);
  // Rings of returns: a fine step round the ring, a coarser one between rings, each a little out of true.
  vec2 a=vec2(az*215., asin(clamp(r.y/max(l,.001),-1.,1.))*92.);
  vec2 id=floor(a); float h=h21(id); vec2 c=fract(a)-.5+(vec2(h,h21(id+13.))-.5)*.4;
  vec2 fw=fwidth(a); fw.x=min(fw.x,1.); float aa=max(fw.x,fw.y);
  float keep=step(h,.95*exp(-l*.018));     // the further away, the fewer come back
  float dotM=smoothstep(.33,.33-max(.15,aa*.6),length(c))*(1.-smoothstep(.5,1.2,aa))*keep+.07*smoothstep(.5,1.2,aa);
  float wave=mod(l-uScan.y,uScan.z); float sweep=exp(-(uScan.z-wave)*1.1)+exp(-wave*3.)*.6;
  float turn=fract(az*.15915-uTime*.33), beam=exp(-turn*3.4)*smoothstep(0.,.08,turn);  // the spinning head: freshest returns are brightest
  float fall=exp(-l*.026);
  vec3 hue=mix(vec3(.80,.96,.22),vec3(.16,.72,.78),clamp(l*.030+r.y*.07,0.,1.));
#ifdef SCAN_HOT
  hue=vec3(1.,.42,.12)*1.7; dotM=max(dotM,.10); sweep+=.35;
#endif
  vec3 scan=hue*dotM*(.35+.65*h21(id+3.))*(.35+sweep*.75+beam*.85)*fall*step(l,uScan.w);
  float y=dot(col,vec3(.3,.6,.1)); vec3 place=mix(vec3(y),col,.5)*vec3(.62,.90,.86)*1.9;
#ifdef SCAN_HOT
  place=mix(vec3(y),col,.6)*vec3(1.25,1.0,.82);
#endif
  return mix(col,place+scan*1.25,uScan.x);
#endif
}
`;
