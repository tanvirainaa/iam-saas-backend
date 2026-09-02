import { app } from './app';
import { env } from './config/env';

app.listen(env.port, () => {
  console.log(`IAM SaaS backend listening on port ${env.port}`);
  console.log(`Swagger docs: http://localhost:${env.port}/api-docs`);
});
