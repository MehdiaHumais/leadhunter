import { platform } from 'os';

function setupBrowserDeps() {
  if (platform() !== 'linux') {
    console.log(`System is ${platform()}. Skipping Linux-specific browser dependency installation.`);
    console.log('On Windows, ensure you have Google Chrome installed.');
    return;
  }

  console.log('Linux detected. Please run the original bash script if needed:');
  console.log('bash ./scripts/install_browser_deps.sh');
}

setupBrowserDeps();
