import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDB } from './db/index.js';
import { initWebSocketHub } from './services/wsHub.js';
import { startDemoSimulator } from './services/simulator.js';
import authRoutes from './routes/auth.js';
import matchRoutes from './routes/matches.js';
import predictionRoutes from './routes/predictions.js';
import chatRoutes from './routes/chat.js';
import askRoutes from './routes/ask.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Required contract health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/matches', predictionRoutes);
app.use('/api/matches', chatRoutes);
app.use('/api/matches', askRoutes);

const server = http.createServer(app);
initWebSocketHub(server);

const PORT = process.env.PORT || 5000;

initDB()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Krikbuzz Live server running on http://localhost:${PORT}`);
      startDemoSimulator();
    });
  })
  .catch((err) => {
    console.error('Failed to initialize DB:', err);
    process.exit(1);
  });
