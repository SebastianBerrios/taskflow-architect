import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './shared/http/configure-app.js';
import { loadConfig } from './shared/infrastructure/config.js';

const config = loadConfig();
const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), {
  bufferLogs: true,
});
configureApp(app, config);
await app.listen(config.port, '0.0.0.0');
