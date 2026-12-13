const {
  withPodfile,
  withXcodeProject,
} = require('@expo/config-plugins');

const deploymentTarget = '15.1';

module.exports = function withIosDeploymentTarget(config) {
  config = withPodfile(config, (config) => {
    const contents = config.modResults.contents;
    const marker = 'withIosDeploymentTarget';

    if (!contents.includes(marker)) {
      config.modResults.contents = contents.replace(
        'post_install do |installer|',
        `post_install do |installer|
    # ${marker}
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_settings|
        build_settings.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${deploymentTarget}'
      end
    end`
      );
    }

    return config;
  });

  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const configurationLists = project.hash.project.objects.XCConfigurationList;
    const buildConfigurations =
      project.hash.project.objects.XCBuildConfiguration;

    Object.values(project.pbxNativeTargetSection()).forEach((target) => {
      if (!target || typeof target !== 'object' || !target.name) {
        return;
      }

      const configurationList = configurationLists[target.buildConfigurationList];

      configurationList?.buildConfigurations?.forEach((configuration) => {
        const buildConfiguration = buildConfigurations[configuration.value];
        if (buildConfiguration) {
          buildConfiguration.buildSettings.IPHONEOS_DEPLOYMENT_TARGET =
            deploymentTarget;
        }
      });
    });

    return config;
  });
};
