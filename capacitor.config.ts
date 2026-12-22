import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bizora.businessmanager',
  appName: 'Bizora',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
