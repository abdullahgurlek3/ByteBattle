import { createDatabase } from './db.js';
import { seedDatabase } from './seed.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 4000);
const db = createDatabase();
seedDatabase(db);

const app = createApp(db);
app.listen(PORT, () => {
  console.log(`ByteBattle API listening on http://localhost:${PORT}`);
});
