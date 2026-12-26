import './env.js';
import { expireOffers } from './assign.js';
import { app } from './app.js';

if ((process.env.JWT_SECRET || '').length < 32) {
  console.error('JWT_SECRET is missing or too short. Run "npm run setup" first.');
  process.exit(1);
}
const port = Number(process.env.PORT) || 4000;
app.listen(port, (err) => {
  if (err) { console.error(err.message); process.exit(1); }
  console.log(`API running on http://localhost:${port}`);
});

const tick = async () => {
  try { await expireOffers(); } catch (e) { console.error('Could not check expired requests:', e.message); }
  setTimeout(tick, 1000);
};
tick();
