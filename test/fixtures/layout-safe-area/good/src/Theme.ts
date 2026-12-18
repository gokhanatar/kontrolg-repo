import { StatusBar } from '@capacitor/status-bar';

export const applyTheme = (dark: boolean) => StatusBar.setStyle({ style: dark ? 'DARK' : 'LIGHT' });
