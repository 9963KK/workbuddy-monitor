"""A/B acceptance. Only npm acquisition has network access."""
import argparse
import concurrent.futures as cf
import json
import os
from pathlib import Path
import shutil
import subprocess as sp
import sys
import tempfile
import traceback

ROOT = Path(__file__).resolve().parent.parent
results = ROOT / 'acceptance-results'
results.mkdir(exist_ok=True)
OUT = Path(tempfile.mkdtemp(prefix='run-', dir=results))
AB = dict(A='49fb318219a965cdfd3fd091f7a2f4ab837d53ad', B='2d7b8b466dbeea75c69a72fd61677a28834235c9')
PREVIOUS = AB['B']
parser = argparse.ArgumentParser()
parser.add_argument('--candidate', help='trusted local commit to compare with A (default: historical B)')
parser.add_argument('--legacy-quota', action='store_true', help='test a historical candidate with two rings')
parser.add_argument('--legacy-surface', action='store_true', help='candidate is a legacy package (5 routes / 3 slots)')
parser.add_argument('--keep-package', action='store_true', help='retain the exact candidate tgz for CI verification')
args = parser.parse_args()
if args.keep_package and not args.candidate:
    parser.error('--keep-package requires --candidate')
candidate = args.candidate
VERSIONS = ['0.2.2', '0.2.2-rc.5', '0.2.3-alpha.4', '0.3.0-rc.2', '0.3.0-rc.3', '0.3.0-rc.4', '0.3.0-rc.5', '0.4.0-alpha.1', '0.4.0-rc.1', '0.4.0-rc.2', '0.4.1-alpha.1', '0.4.1-alpha.2', '0.3.0']
EXTRA = ['0.2.4-beta.1', '']
report = dict(inputs=AB, matrix=[], suites={}, fullWeb='BLOCKED: sockets disabled', desktop='SKIP: no desktop runtime')
issues = []
blocked = []
cache = os.environ.get('npm_config_cache', str(Path.home()/'.npm'))
node = shutil.which('node')


def execute(cwd, argv, online=False, timeout=50):
    env = dict(PATH=os.environ['PATH'], HOME=str(cwd), DSH_HOME=str(cwd/'.dsh'),
               XDG_CONFIG_HOME=str(cwd/'.config'), XDG_CACHE_HOME=str(cwd/'.cache'),
               CI='1', NO_COLOR='1', NO_UPDATE_NOTIFIER='1')
    if online:
        env.update({k: os.environ[k] for k in ('HTTPS_PROXY','HTTP_PROXY','NO_PROXY','NODE_EXTRA_CA_CERTS') if k in os.environ})
        env['npm_config_cache'] = cache
    else:
        argv = [sys.executable, ROOT/'acceptance/offline.py', node, *argv]
    return sp.run(argv, cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)


def npm(cwd, *args):
    return execute(cwd, ['npm', *args, '--ignore-scripts', '--no-audit', '--no-fund',
                        '--prefer-offline', '--fetch-retries=1', '--fetch-timeout=45000',
                        '--registry=https://registry.npmjs.org'], True, 420)


def must(p):
    if p.returncode:
        raise RuntimeError((p.stderr or p.stdout)[-1400:])
    return p.stdout.strip()


def init(d):
    d.mkdir(parents=True)
    (d/'package.json').write_text('{"private":true}')
    return d


def pack(work, key, sha):
    src = work/key
    src.mkdir()
    data = sp.check_output(['git', 'archive', sha], cwd=ROOT)
    sp.run(['tar', '-xf', '-'], cwd=src, input=data, check=True)
    return src/must(npm(src, 'pack', '--silent')).splitlines()[-1]


def check_cli(work, version, packs, row):
    cli = init(work/'cli')
    override = os.getenv('DSH_BIN_' + version.replace('.', '_').replace('-', '_'))
    if override:
        binary = Path(override).resolve(strict=True)
    else:
        package = '@deepseek-ai/dsh@' + version
        cached = npm(cli, 'install', '--offline', package)
        if cached.returncode:
            must(npm(cli, 'install', package))
        binary = cli/'node_modules/@deepseek-ai/dsh/lib/bin.js'
    row['cliSource'] = 'local override' if override else 'npm'
    if json.loads((binary.parents[1]/'package.json').read_text())['version'] != version:
        raise RuntimeError('CLI package version mismatch')
    gate = binary.parents[2]/'dsh-app-boot/src/plugin-compatibility.ts'
    if not gate.exists():
        blocked.append(version+' upstream gate source absent')
    else:
        # Node refuses TS under node_modules. Resolve semver from the same install.
        local = cli/'gate.mts'
        local.write_text(gate.read_text().replace("from 'semver'", "from '" +
            must(execute(cli, ['-p', 'require.resolve("semver",{paths:[' + json.dumps(str(gate.parent)) + ']})'])) + "'"))
        row['actualGate'] = json.loads(must(execute(cli, ['--input-type=module', '-e',
            """import {evaluatePluginCompatibility as gate} from './gate.mts'
import fs from 'node:fs'
console.log(JSON.stringify(process.argv.slice(2).map(file=>!gate(JSON.parse(fs.readFileSync(file)),{},process.argv[1]))))""",
            version, *[p.parent/'package.json' for p in packs.values()]])))
    for key in AB:
        home = work/('profile-'+key)
        home.mkdir()
        def run(*args):
            return execute(home, ['--require', ROOT/'acceptance/env.cjs', binary, *args])
        found = must(run('--version'))
        if version not in found:
            raise RuntimeError('unexpected CLI ' + found)
        row[key]['cli'] = 'PASS'
        must(run('web', '--dump-config'))
        profile = home/'.dsh/profiles/web'
        path = profile/'package.json'
        cfg = json.loads(path.read_text())
        cfg['dependencies']['workbuddy-monitor'] = '0.4.0'
        cfg['dsh']['profile']['bundles'].append('workbuddy-monitor')
        path.write_text(json.dumps(cfg))
        (profile/'node_modules').symlink_to(work/key/'node_modules', target_is_directory=True)
        dump = run('web', '--dump-config')
        (OUT/f'{version}-{key}.log').write_text(dump.stderr + dump.stdout)
        if 'incompatible' in dump.stderr:
            row[key]['diagnostic'] = dump.stderr.splitlines()[0][:350]
        row[key]['env'] = [x for x in dump.stderr.splitlines() if x.startswith('DSH_VERSION=')]
        if not row[key]['env']:
            blocked.append(version+' '+key+' missing environment observation')
        if dump.returncode == 0 and 'name: workbuddy-monitor' in dump.stdout and 'id: workbuddy-provider' in dump.stdout:
            row[key]['config'] = 'PASS'
        elif 'incompatible' in dump.stderr and 'workbuddy-monitor' in dump.stderr:
            row[key]['config'] = 'REJECT'
        else:
            row[key]['config'] = 'BLOCKED'
            blocked.append(version+' '+key+' dump-config: '+dump.stderr[-400:])


def matrix(version):
    row = dict(version=version, A={}, B={}, status='SKIP')
    try:
        if version in EXTRA:
            row['availability'] = 'synthetic'
            return row
        work = tmp/version
        work.mkdir()
        override = os.getenv('DSH_BIN_' + version.replace('.', '_').replace('-', '_'))
        if version not in available and not override:
            row['availability'] = 'not-available'
            if version not in ('0.2.2','0.3.0'):
                blocked.append(version + ' unexpectedly unavailable')
            return row
        row['availability'] = 'available'
        for key, packfile in packs.items():
            d = init(work/key)
            p = npm(d, 'install', '--strict-peer-deps', packfile, '@deepseek-ai/dsh-llm@'+version)
            (OUT/f'{version}-{key}-npm.log').write_text(p.stderr+p.stdout)
            if p.returncode == 0:
                row[key]['npm'] = 'PASS'
            elif 'ERESOLVE' in p.stderr:
                row[key]['npm'] = 'REJECT'
                # Isolate the runtime check from npm's separate prerelease policy.
                must(npm(d, 'install', '--legacy-peer-deps', packfile, '@deepseek-ai/dsh-llm@'+version))
            else:
                raise RuntimeError(p.stderr[-1000:])
        check_cli(work, version, packs, row)
    except Exception as exc:
        row['error'] = str(exc)
        blocked.append(version+' '+str(exc))
    finally:
        if version and version not in EXTRA:
            shutil.rmtree(tmp/version, ignore_errors=True)
    return row


def main():
    global packs, tmp, available
    tmp = Path(directory)
    report['node'] = must(execute(tmp,['-v']))
    report['npm'] = must(npm(tmp,'--version'))
    if candidate:
        AB['B'] = sp.check_output(['git','rev-parse','--verify','--end-of-options',
                                  candidate+'^{commit}'],cwd=ROOT,text=True).strip()
    packs = {k:pack(tmp,k,sha) for k,sha in AB.items()}
    if args.keep_package:
        shutil.copyfile(packs['B'], OUT/'candidate.tgz')
    controls = {'previous':pack(tmp,'previous',PREVIOUS)} if candidate else {}
    for key, path in {**packs, **controls}.items():
        home = init(tmp/('mock-'+key))
        must(npm(home,'install','--legacy-peer-deps',path,'semver@7.8.6','@deepseek-ai/schemastery@3.20.1','react@18.3.1','react-test-renderer@18.3.1'))
        shutil.copy(ROOT/'acceptance/check.mjs', home/'check.mjs')
        oracle = 'credits-only' if key == 'B' and candidate and not args.legacy_quota else 'historical'
        # 按明确的 specimen 角色传预期：固定历史对照包为 legacy；候选包默认 candidate。
        surface = 'candidate' if key == 'B' and candidate and not args.legacy_surface else 'legacy'
        suite = json.loads(must(execute(home,['check.mjs',json.dumps(VERSIONS+EXTRA),oracle,surface])))
        report['suites'][key] = suite
        for item in suite['tests']:
            print(key,item['status'],item['name'],item.get('error',''),flush=True)
            if item['status']=='FAIL' and (key=='B' or item['name']=='no unexpected transport'):
                issues.append(key+' '+item['name'])
    available = json.loads(must(npm(tmp,'view','@deepseek-ai/dsh','versions','--json','--prefer-online')))
    with cf.ThreadPoolExecutor(max_workers=3) as pool:
        report['matrix'] = list(pool.map(matrix, VERSIONS+EXTRA))
    print('version | host A/B | npm A/B | badge A/B | CLI A/B | config A/B | result')
    for row in report['matrix']:
        v = row['version']
        for key in AB:
            row[key].update(report['suites'][key]['versions'][v])
        a,b = row['A'],row['B']
        reasons = []
        if row.get('availability')=='available' and 'actualGate' not in row:
            row.setdefault('error','upstream gate unavailable')
        if a['gate'] and not b['gate']:
            reasons.append('host range narrowed')
        if 'actualGate' in row and row['actualGate'] != [a['gate'],b['gate']]:
            reasons.append('upstream disagrees with oracle')
        if a.get('npm')=='PASS' and b.get('npm')=='REJECT':
            reasons.append('npm regression')
        if b.get('npm')=='REJECT' and b['gate']:
            reasons.append('npm rejects admitted candidate')
        if a.get('config')=='PASS' and b.get('config')=='REJECT':
            reasons.append('config regression')
        if b['gate'] and b['badge']=='unsupported':
            reasons.append('host accepts but self-check rejects')
        if b['badge']=='verified' and v!='0.2.2':
            reasons.append('unverified host labeled verified')
        if not v and b['badge']!='unknown':
            reasons.append('missing version not unknown')
        row['reasons'] = reasons
        issues.extend(v+' '+s for s in reasons)
        row['status'] = ('FAIL' if reasons else 'BLOCKED' if 'error' in row or any(r.get('config')=='BLOCKED' for r in [a,b])
                         else 'SKIP' if row.get('availability')=='not-available' else 'PASS')
        print(v or 'unknown', *['/'.join(str(x.get(f,'SKIP')) for x in [a,b]) for f in ['gate','npm','badge','cli','config']],row['status'],sep=' | ')
    # This control must always be the original failing pair, independent of the new B.
    control = report['suites']['previous' if candidate else 'B']['versions']
    negative = [dict(version=v,A=report['suites']['A']['versions'][v],B=control[v]) for v in control]
    report['negativeControl'] = dict(commit=PREVIOUS, matrix=negative)
    if not any(r['A']['gate'] and not r['B']['gate'] for r in negative if r['version']=='0.3.0-rc.3'):
        blocked.append('negative control not detected')
    if not any(r['B'].get('config')=='PASS' for r in report['matrix']):
        blocked.append('no candidate CLI config checked')


try:
    with tempfile.TemporaryDirectory(prefix='wb-accept-') as directory:
        main()
except Exception:
    blocked.append(traceback.format_exc()[-1600:])
report.update(failures=issues, blocked=blocked, status='FAIL' if issues else 'BLOCKED' if blocked else 'PASS')
(OUT/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
print(report['status'], *issues, *blocked, str(OUT/'report.json'), sep='\n')
sys.exit(1 if issues else 2 if blocked else 0)
