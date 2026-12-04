"""Package the MONAI Physio 4D-Lung sample, with no original file headers."""
from pathlib import Path
import gzip, hashlib, json, struct, subprocess, zipfile
import numpy as np

expected = json.loads(Path('checks.json').read_text())
sources = {
    'TCIA-4DLung-Part1.zip': '17d490eaed4630b96d37ac19298514a79e4c14f9f788891044a5d706256422a2',
    'TCIA-4DLung-Part2.zip': '68c90f8642eab812ed00063e2dbfe9462e97e2c894ece2b2cd5b7a3de3a57740',
}
base = 'https://github.com/Project-MONAI/monai-physio/releases/download/2026.07.1/'
branch = 'lung-4d-native-v1'
dest = Path('native')
dest.mkdir(exist_ok=True)
def run(*args):
    subprocess.run(args, check=True)
def check(condition):
    if not condition:
        raise ValueError("Unexpected source, geometry or voxel hash")
def publish(message, items):
    run('git','add','--',*items)
    if subprocess.run(['git','diff','--cached','--quiet']).returncode:
        run('git','commit','-m',message)
        run('git','push','origin','HEAD:refs/heads/'+branch)
records = {}
for name, digest in sources.items():
    run('curl','--location','--fail','--silent','--show-error','--retry','4',base+name,'-o',name)
    with open(name,'rb') as f:
        check(hashlib.file_digest(f,'sha256').hexdigest()==digest)
    with zipfile.ZipFile(name) as z:
        ids=sorted({key[4:7] for key,spec in expected.items() if spec['source']==name})
        for case in ids:
            paths=[]
            for i in range(10):
                k=f'lung{case}-{i:02}'
                spec=expected[k]
                src=f'{case}_HM10395/{case}_HM10395_g{i*10:03}.nii.gz'
                raw=gzip.decompress(z.read(src))
                check(struct.unpack_from('<I',raw,0)[0]==348)
                code=struct.unpack_from('<h',raw,70)[0]
                offset,slope,intercept=struct.unpack_from('<fff',raw,108)
                check(offset>=352 and int(offset)==offset and slope==1 and int(intercept)==intercept)
                arr=np.frombuffer(raw,dtype={4:'<i2',512:'<u2'}[code],offset=int(offset),count=spec['size']//2)
                hu=(arr.astype('i4')+int(intercept)).astype('<i2').tobytes()
                check(hashlib.sha256(hu).hexdigest()==spec['sha256'])
                file=dest/(k+'.bin')
                if not file.exists():
                    file.write_bytes(gzip.compress(hu,compresslevel=1,mtime=0))
                payload=file.read_bytes()
                check(gzip.decompress(payload)==hu)
                records[k]=dict(bytes=len(payload),sha256=hashlib.sha256(payload).hexdigest())
                paths.append(str(file))
            print('Validated all ten original phases:',case)
            publish('Add checked native 4D-Lung phases for TCIA '+case,paths)
check(len(records)==len(expected)==110)
Path('manifest.json').write_text(json.dumps(records,indent=2))
publish('Record compressed hashes of the 110 verified CT volumes',['manifest.json'])
