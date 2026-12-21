"""Build a local source distribution from reviewed inputs only. Run from repository root."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

root = Path(__file__).resolve().parents[1]
files = {
    'START-HERE.txt':'field/START-HERE.txt','ENGINEERING.md':'field/ENGINEERING.md',
    'relations.json':'field/relations.json','Update-Desk.md':'docs/update-desk.md',
    'QuietSignal.html':'dist/QuietSignal.html',
    'QuietSignal-Field-Guide.pdf':'release/QuietSignal-Field-Guide.pdf',
    'QuietSignal-Console.html':'release/QuietSignal-Console.html',
}
for name in (
    'device/acceptance.go device/catalog/catalog.go device/catalog/catalog_test.go '
    'device/console.go device/console.html device/drill.go device/field_test.go device/go.mod '
    'device/graph.go device/live_test.go device/main.go device/main_test.go device/probe.go '
    'device/read.go device/snapshot.json device/vault.go cre-go/catalog/catalog.go '
    'cre-go/go.mod cre-go/go.sum cre-go/monitor/inspect.go cre-go/project.yaml cre-go/verify.sh'
).split():
    files[name]=name
for task in ('monitor','supplier'):
    for entry in ('config.staging.json','config.local-simulation.json','workflow.yaml','main.go',
                  'workflow.go','live_test.go','workflow_test.go'):
        name=f'cre-go/{task}/{entry}'
        files[name]=name

def write(archive, name, content):
    info=ZipInfo('QuietSignal-FieldKit/'+name,date_time=(2026,12,21,0,0,0))
    info.external_attr=0o100644 << 16
    archive.writestr(info,content,compress_type=ZIP_DEFLATED,compresslevel=9)

if __name__=='__main__':
    assert (root/'device/catalog/catalog.go').read_bytes()==(root/'cre-go/catalog/catalog.go').read_bytes()
    hashes=[]
    with ZipFile(root/'release/QuietSignal-FieldKit.zip','w') as dest:
        for name,src in sorted(files.items()):
            assert (root/src).resolve() == root/src
            b=(root/src).read_bytes()
            assert b and b'-----BEGIN PRIVATE KEY-----' not in b
            hashes.append(sha256(b).hexdigest()+'  '+name)
            write(dest,name,b)
        write(dest,'SHA256SUMS.txt',('\n'.join(hashes)+'\n').encode())
