// The static site keeps each visitor's imports in this browser profile.
export const browserCases=document.querySelector('meta[name="renal-case-storage"]')?.content==="browser";
let database;
function openDatabase(){
    if(!database){
        database=new Promise((resolve,reject)=>{
            const name="kits23-renal-vr:"+new URL("./",document.baseURI).pathname;
            const request=indexedDB.open(name,1);
            request.onupgradeneeded=()=>{
                request.result.createObjectStore("cards");
                request.result.createObjectStore("volumes");
            };
            request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();database=null;};resolve(request.result);};
            request.onerror=()=>reject(request.error);
        }).catch(error=>{database=null;throw error;});
    }
    return database;
}
async function read(store,method,...args){
    const db=await openDatabase();
    return new Promise((resolve,reject)=>{
        const request=db.transaction(store).objectStore(store)[method](...args);
        request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
}
export const listBrowserCases=()=>read("cards","getAll");
export async function readBrowserCase(id){
    const key=id.toLowerCase();
    const [card,volume]=await Promise.all([read("cards","get",key),read("volumes","get",key)]);
    if(!card||!volume)throw Error("无法读取此浏览器保存的病例");
    return {meta:card.meta,source:volume};
}
async function saveBrowserCase({meta,thumbnail,volume}){
    const db=await openDatabase();
    await new Promise((resolve,reject)=>{
        const tx=db.transaction(["cards","volumes"],"readwrite"),key=meta.id.toLowerCase();
        tx.oncomplete=resolve;
        tx.onabort=()=>reject(Error(tx.error?.name==="ConstraintError"?"duplicate":"browserStorage"));
        tx.objectStore("cards").add({meta,thumbnail},key);
        tx.objectStore("volumes").add(volume,key);
    });
    return {meta,thumbnail};
}
export async function importInBrowser(files,id,mode,side,setPhase){
    if(files.reduce((sum,f)=>sum+f.size,0)>1536*1024**2)throw Error("size");
    const worker=new Worker(new URL("./browser-worker.js",import.meta.url));
    try{
        const result=await new Promise((resolve,reject)=>{
            worker.onmessage=({data})=>{
                if(data.phase)setPhase(data.phase);
                else if(data.error)reject(Error(data.error));
                else resolve(data);
            };
            worker.onerror=()=>reject(Error("browserImport"));
            worker.onmessageerror=()=>reject(Error("browserImport"));
            worker.postMessage({files,id,mode,side});
        });
        return await saveBrowserCase(result).catch(error=>{throw Error(error.message==="duplicate"?"duplicate":"browserStorage");});
    }finally{worker.terminate();}
}
