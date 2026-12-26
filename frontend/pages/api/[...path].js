// On Vercel, /api calls run the Express app from the backend folder.
import server from '../../../backend/index.js';

export const config = { api: { bodyParser: false, externalResolver: true } };
export default function handler(req, res) { return server(req, res); }
