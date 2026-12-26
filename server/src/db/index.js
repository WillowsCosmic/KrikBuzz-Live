import pg from 'pg';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('localhost') ? false : { rejectUnauthorized: false },
});

export async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      name VARCHAR(120) NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'fan',
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS matches (
      id VARCHAR(64) PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      team_a VARCHAR(100) NOT NULL,
      team_b VARCHAR(100) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'live',
      current_innings INT NOT NULL DEFAULT 1,
      target_runs INT DEFAULT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS balls (
      id SERIAL PRIMARY KEY,
      match_id VARCHAR(64) REFERENCES matches(id) ON DELETE CASCADE,
      seq INT NOT NULL,
      innings INT NOT NULL,
      over_num INT NOT NULL,
      ball_in_over INT NOT NULL,
      is_legal BOOLEAN NOT NULL DEFAULT TRUE,
      runs INT NOT NULL DEFAULT 0,
      extras_type VARCHAR(20) DEFAULT NULL,
      is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
      wicket_type VARCHAR(50) DEFAULT NULL,
      batter VARCHAR(120) NOT NULL,
      bowler VARCHAR(120) NOT NULL,
      commentary TEXT DEFAULT NULL,
      created_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(match_id, seq)
    );

    CREATE TABLE IF NOT EXISTS predictions (
      id SERIAL PRIMARY KEY,
      match_id VARCHAR(64) REFERENCES matches(id) ON DELETE CASCADE,
      user_id INT REFERENCES users(id) ON DELETE CASCADE,
      innings INT NOT NULL,
      over_num INT NOT NULL,
      bucket VARCHAR(10) NOT NULL,
      points_awarded INT DEFAULT NULL,
      created_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(match_id, user_id, innings, over_num)
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id SERIAL PRIMARY KEY,
      match_id VARCHAR(64) REFERENCES matches(id) ON DELETE CASCADE,
      user_id INT REFERENCES users(id) ON DELETE CASCADE,
      user_name VARCHAR(120) NOT NULL,
      text TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // Ensure the required 'demo' match always exists
  await pool.query(`
    INSERT INTO matches (id, title, team_a, team_b, status, current_innings)
    VALUES ('demo', 'India vs Australia · T20 Thriller', 'IND', 'AUS', 'live', 1)
    ON CONFLICT (id) DO NOTHING;
  `);

  const adminHash = await bcrypt.hash('Admin123!', 10);
  await pool.query(
    `INSERT INTO users (email, password_hash, name, role)
     VALUES ('admin@krikbuzz.live', $1, 'Match Admin', 'admin')
     ON CONFLICT (email) DO NOTHING;`,
    [adminHash]
  );


  console.log('Database tables initialized & demo match ready.');
}
