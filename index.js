/**
 * @format
 */

// Polyfills required by @solana/web3.js and the Mobile Wallet Adapter on
// React Native. These must be imported before anything else.
import 'react-native-get-random-values';
import 'react-native-url-polyfill/auto';
import {Buffer} from 'buffer';
global.Buffer = global.Buffer || Buffer;

import {AppRegistry} from 'react-native';
import App from './App';
import {name as appName} from './app.json';

AppRegistry.registerComponent(appName, () => App);
