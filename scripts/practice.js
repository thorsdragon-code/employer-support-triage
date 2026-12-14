import { createApp } from '../server/app.js';
import { fixtures } from '../server/fixtures.js';
import { playback } from './playback.js';

const app = createApp({ mode: 'offline-fixture' }, { cases: [...fixtures, ...playback()] });
app.listen(3000, '127.0.0.1', () =>
  console.log('Offline fixture practice • http://127.0.0.1:3000 • T01–T05 and H01–H24'),
);
