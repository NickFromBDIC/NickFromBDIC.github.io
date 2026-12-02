import {add,dot,planeNormal,planeBasis,orient,clamp,visible} from "./model.js";
import {t,layerName} from "./i18n.js";
export class Section{
    constructor(canvas,report){this.canvas=canvas;this.report=report;canvas.onpointermove=canvas.onclick=e=>this.read(e);}
    draw(volume,options){
        this.volume=volume;
        const c=this.canvas,w=c.width,h=c.height,ctx=c.getContext("2d",{alpha:false});
        const st=volume.state,pl=st.plane,n=planeNormal(pl.az,pl.el),[r,u]=planeBasis(n);
        const lv=volume.meta.layers.filter(l=>l.box&&(st.group==="tumor"?[6,7,8].includes(l.id):true));
        const span=Math.max(...volume.sp.map((v,k)=>(Math.max(...lv.map(l=>l.box[k][1]))-Math.min(...lv.map(l=>l.box[k][0]))+1)*v))+21;
        const focus=(st.group==="tumor"?volume.meta.tumorCenter:st.group==="vessel"?volume.meta.vesselFocus:volume.meta.focus).map((v,i)=>v*volume.sp[i]);
        const center=add(focus,n,dot(volume.pivot,n)+pl.off-dot(focus,n));
        const step=span/Math.min(w,h),origin=add(add(center,r,(.5-w/2)*step),u,(h/2-.5)*step);
        this.frame={origin,r,u,step,w,h};
        const im=ctx.createImageData(w,h),out=im.data,[low,high]=options.window,gain=255/(high-low);
        const [nx,ny,nz]=volume.dims,[sx,sy,sz]=volume.sp;
        for(let y=0;y<h;y++){
            let [px,py,pz]=add(origin,u,-y*step);
            for(let x=0;x<w;x++,px+=r[0]*step,py+=r[1]*step,pz+=r[2]*step){
                const i=Math.round(px/sx),j=Math.round(py/sy),k=Math.round(pz/sz),q=4*(x+y*w);out[q+3]=255;
                if(i<0||j<0||k<0||i>=nx||j>=ny||k>=nz){out[q]=18;out[q+1]=31;out[q+2]=36;continue;}
                const ix=i+nx*(j+ny*k),id=volume.labels[ix],gray=clamp((volume.hu[ix]-low)*gain,0,255);
                const tint=visible(st.mask,id)?options.tint/100:0,color=volume.swatches[id];
                for(let z=0;z<3;z++)out[q+z]=gray+(color[z]-gray)*tint;
            }
        }
        ctx.putImageData(im,0,0);ctx.font="12px Microsoft YaHei, sans-serif";ctx.lineWidth=3;ctx.strokeStyle="#102227";ctx.fillStyle="#f6fbf7";
        const mark=(s,x,y)=>{ctx.strokeText(s,x,y);ctx.fillText(s,x,y);};
        ctx.textAlign="center";mark(orient(u),w/2,15);ctx.textAlign="right";mark(orient(r),w-6,h/2);
        ctx.textAlign="left";mark("20 mm",9,h-13);ctx.fillRect(9,h-10,20/step,2);
    }
    probe(uFrac,vFrac){
        if(!this.frame)return;
        const {r,u,origin,step,w,h}=this.frame;
        const x=clamp(Math.floor(uFrac*w),0,w-1),y=clamp(Math.floor(vFrac*h),0,h-1);
        const i=this.volume.index(add(add(origin,r,x*step),u,-y*step));
        if(i<0)return ()=>t("裁剪视野外");
        const {meta}=this.volume,layer=meta.layers[this.volume.labels[i]-1],hu=this.volume.hu[i];
        return ()=>hu+" HU　"+layerName(layer,meta);
    }
    sample(uFrac,vFrac){return this.probe(uFrac,vFrac)?.();}
    read(e){
        if(!this.frame)return;
        const b=this.canvas.getBoundingClientRect();
        this.lastProbe=this.probe((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);
        this.report(this.lastProbe());
    }
}
