import { render } from 'preact';
import './app/styles.css';
import { App } from './app/App';
import { startTheme } from './app/theme';
import { startRouter } from './app/router';
import { startPWA } from './app/pwa';
import { loadUserData } from './app/state';

startTheme();
startRouter();
startPWA();
void loadUserData();
render(<App />, document.getElementById('app')!);
