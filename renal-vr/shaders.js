import {BRICK_SIZE,SURFACE_STEP,REFINE_STEPS} from "./model.js";
export const vertex=`
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform mat4 worldView;
varying vec3 boxPosition;
varying vec3 eye;
void main(){
    boxPosition=position;
    eye=(inverse(worldView)*vec4(0.,0.,0.,1.)).xyz;
    gl_Position=worldViewProjection*vec4(position,1.);
}`;

export const fragment=`
precision highp float;
precision highp int;
precision highp sampler3D;
varying vec3 boxPosition;
varying vec3 eye;
uniform mat4 worldViewProjection;
uniform sampler3D rawTex,fieldTex,brickTex,editTex;
uniform vec3 dims,storeDims,spacing,brickDims;
uniform vec4 cutPlane;
uniform vec2 windowHU;
uniform float cutOn,smoothing,fieldReady,textureMix,tint,useEdits;
uniform int activeMask;
const float BS=${BRICK_SIZE.toFixed(1)};
vec3 toRAS(vec3 p){return (vec3(.5+p.x,.5-p.z,.5+p.y)*dims-.5)*spacing;}
vec3 toBox(vec3 p){vec3 uv=(p/spacing+.5)/dims;return vec3(uv.x-.5,uv.z-.5,.5-uv.y);}
bool shown(int id){return (activeMask & (1<<id))!=0;}
ivec3 cell(vec3 p){return clamp(ivec3(floor(p/spacing+.5)),ivec3(0),ivec3(dims)-1);}
ivec3 stored(ivec3 c){
    #ifdef VOLUME_FOLDED
    int i=c.x+int(dims.x)*(c.y+int(dims.y)*c.z);
    return ivec3(i%int(storeDims.x),(i/int(storeDims.x))%int(storeDims.y),i/(int(storeDims.x)*int(storeDims.y)));
    #else
    return c;
    #endif
}
vec4 source(ivec3 c){return texelFetch(rawTex,stored(c),0);}
vec2 smoothGrid(vec3 g){
    #ifdef VOLUME_FOLDED
    g=clamp(g,vec3(0.),dims-1.);ivec3 lo=ivec3(floor(g));vec3 f=fract(g);
    vec2 v=vec2(0.);
    for(int k=0;k<8;k++){
        ivec3 off=ivec3(k&1,(k>>1)&1,(k>>2)&1);vec3 w=mix(1.-f,f,vec3(off));
        v+=w.x*w.y*w.z*texelFetch(fieldTex,stored(min(lo+off,ivec3(dims)-1)),0).rg;
    }return v;
    #else
    return texture(fieldTex,(g+.5)/dims).rg;
    #endif
}
int label(vec4 data){return int(round(data.b*255.));}
float hu(vec4 data){return round(data.r*255.)+256.*round(data.g*255.)-32768.;}
vec3 labelColor(int id){
    if(id==1)return vec3(219,156,121)/255.;if(id==2)return vec3(94,181,166)/255.;
    if(id==3)return vec3(237,207,114)/255.;if(id==4)return vec3(223,89,78)/255.;
    if(id==5)return vec3(85,150,229)/255.;if(id==6)return vec3(123,87,151)/255.;
    if(id==7)return vec3(181,129,190)/255.;if(id==8)return vec3(241,189,219)/255.;
    if(id==9)return vec3(162,184,118)/255.;return vec3(156,168,167)/255.;
}
vec3 tissue(int id){
    if(id==1)return vec3(.71,.32,.25);if(id==2)return vec3(.64,.36,.33);
    if(id==3)return vec3(.85,.70,.52);if(id==4)return vec3(.79,.24,.20);
    if(id==5)return vec3(.36,.34,.49);if(id==6)return vec3(.51,.32,.30);
    if(id==7)return vec3(.72,.49,.40);if(id==8)return vec3(.84,.65,.51);
    if(id==9)return vec3(.71,.65,.46);return vec3(.63,.39,.33);
}
float fieldAt(vec3 p){
    vec3 g=p/spacing;
    vec3 f=clamp(.5+(fract(g)-.5)/max(sqrt(smoothing),.001),0.,1.);
    return smoothGrid(floor(g)+f).r;
}
float edit(ivec3 c){return useEdits>.5?texelFetch(editTex,stored(c),0).r:0.;}
vec4 closestData(vec3 p){
    ivec3 lo=ivec3(floor(p/spacing));float best=1.e8;vec4 result=vec4(0.);
    for(int k=0;k<8;k++){
        ivec3 c=clamp(lo+ivec3(k&1,(k>>1)&1,(k>>2)&1),ivec3(0),ivec3(dims)-1);
        vec4 raw=source(c);if(!shown(label(raw))||edit(c)>.9)continue;
        vec3 delta=vec3(c)*spacing-p;float dist=dot(delta,delta);
        if(dist<best){best=dist;result=raw;}
    }return result;
}
float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float grain(vec3 p){
    vec3 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash3(a),hash3(a+vec3(1,0,0)),f.x),mix(hash3(a+vec3(0,1,0)),hash3(a+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash3(a+vec3(0,0,1)),hash3(a+vec3(1,0,1)),f.x),mix(hash3(a+vec3(0,1,1)),hash3(a+vec3(1)),f.x),f.y),f.z);
}
vec3 appearance(vec3 p,vec3 ray,vec4 data,bool cap){
    int id=label(data);vec3 color=labelColor(id);float actual=hu(data);
    if(cap){float gray=clamp((actual-windowHU.x)/(windowHU.y-windowHU.x),0.,1.);return mix(vec3(gray),color,tint);}
    vec3 g=p/spacing;
    vec3 grad=vec3(smoothGrid(g-vec3(1,0,0)).g-smoothGrid(g+vec3(1,0,0)).g,
        smoothGrid(g-vec3(0,1,0)).g-smoothGrid(g+vec3(0,1,0)).g,
        smoothGrid(g-vec3(0,0,1)).g-smoothGrid(g+vec3(0,0,1)).g)/spacing;
    vec3 normal=length(grad)>.002&&fieldReady>.5?normalize(grad):-ray;
    vec3 light=normalize(-ray+vec3(-.38,.13,.68));float diffuse=max(dot(normal,light),0.);
    float attenuation=clamp((actual-80.)/200.,-.7,.7);
    vec3 base=mix(color,tissue(id)*(1.+.22*attenuation+.13*(grain(p*.72)-.5)),textureMix);
    float gloss=(id==4||id==5||id==9)?.19:.10;
    float spec=pow(max(0.,dot(normal,normalize(light-ray))),22.)*gloss*textureMix;
    return clamp(base*(.48+.53*diffuse)+vec3(1.,.86,.75)*spec,0.,1.);
}
void main(){
    if(activeMask==0)discard;
    vec3 origin=toRAS(eye),d=normalize(toRAS(boxPosition)-origin);
    vec3 inv=1./mix(vec3(1.e-7),d,greaterThan(abs(d),vec3(1.e-7)));
    vec3 aa=(-.5*spacing-origin)*inv,bb=((dims-.5)*spacing-origin)*inv;
    vec3 t0=min(aa,bb),t1=max(aa,bb);
    float nearT=max(0.,max(t0.x,max(t0.y,t0.z))),farT=min(t1.x,min(t1.y,t1.z));bool face=false;
    if(cutOn>.5){
        float delta=dot(origin,cutPlane.xyz)-cutPlane.w,den=dot(d,cutPlane.xyz);
        if(abs(den)<1.e-7){if(delta>0.)discard;}
        else{float t=-delta/den;if(den<0.&&t>=nearT){nearT=t;face=true;}if(den>0.)farT=min(farT,t);}
    }
    if(nearT>farT)discard;
    float t=nearT+.0001,stepMM=${SURFACE_STEP}*min(spacing.x,min(spacing.y,spacing.z));
    bool soft=fieldReady>.5&&smoothing>.0001;
    for(int it=0;it<1400;it++){
        if(t>farT+.0001)break;
        vec3 p=origin+d*t,grid=p/spacing+.5;
        ivec3 brick=clamp(ivec3(floor(grid/BS)),ivec3(0),ivec3(brickDims)-1);
        vec2 bits=round(texelFetch(brickTex,brick,0).rg*255.);
        if(((int(bits.x)+256*int(bits.y)) & activeMask)==0){
            vec3 edge=(vec3(brick)+step(vec3(0.),d))*BS;
            vec3 skip=(edge-grid)*spacing*inv;
            skip=mix(vec3(1.e9),skip,greaterThan(abs(d),vec3(1.e-7)));
            t+=max(.014,min(skip.x,min(skip.y,skip.z))+.012);face=false;continue;
        }
        ivec3 c=cell(p);vec4 raw=source(c);bool nativeShown=shown(label(raw));float edited=edit(c);
        bool cap=face||edited>.25;
        bool hit=edited<.9 && ((cap||!soft)?nativeShown:fieldAt(p)>=.5);
        if(hit){
            if(soft&&!cap){
                float a=0.,b=min(stepMM,t-nearT);
                for(int j=0;j<${REFINE_STEPS};j++){float back=(a+b)*.5;if(fieldAt(p-back*d)>=.5)a=back;else b=back;}
                vec3 refined=p-a*d;ivec3 rc=cell(refined);
                if(edit(rc)<.25){p=refined;raw=source(rc);if(!shown(label(raw)))raw=closestData(p);}
                else if(!nativeShown)raw=closestData(p);
            }
            if(shown(label(raw))){
                gl_FragColor=vec4(appearance(p,d,raw,cap),1.);
                vec4 clip=worldViewProjection*vec4(toBox(p),1.);gl_FragDepth=.5+.5*clip.z/clip.w;return;
            }
        }
        face=false;t+=stepMM;
    }discard;
}`;
