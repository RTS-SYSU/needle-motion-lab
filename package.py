"""Produce deterministic offline downloads from fixed, reviewed filenames."""
from io import BytesIO
import json
from pathlib import Path
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def archive(filename, files):
    output = BytesIO()
    with ZipFile(output, 'w') as items:
        for name, data in sorted(files.items()):
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            items.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    Path('site', filename).write_bytes(output.getvalue())


def main():
    templates = json.load(sys.stdin)
    if set(templates) != {'kinematics.js', 'insertion.js', 'withdrawal.js', 'case.json'}:
        raise ValueError('Unexpected template filenames')
    archive('templates.zip', {k: (v+'\n').encode('utf-8') for k,v in templates.items()})
    names = ('README.md', 'index.html', 'icon.svg', 'style.css', 'site/lab.js',
             'site/NOTICE.txt', 'site/templates.zip')
    entries = {}
    for name in names:
        source = Path('GUIDE.md' if name == 'README.md' and Path('GUIDE.md').is_file() else name)
        if source.resolve() != Path.cwd() / source or not source.is_file():
            raise ValueError(f'Unexpected file {name}')
        entries['needle-motion-lab/'+name] = source.read_bytes()
    entries['needle-motion-lab/site/library.js'] = b'globalThis.motionLibrary = null;\n'
    archive('needle-motion-lab.zip', entries)


if __name__ == '__main__':
    main()
