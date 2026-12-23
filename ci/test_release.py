import unittest
from release_guard import check, NAME, REPO


class ReleaseTest(unittest.TestCase):
    def test_release_policy(self):
        env = dict(GITHUB_REPOSITORY=REPO, GITHUB_EVENT_NAME='push', GITHUB_REF='refs/tags/v1.2.3')
        package = dict(name=NAME, version='1.2.3', repository={'url': 'git+https://github.com/' + REPO + '.git'},
                       publishConfig={'access': 'public', 'registry': 'https://registry.npmjs.org/'})
        registry = {'name': NAME, 'versions': {'1.2.2': {}}, 'dist-tags': {'latest': '1.2.2'}}
        check(env, package, registry, True)
        for ref in ['refs/heads/master', 'refs/heads/v1.2.3', 'refs/tags/v1.2.4',
                    'refs/tags/1.2.3', 'refs/tags/v1.2.3-rc.1', 'refs/tags/v01.2.3']:
            with self.subTest(ref=ref), self.assertRaises(ValueError):
                check(dict(env, GITHUB_REF=ref), package, registry, True)
        for version in ['01.2.3', '1.2.3-rc.1', '1.2.2', '1.2.1', '1.2.3+build']:
            with self.subTest(version=version), self.assertRaises(ValueError):
                check(dict(env, GITHUB_REF='refs/tags/v' + version), dict(package, version=version), registry, True)
        for change in [dict(GITHUB_EVENT_NAME='pull_request'), dict(GITHUB_REPOSITORY='fork/' + NAME)]:
            with self.assertRaises(ValueError):
                check({**env, **change}, package, registry, True)
        with self.assertRaises(ValueError):
            check(env, package, registry, False)
        with self.assertRaises(ValueError):
            check(env, package, dict(registry, versions={'1.2.2': {}, '1.2.3': {}}), True)
        with self.assertRaises(ValueError):
            check(env, dict(package, name='other'), registry, True)
