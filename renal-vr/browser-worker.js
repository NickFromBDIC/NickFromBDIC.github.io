// Only the converter and its dependencies are fetched. The selected files stay in the worker.
const runtime=new URL("./browser-runtime/",self.location.href);
self.notifyImportPhase=phase=>self.postMessage({phase});
self.onmessage=async({data:{files,id,side,mode}})=>{
    try{
        if(mode!=="basic"&&mode!=="prepared")throw Error("modelUnavailable");
        self.notifyImportPhase("browserLoading");
        importScripts(new URL("pyodide.js",runtime).href);
        const py=await loadPyodide({indexURL:runtime.href});
        const readCode=async name=>{
            const response=await fetch(new URL(name,runtime));
            if(!response.ok)throw Error("browserImport");
            return response.text();
        };
        const [io,converter]=await Promise.all([readCode("case_io.py"),readCode("import_worker.py"),
            py.loadPackage(["nibabel","pillow"])]);
        const fs=py.FS;
        fs.mkdirTree("/work/tools");fs.mkdir("/input");
        fs.writeFile("/work/tools/case_io.py",io);fs.writeFile("/work/tools/import_worker.py",converter);
        const named=files.map(f=>new File([f],f.name.toLowerCase()));
        if(fs.filesystems.WORKERFS){
            fs.mount(fs.filesystems.WORKERFS,{files:named},"/input");
        }else{
            for(const f of named)fs.writeFile("/input/"+f.name,new Uint8Array(await f.arrayBuffer()));
        }
        py.globals.set("case_id",id);py.globals.set("mode",mode);py.globals.set("side",side);
        const error=py.runPython(
            "import sys\nsys.path.insert(0, '/work/tools')\n"+
            "from pathlib import Path\nfrom js import notifyImportPhase\n"+
            "import import_worker\nfrom case_io import CaseError\nimport_worker.step = notifyImportPhase\n"+
            "failure = ''\ntry:\n    import_worker.convert(Path('/input'), Path('/result'), case_id, mode, side)\n"+
            "except CaseError as exc:\n    failure = str(exc)\n"+
            "except MemoryError:\n    failure = 'size'\n"+
            "except (ValueError, KeyError, TypeError, OSError, EOFError):\n    failure = 'invalid'\n"+
            "failure");
        if(error){self.postMessage({error});return;}
        const meta=JSON.parse(fs.readFile("/result/meta.json",{encoding:"utf8"}));
        self.postMessage({meta,volume:new Blob([fs.readFile("/result/volume.bin.gz")],{type:"application/gzip"}),
            thumbnail:new Blob([fs.readFile("/result/coronal.png")],{type:"image/png"})});
    }catch(error){
        console.error("Browser case conversion failed",error);
        self.postMessage({error:"browserImport"});
    }
};
