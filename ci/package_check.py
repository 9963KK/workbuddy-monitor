"""Verify the archive installed in acceptance, including every file's bytes."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile

ALLOWED = {'README.md', 'package.json', 'cordis.patch.yml',
           'docs/screenshots/credits-web.png', 'docs/screenshots/accounts-web.png'}
ALLOWED.update('lib/' + module + '.js' for module in
               'adapter auth catalog client compat engine host login mode modelmeta paidstate snapshot switch version'.split())


def verify(tgz, dry):
    if {f['path'] for f in dry['files']} != ALLOWED:
        raise ValueError('Unexpected npm dry-run file list')
    with tarfile.open(tgz, 'r:gz') as tar:
        seen = set()
        for member in tar:
            path = member.name.removeprefix('package/')
            if (not member.isfile() or member.name != 'package/' + path
                    or path not in ALLOWED or path in seen or Path(path).is_symlink()):
                raise ValueError('Unexpected archive member: ' + member.name)
            if tar.extractfile(member).read() != Path(path).read_bytes():
                raise ValueError('Content differs from checkout: ' + path)
            seen.add(path)
            print(path, member.size)
        if seen != ALLOWED:
            raise ValueError('Missing package files')
    return hashlib.sha256(tgz.read_bytes()).hexdigest()


if __name__ == '__main__':
    head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
    runs = sorted(Path('acceptance-results').glob('run-*/report.json'), key=lambda f: f.stat().st_mtime_ns)
    report = json.loads(runs[-1].read_text())
    if report['status'] != 'PASS' or report['inputs']['B'] != head:
        raise ValueError('No passing acceptance for this commit')
    archive = runs[-1].with_name('candidate.tgz')
    dry, = json.loads(Path(sys.argv[1]).read_text())
    digest = verify(archive, dry)
    Path('dist').mkdir(exist_ok=True)
    shutil.copyfile(archive, 'dist/candidate.tgz')
    print('SHA256', digest)
    if 'GITHUB_OUTPUT' in os.environ:
        with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
            print('sha256=' + digest, file=output)
