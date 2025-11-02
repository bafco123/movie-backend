const express = require('express');
const cors = require('cors');
const axios = require('axios');
const admin = require('firebase-admin');
const bodyParser = require('body-parser');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Initialize Firebase Admin SDK
// BEFORE RUN: set GOOGLE_APPLICATION_CREDENTIALS to the path of your service account JSON
// Example: export GOOGLE_APPLICATION_CREDENTIALS="./serviceAccountKey.json"
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.applicationDefault()
  });
}
const db = admin.firestore();

// OMDb proxy (so api key isn't exposed to frontend)
const OMDB_KEY = process.env.OMDB_API_KEY || '<f77db80e>';

app.get('/api/search', async (req, res) => {
  try {
    const q = req.query.q;
    if (!q) return res.status(400).json({ error: 'Missing q param' });
    const r = await axios.get(`http://www.omdbapi.com/`, {
      params: { s: q, apikey: OMDB_KEY, type: 'movie' }
    });
    res.json(r.data);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'OMDb search failed' });
  }
});

app.get('/api/movie/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const r = await axios.get(`http://www.omdbapi.com/`, {
      params: { i: id, apikey: OMDB_KEY, plot: 'full' }
    });
    res.json(r.data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'OMDb fetch failed' });
  }
});

// Reviews CRUD
const reviewsCol = db.collection('reviews');

app.post('/api/reviews', async (req, res) => {
  try {
    const { movieId, title, reviewer, rating, comment, poster } = req.body;
    const doc = await reviewsCol.add({
      movieId, title, reviewer, rating: Number(rating), comment, poster,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    const saved = await doc.get();
    res.json({ id: doc.id, ...saved.data() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to add review' });
  }
});

app.get('/api/reviews', async (req, res) => {
  try {
    const snapshot = await reviewsCol.orderBy('createdAt', 'desc').get();
    const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to get reviews' });
  }
});

app.get('/api/reviews/movie/:movieId', async (req, res) => {
  try {
    const snapshot = await reviewsCol.where('movieId', '==', req.params.movieId).orderBy('createdAt', 'desc').get();
    const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to get movie reviews' });
  }
});

app.put('/api/reviews/:id', async (req, res) => {
  try {
    const id = req.params.id;
    await reviewsCol.doc(id).update(req.body);
    const updated = await reviewsCol.doc(id).get();
    res.json({ id: updated.id, ...updated.data() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update review' });
  }
});

app.delete('/api/reviews/:id', async (req, res) => {
  try {
    const id = req.params.id;
    await reviewsCol.doc(id).delete();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete review' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));
