import app from './app';
import { env } from './config/env';

app.listen(env.port, () => {
  console.log(`Calendar & Task Management API running at http://localhost:${env.port}`);
});
