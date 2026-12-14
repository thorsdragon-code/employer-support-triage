import { configuration } from './transport.js';
import { createApp } from './app.js';

const config = configuration(process.env);
const host = process.env.CONTAINER_BIND === '1' ? '0.0.0.0' : '127.0.0.1';
const port = 3000;
createApp(config).listen(port, host, () => {
  console.info('Employer Support Triage | ' + config.mode + ' | http://127.0.0.1:' + port);
});
