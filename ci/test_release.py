import unittest
from release_guard import check, NAME, REPO


class ReleaseTest(unittest.TestCase):
    def test_release_policy(self):
        env = dict(GITHUB_REPOSITORY=REPO, GITHUB_EVENT_NAME='push', GITHUB_REF='refs/tags/v1.2.3')
        package = dict(name=NAME, version='1.2.3', repository={'url': 'git+https://github.com/' + REPO + '.git'},
                       publishConfig={'access': 'public', 'registry': 'https://registry.npmjs.org/'})
        registry = {'name': NAME, 'versions': {'1.2.2': {}}, 'dist-tags': {'latest': '1.2.2'}}
        self.assertEqual(check(env, package, registry, True), 'latest')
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


    def test_alpha_release_policy(self):
        env = dict(GITHUB_REPOSITORY=REPO, GITHUB_EVENT_NAME='push', GITHUB_REF='refs/tags/v0.5.3-alpha.1')
        package = dict(name=NAME, version='0.5.3-alpha.1', repository={'url': 'git+https://github.com/' + REPO + '.git'},
                       publishConfig={'access': 'public', 'registry': 'https://registry.npmjs.org/'})
        registry = {'name': NAME, 'versions': {'0.5.3': {}}, 'dist-tags': {'latest': '0.5.3'}}
        self.assertEqual(check(env, package, registry, True), 'alpha')
        for version in ['0.5.3-alpha.0', '0.5.3-alpha.01', '0.5.2-alpha.1', '0.5.4-alpha.1', '0.5.3-rc.1', '0.5.3-alpha.1+build', '0.5.3']:
            with self.subTest(version=version), self.assertRaises(ValueError):
                check(dict(env, GITHUB_REF='refs/tags/v' + version), dict(package, version=version), registry, True)
        with self.assertRaises(ValueError):
            check(dict(env, GITHUB_REF='refs/tags/v0.5.3'), package, registry, True)
        with self.assertRaises(ValueError):
            check(env, package, registry, False)
        with self.assertRaises(ValueError):
            check(env, package, dict(registry, versions={'0.5.3': {}, '0.5.3-alpha.1': {}}), True)
        prior = dict(registry, versions={'0.5.3': {}, '0.5.3-alpha.2': {}},
                     **{'dist-tags': {'latest': '0.5.3', 'alpha': '0.5.3-alpha.2'}})
        with self.assertRaises(ValueError):
            check(env, package, prior, True)
        self.assertEqual(check(dict(env, GITHUB_REF='refs/tags/v0.5.3-alpha.3'),
                               dict(package, version='0.5.3-alpha.3'), prior, True), 'alpha')
