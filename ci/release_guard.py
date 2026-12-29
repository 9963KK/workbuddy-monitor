"""Read-only preflight for a newly created stable or numbered alpha release tag."""
import json
import os
from pathlib import Path
import re
import subprocess

NAME = 'workbuddy-monitor'
REPO = '9963KK/' + NAME
VERSION = r'(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)'
ALPHA = rf'({VERSION})-alpha\.([1-9][0-9]*)'


def version_tuple(value):
    return tuple(map(int, value.split('.')))


def check(env, package, registry, ancestor):
    version = package['version']
    stable = re.fullmatch(VERSION, version)
    alpha = re.fullmatch(ALPHA, version)
    if not (env['GITHUB_REPOSITORY'] == REPO and env['GITHUB_EVENT_NAME'] == 'push'
            and ancestor and (stable or alpha)
            and env['GITHUB_REF'] == 'refs/tags/v' + version):
        raise ValueError('Expected a matching stable or numbered alpha version tag on master')
    if (package['name'] != NAME or package['repository']['url'] != 'git+https://github.com/' + REPO + '.git'
            or package['publishConfig'] != {'access': 'public', 'registry': 'https://registry.npmjs.org/'}):
        raise ValueError('Unexpected publication target')
    latest = registry['dist-tags']['latest']
    versions = registry['versions']
    if (registry['name'] != NAME or not isinstance(versions, dict) or latest not in versions
            or version in versions or not re.fullmatch(VERSION, latest)):
        raise ValueError('Require an unpublished version and valid stable npm latest')
    if stable:
        if version_tuple(version) <= version_tuple(latest):
            raise ValueError('Require a stable version newer than npm latest')
        return 'latest'
    base, sequence = alpha.groups()
    if base != latest:
        raise ValueError('Alpha base must match current stable latest')
    previous = registry['dist-tags'].get('alpha')
    if previous is not None:
        match = re.fullmatch(ALPHA, previous)
        if not match or previous not in versions or (version_tuple(base), int(sequence)) <= (version_tuple(match[1]), int(match[2])):
            raise ValueError('Require a newer alpha than the current alpha tag')
    return 'alpha'


if __name__ == '__main__':
    registry = subprocess.check_output(['curl', '--fail', '--silent', '--show-error', '--max-time', '30',
                                        'https://registry.npmjs.org/' + NAME])
    ancestor = subprocess.run(['git', 'merge-base', '--is-ancestor', 'HEAD',
                               'refs/remotes/origin/master']).returncode == 0
    tag = check(os.environ, json.loads(Path('package.json').read_text()), json.loads(registry), ancestor)
    if 'GITHUB_OUTPUT' in os.environ:
        with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
            print('dist_tag=' + tag, file=output)
