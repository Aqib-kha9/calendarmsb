import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { connectDB } from './config/db';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/authRoutes';
import dashboardRoutes from './routes/dashboardRoutes';
import taskRoutes from './routes/taskRoutes';
import meetingRoutes from './routes/meetingRoutes';
import reminderRoutes from './routes/reminderRoutes';
import cronRoutes from './routes/cronRoutes';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigin === '*' ? '*' : env.corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

// Health check (works even before DB connects so Vercel deployment status is visible)
app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'Calendar & Task Management API (Dayflow)',
    version: '1.0.0',
    endpoints: [
      '/api/health',
      '/api/auth',
      '/api/dashboard/summary',
      '/api/tasks',
      '/api/meetings',
      '/api/reminders',
      '/api/cron/reminders',
    ],
  });
});

app.get('/api/health', async (_req, res) => {
  try {
    await connectDB();
    res.json({
      success: true,
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      status: 'degraded',
      database: 'disconnected',
      message: err instanceof Error ? err.message : 'Database connection error',
    });
  }
});

// Connect MongoDB before API routes (cached across serverless invocations)
app.use('/api', async (_req, _res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/meetings', meetingRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/cron', cronRoutes);

app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.use(errorHandler);

export default app;
