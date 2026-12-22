"""Check the staged publication set, paths, downloads and build reproducibility."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
from subprocess import check_output, run
from zipfile import ZipFile

STATIC = {'index.html', 'icon.svg', 'style.css', 'README.md', 'site/lab.js',
          'site/NOTICE.txt', 'site/library.js', 'site/templates.zip'}
OFFLINE = 'site/needle-motion-lab.zip'
FILES = STATIC | {OFFLINE, '.gitignore', '.nojekyll', 'package.json', 'package-lock.json',
                  'package.py', 'release.py', 'build.cjs', 'src/package.json', 'src/app.js', 'src/chat.js', 'src/format.js',
                  'src/model.js', 'src/provider.js', 'src/reading.js', 'tests/model.cjs',
                  'src/icons.js', 'src/session.js', 'src/strings.js', 'src/support.js',
                  'src/templates.js', 'src/view.js', 'src/worker.js', 'tests/browser.cjs',
                  'src/globe.js', 'src/surface.js', 'src/camera.js', 'src/navigation.js',
                  'tests/contract.test.cjs', 'tests/worker.cjs', 'tests/guide.test.cjs',
                  'tests/camera.test.cjs', 'tests/viewport.cjs'}
TEMPLATES = {'case.json', 'insertion.js', 'withdrawal.js', 'kinematics.js'}


def check(condition, message):
    if not condition:
        raise SystemExit(message)


def staged(name):
    return check_output(['git', 'show', ':' + name])


def inspect(name, data):
    check(Path(name).resolve() == Path.cwd() / name, 'Unexpected file path')
    check(Path(name).read_bytes() == data, 'Unstaged difference in ' + name)
    if name.endswith('.zip'):
        return
    text = data.decode('utf-8')
    patterns = [r'/(?:Users|home|private/tmp)/[A-Za-z0-9_.@-]+/', r'-----BEGIN [\w ]*PRIVATE KEY-----',
                r'\bgh[pousr]_[0-9A-Za-z]{32,}\b', r'\bgithub_pat_[0-9A-Za-z_]{60,}\b']
    check(not any(re.search(pattern, text) for pattern in patterns), 'Review possible local data in ' + name)


def main():
    names = set(check_output(['git', 'ls-files', '-z']).decode().strip('\0').split('\0'))
    check(names == FILES, 'Review the staged file list before release.')
    entries = check_output(['git', 'ls-files', '--stage']).decode().splitlines()
    check(len(entries) == len(names) and all(row.startswith('100644 ') for row in entries),
          'Only ordinary files may be published.')
    run(['git', 'diff', '--cached', '--check'], check=True)
    run(['node', 'build.cjs'], check=True)
    check(staged('site/library.js') == b'globalThis.motionLibrary = null;\n', 'The public library must be empty.')
    for name in sorted(FILES):
        inspect(name, staged(name))
    with ZipFile(BytesIO(staged(OFFLINE))) as bundle:
        names = {'needle-motion-lab/' + name for name in STATIC}
        check(len(bundle.namelist()) == len(names) and set(bundle.namelist()) == names, 'Unexpected ZIP entries')
        for name in STATIC:
            check(bundle.read('needle-motion-lab/' + name) == staged(name), 'Offline copy differs at ' + name)
    with ZipFile(BytesIO(staged('site/templates.zip'))) as bundle:
        check(len(bundle.namelist()) == len(TEMPLATES) and set(bundle.namelist()) == TEMPLATES, 'Unexpected templates')
    print('Reviewed paths', len(FILES), '· Offline files', len(STATIC), '· Template files', len(TEMPLATES))
    print('Offline SHA-256', sha256(staged(OFFLINE)).hexdigest())


if __name__ == '__main__':
    main()
