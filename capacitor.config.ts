import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.pharmailaka.app',
  appName: 'Pharmailaka',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
