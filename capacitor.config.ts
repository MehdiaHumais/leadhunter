import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.leadhunter.app',
  appName: 'LeadHunter',
  webDir: 'public', // Using 'public' because this is a Vanilla JS project
  server: {
    androidScheme: 'http',
    cleartext: true,
    allowNavigation: ['leadhunter.uk', '192.168.*']
  }
};

export default config;
