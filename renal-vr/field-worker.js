// Regularise only the visible surface. CT, classifications and destructive-preview masks are independent.
let labels,shape,spacing,first,second;
function blur(a,b,stride,count,mm){
    const w=Math.exp(-.5*(mm/.9)**2),v=w**4,scale=1/(1+2*(w+v)),slab=stride*count;
    for(let start=0;start<a.length;start+=slab){
        const end=start+slab;
        for(let i=start;i<end;i++){
            const u=(i-stride>=start?a[i-stride]:0)+(i+stride<end?a[i+stride]:0);
            const k=(i-2*stride>=start?a[i-2*stride]:0)+(i+2*stride<end?a[i+2*stride]:0);
            b[i]=Math.round((a[i]+w*u+v*k)*scale);
        }
    }
}
self.onmessage=({data})=>{
    if(data.labels){labels=new Uint8Array(data.labels);shape=data.shape;spacing=data.spacing;first=new Uint8Array(labels.length);second=new Uint8Array(labels.length);}
    const {mask,revision}=data;
    for(let i=0;i<labels.length;i++)first[i]=mask&(1<<labels[i])?255:0;
    blur(first,second,1,shape[0],spacing[0]);blur(second,first,shape[0],shape[1],spacing[1]);
    blur(first,second,shape[0]*shape[1],shape[2],spacing[2]);
    const field=new Uint8Array(labels.length*2);
    for(let i=0;i<labels.length;i++){
        const id=labels[i],inside=id>=3&&id<=5?Math.max(212,255-Math.round(second[i]/4)):162;
        field[2*i]=mask&(1<<id)?Math.max(inside,second[i]):Math.min(110,second[i]);field[2*i+1]=second[i];
    }
    self.postMessage({revision,buffer:field.buffer},[field.buffer]);
};
