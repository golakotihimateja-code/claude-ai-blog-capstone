import { createApp } from './app.js';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT) || 3000;

const options = {};
if (process.env.DATA_FILE) options.dataFile = process.env.DATA_FILE;

createApp(options).listen(port, host, () => {
  console.log(`AI Blog running at http://${host}:${port}`);
});
