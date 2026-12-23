"""Read-only preflight for a newly created stable release tag."""
import json
import os
from pathlib import Path
import re
import subprocess

NAME = 'workbuddy-monitor'
REPO = '9963KK/' + NAME
VERSION = r'(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)'


def check(env, package, registry, ancestor):
    version = package['version']
    if not (env['GITHUB_REPOSITORY'] == REPO and env['GITHUB_EVENT_NAME'] == 'push'
            and ancestor and re.fullmatch(VERSION, version)
            and env['GITHUB_REF'] == 'refs/tags/v' + version):
        raise ValueError('Expected a matching stable version tag on master')
    if (package['name'] != NAME or package['repository']['url'] != 'git+https://github.com/' + REPO + '.git'
            or package['publishConfig'] != {'access': 'public', 'registry': 'https://registry.npmjs.org/'}):
        raise ValueError('Unexpected publication target')
    latest = registry['dist-tags']['latest']
    versions = registry['versions']
    if (registry['name'] != NAME or not isinstance(versions, dict) or latest not in versions
            or version in versions or not re.fullmatch(VERSION, latest)
            or tuple(map(int, version.split('.'))) <= tuple(map(int, latest.split('.')))):
        raise ValueError('Require an unpublished version newer than npm latest')


if __name__ == '__main__':
    registry = subprocess.check_output(['curl', '--fail', '--silent', '--show-error', '--max-time', '30',
                                        'https://registry.npmjs.org/' + NAME])
    ancestor = subprocess.run(['git', 'merge-base', '--is-ancestor', 'HEAD',
                               'refs/remotes/origin/master']).returncode == 0
    check(os.environ, json.loads(Path('package.json').read_text()), json.loads(registry), ancestor)
