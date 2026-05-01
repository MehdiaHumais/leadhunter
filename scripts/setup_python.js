import { execSync } from 'child_process';
import { existsSync } from 'fs';

function setupPython() {
  console.log('Checking Python environment...');

  let pythonCmd = 'python';
  try {
    execSync('python --version', { stdio: 'ignore' });
  } catch (e) {
    try {
      execSync('python3 --version', { stdio: 'ignore' });
      pythonCmd = 'python3';
    } catch (e2) {
      console.error('Error: Python not found. Please install Python 3.9+');
      process.exit(0); // Exit gracefully so npm install doesn't fail completely
    }
  }

  console.log(`Using ${pythonCmd} to install dependencies...`);

  try {
    // Upgrade pip
    execSync(`${pythonCmd} -m pip install --upgrade pip`, { stdio: 'inherit' });

    // Install requirements
    if (existsSync('requirements.txt')) {
      execSync(`${pythonCmd} -m pip install -r requirements.txt`, { stdio: 'inherit' });
      console.log('✅ Python dependencies installed successfully.');
    } else {
      console.log('No requirements.txt found, skipping.');
    }
  } catch (error) {
    console.warn('Warning: Failed to install Python dependencies automatically.');
    console.warn('You may need to run "pip install -r requirements.txt" manually.');
  }
}

setupPython();
