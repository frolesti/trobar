const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod, withXcodeProject } = require('expo/config-plugins');

const TARGET = 'TrobarNotificationContent';
const FILES = ['NotificationViewController.swift', 'MainInterface.storyboard', 'Info.plist'];
const FONTS = ['Barlow_400Regular.ttf', 'Barlow_600SemiBold.ttf'];

function addTarget(project, bundleIdentifier, version, buildNumber) {
    const targets = project.pbxNativeTargetSection();
    const existing = Object.entries(targets).find(([key, target]) =>
        !key.endsWith('_comment') && String(target.name).replace(/^"|"$/g, '') === TARGET);
    if (existing) {
        const objects = project.hash.project.objects;
        const list = objects.XCConfigurationList[existing[1].buildConfigurationList];
        for (const entry of list.buildConfigurations) {
            const settings = objects.XCBuildConfiguration[entry.value].buildSettings;
            settings.PRODUCT_BUNDLE_IDENTIFIER = `"${bundleIdentifier}"`;
            if (version) settings.MARKETING_VERSION = version;
            if (buildNumber) settings.CURRENT_PROJECT_VERSION = buildNumber;
        }
        return project;
    }

    // The Expo template may not yet have any target-dependency sections.
    const objects = project.hash.project.objects;
    objects.PBXContainerItemProxy ||= {};
    objects.PBXTargetDependency ||= {};
    const app = project.getFirstTarget();
    const oldPhases = new Set(app.firstTarget.buildPhases.map(phase => phase.value));
    const target = project.addTarget(TARGET, 'app_extension', TARGET, bundleIdentifier);
    const extension = target.pbxNativeTarget;

    // xcode.addTarget embeds in the first phase named "Copy Files", even if
    // it belonged to another feature. Move it into its newly created phase.
    const copyRef = app.firstTarget.buildPhases.find(phase => !oldPhases.has(phase.value));
    const copyPhase = objects.PBXCopyFilesBuildPhase[copyRef.value];
    const productBuild = Object.entries(objects.PBXBuildFile).find(([key, value]) =>
        !key.endsWith('_comment') && value.fileRef === extension.productReference);
    if (!productBuild) throw new Error('No s’ha creat el producte de l’extensió.');
    for (const phase of Object.values(objects.PBXCopyFilesBuildPhase)) {
        if (phase && typeof phase === 'object' && Array.isArray(phase.files)) {
            phase.files = phase.files.filter(file => file.value !== productBuild[0]);
        }
    }
    copyPhase.files.push({ value: productBuild[0], comment: `${TARGET}.appex in Embed App Extensions` });
    copyPhase.name = '"Embed App Extensions"';
    copyRef.comment = 'Embed App Extensions';
    objects.PBXCopyFilesBuildPhase[`${copyRef.value}_comment`] = 'Embed App Extensions';

    const group = project.addPbxGroup([...FILES, ...FONTS], TARGET, TARGET);
    for (const child of group.pbxGroup.children) {
        const file = objects.PBXFileReference[child.value];
        if (child.comment === 'MainInterface.storyboard') file.lastKnownFileType = 'file.storyboard';
        if (FONTS.includes(child.comment)) file.lastKnownFileType = 'file';
    }
    project.addToPbxGroup(group.uuid, project.getFirstProject().firstProject.mainGroup);
    project.addBuildPhase(['NotificationViewController.swift'], 'PBXSourcesBuildPhase', 'Sources', target.uuid);
    project.addBuildPhase(['MainInterface.storyboard', ...FONTS], 'PBXResourcesBuildPhase', 'Resources', target.uuid);
    project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid);

    const list = objects.XCConfigurationList[extension.buildConfigurationList];
    const appList = objects.XCConfigurationList[app.firstTarget.buildConfigurationList];
    for (const entry of list.buildConfigurations) {
        const build = objects.XCBuildConfiguration[entry.value];
        const hostEntry = appList.buildConfigurations.find(item => item.comment === entry.comment);
        const host = objects.XCBuildConfiguration[hostEntry.value].buildSettings;
        Object.assign(build.buildSettings, {
            INFOPLIST_FILE: `"${TARGET}/Info.plist"`,
            APPLICATION_EXTENSION_API_ONLY: 'YES',
            SWIFT_VERSION: '5.0',
            IPHONEOS_DEPLOYMENT_TARGET: host.IPHONEOS_DEPLOYMENT_TARGET || '16.4',
            TARGETED_DEVICE_FAMILY: '"1,2"',
            CURRENT_PROJECT_VERSION: buildNumber || host.CURRENT_PROJECT_VERSION || '1',
            MARKETING_VERSION: version || host.MARKETING_VERSION || '1.0',
        });
    }
    return project;
}

function withNotificationContent(config) {
    const bundleIdentifier = `${config.ios.bundleIdentifier}.notificationcontent`;
    const eas = config.extra?.eas || {};
    const build = eas.build || {};
    const experimental = build.experimental || {};
    const ios = experimental.ios || {};
    const others = (ios.appExtensions || []).filter(extension => extension.targetName !== TARGET);
    config.extra = { ...config.extra, eas: { ...eas, build: { ...build, experimental: {
        ...experimental, ios: { ...ios, appExtensions: [...others, { targetName: TARGET, bundleIdentifier }] },
    } } } };

    config = withDangerousMod(config, ['ios', async result => {
        const destination = path.join(result.modRequest.platformProjectRoot, TARGET);
        fs.mkdirSync(destination, { recursive: true });
        for (const name of FILES) {
            fs.copyFileSync(path.join(result.modRequest.projectRoot, 'plugins', 'notification-content', name), path.join(destination, name));
        }
        for (const name of FONTS) {
            fs.copyFileSync(path.join(result.modRequest.projectRoot, 'assets', 'web', 'fonts', name), path.join(destination, name));
        }
        return result;
    }]);
    return withXcodeProject(config, result => {
        addTarget(result.modResults, bundleIdentifier, result.version, result.ios?.buildNumber);
        return result;
    });
}

module.exports = withNotificationContent;
module.exports.addTarget = addTarget;
