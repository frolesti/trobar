const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const plist = require('plist');
const xcode = require('xcode');
const plugin = require('../plugins/withNotificationContent');
const { compileModsAsync } = require('expo/config-plugins');
const root = path.resolve(__dirname, '..');
const targetName = 'TrobarNotificationContent';
const bundleIdentifier = 'com.trobar.app.notificationcontent';
const sources = path.join(root, 'plugins/notification-content');

test('EAS can discover the extension before prebuild without losing existing config', () => {
    const config = plugin({
        ios: { bundleIdentifier: 'com.trobar.app' },
        extra: { eas: { projectId: 'fixture', build: { experimental: { ios: {
            appExtensions: [{ targetName: 'OtherExtension', bundleIdentifier: 'com.trobar.app.other' }],
        } } } } },
    });
    assert.equal(config.extra.eas.projectId, 'fixture');
    assert.deepEqual(config.extra.eas.build.experimental.ios.appExtensions, [
        { targetName: 'OtherExtension', bundleIdentifier: 'com.trobar.app.other' },
        { targetName, bundleIdentifier },
    ]);
    assert(!require('../app.config.js')({ config: require('../app.json').expo }).plugins.includes('./plugins/withNotificationContent'));
});

test('native notification contract, readable content and branded font resources are declared', () => {
    const info = plist.parse(fs.readFileSync(path.join(sources, 'Info.plist'), 'utf8'));
    assert.equal(info.NSExtension.NSExtensionPointIdentifier, 'com.apple.usernotifications.content-extension');
    assert.equal(info.NSExtension.NSExtensionMainStoryboard, 'MainInterface');
    const attrs = info.NSExtension.NSExtensionAttributes;
    assert.equal(attrs.UNNotificationExtensionCategory, 'TROBAR_EXPANDED');
    assert.equal(attrs.UNNotificationExtensionInitialContentSizeRatio, 0.5);
    assert.equal(attrs.UNNotificationExtensionDefaultContentHidden, true);
    assert.equal(attrs.UNNotificationExtensionUserInteractionEnabled, true);
    const swift = fs.readFileSync(path.join(sources, 'NotificationViewController.swift'), 'utf8');
    for (const token of ['UNNotificationContentExtension', 'content.title', 'content.subtitle', 'content.body',
        'UIFontMetrics', 'adjustsFontForContentSizeCategory = true', 'numberOfLines = 0', 'UIScrollView',
        'Barlow-Regular', 'Barlow-SemiBold']) assert(swift.includes(token), token);
    assert.doesNotMatch(swift, /minimumScaleFactor|adjustsFontSizeToFitWidth|URLSession/);
    for (const font of ['Barlow_400Regular.ttf', 'Barlow_600SemiBold.ttf']) {
        assert(fs.existsSync(path.join(root, 'assets/web/fonts', font)));
    }
    const rgb = [122, 0, 51].map(v => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const ratio = 1.05 / (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] + 0.05);
    assert(ratio >= 4.5);
});

test('Expo 58 project gains one embedded target with source, storyboard reference and fonts', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'trobar-content-'));
    try {
        const archive = require.resolve('expo/template.tgz');
        execFileSync('tar', ['-xzf', archive, '-C', temp, 'package/ios/HelloWorld.xcodeproj/project.pbxproj']);
        const projectPath = path.join(temp, 'package/ios/HelloWorld.xcodeproj/project.pbxproj');
        const project = xcode.project(projectPath);
        project.parseSync();
        plugin.addTarget(project, bundleIdentifier, '1.0.0', '8');
        plugin.addTarget(project, bundleIdentifier, '1.0.0', '8');
        const objects = project.hash.project.objects;
        const matches = Object.entries(objects.PBXNativeTarget).filter(([id, value]) =>
            !id.endsWith('_comment') && String(value.name).replaceAll('"', '') === targetName);
        assert.equal(matches.length, 1);
        const [id, target] = matches[0];
        assert.equal(target.productType, '"com.apple.product-type.app-extension"');
        const configurations = objects.XCConfigurationList[target.buildConfigurationList].buildConfigurations;
        for (const c of configurations) {
            const settings = objects.XCBuildConfiguration[c.value].buildSettings;
            assert.equal(settings.PRODUCT_BUNDLE_IDENTIFIER, `"${bundleIdentifier}"`);
            assert.equal(settings.INFOPLIST_FILE, `"${targetName}/Info.plist"`);
            assert.equal(settings.APPLICATION_EXTENSION_API_ONLY, 'YES');
            assert.equal(settings.MARKETING_VERSION, '1.0.0');
            assert.equal(settings.CURRENT_PROJECT_VERSION, '8');
        }
        const paths = type => {
            const ref = target.buildPhases.find(p => objects[type]?.[p.value]);
            return objects[type][ref.value].files.map(file => {
                const build = objects.PBXBuildFile[file.value];
                return objects.PBXFileReference[build.fileRef].path.replaceAll('"', '');
            });

        };
        assert.deepEqual(paths('PBXSourcesBuildPhase'), ['NotificationViewController.swift']);
        assert.deepEqual(paths('PBXResourcesBuildPhase'), ['MainInterface.storyboard', 'Barlow_400Regular.ttf', 'Barlow_600SemiBold.ttf']);
        const group = Object.values(objects.PBXGroup).find(g => g?.name === targetName);
        const storyboard = group.children.find(child => child.comment === 'MainInterface.storyboard');
        assert.equal(objects.PBXFileReference[storyboard.value].lastKnownFileType, 'file.storyboard');
        const host = project.getFirstTarget().firstTarget;
        assert(host.dependencies.some(dep => objects.PBXTargetDependency[dep.value].target === id));
        const embeds = host.buildPhases.filter(phase => phase.comment === 'Embed App Extensions');
        assert.equal(embeds.length, 1);
        const copy = objects.PBXCopyFilesBuildPhase[embeds[0].value];
        assert.equal(copy.dstSubfolderSpec, 13);
        assert.equal(copy.files.filter(file => objects.PBXBuildFile[file.value].fileRef === target.productReference).length, 1);
        fs.writeFileSync(projectPath, project.writeSync());
        const reread = xcode.project(projectPath);
        assert.doesNotThrow(() => reread.parseSync());
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
    }
});

test('real Expo iOS mods copy extension assets and remain idempotent on repeated execution', async () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'trobar-content-mods-'));
    try {
        execFileSync('tar', ['-xzf', require.resolve('expo/template.tgz'), '-C', temp, 'package/ios']);
        const fixture = path.join(temp, 'package');
        fs.cpSync(sources, path.join(fixture, 'plugins/notification-content'), { recursive: true });
        const fonts = path.join(fixture, 'assets/web/fonts');
        fs.mkdirSync(fonts, { recursive: true });
        for (const font of ['Barlow_400Regular.ttf', 'Barlow_600SemiBold.ttf']) {
            fs.copyFileSync(path.join(root, 'assets/web/fonts', font), path.join(fonts, font));
        }
        const makeConfig = version => plugin({ name: 'troBar', slug: 'fixture', version, ios: { bundleIdentifier: 'com.trobar.app' } });
        await compileModsAsync(makeConfig('1.0.0'), { projectRoot: fixture, platforms: ['ios'] });
        await compileModsAsync(makeConfig('1.0.1'), { projectRoot: fixture, platforms: ['ios'] });
        const generated = path.join(fixture, 'ios', targetName);
        for (const file of ['Info.plist', 'MainInterface.storyboard', 'NotificationViewController.swift', 'Barlow_400Regular.ttf', 'Barlow_600SemiBold.ttf']) {
            assert(fs.existsSync(path.join(generated, file)), file);
        }
        const project = xcode.project(path.join(fixture, 'ios/HelloWorld.xcodeproj/project.pbxproj'));
        project.parseSync();
        const objects = project.hash.project.objects;
        const targets = Object.entries(objects.PBXNativeTarget).filter(([id, value]) =>
            !id.endsWith('_comment') && String(value.name).replaceAll('"', '') === targetName);
        assert.equal(targets.length, 1);
        const configs = objects.XCConfigurationList[targets[0][1].buildConfigurationList].buildConfigurations;
        for (const config of configs) assert.equal(objects.XCBuildConfiguration[config.value].buildSettings.MARKETING_VERSION, '1.0.1');
        assert.equal(project.getFirstTarget().firstTarget.buildPhases.filter(phase => phase.comment === 'Embed App Extensions').length, 1);
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
    }
});
