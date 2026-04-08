const express = require('express');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.DB_PATH || '/data/albums.json';
const UPLOADS_DIR = process.env.UPLOADS_DIR || '/data/uploads';

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(UPLOADS_DIR));

// Ensure directories exist
if (!fs.existsSync(path.dirname(DB_PATH))) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Initialize database
if (!fs.existsSync(DB_PATH)) {
  fs.writeFileSync(DB_PATH, JSON.stringify({ albums: [] }, null, 2));
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  }
});

const upload = multer({ 
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Helper functions
function readDB() {
  const data = fs.readFileSync(DB_PATH, 'utf8');
  return JSON.parse(data);
}

function writeDB(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// Middleware for logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  next();
});

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'Photo Album API is running' });
});

// Create new album
app.post('/api/albums', (req, res) => {
  try {
    const { name, creatorName } = req.body;
    
    if (!name || !creatorName) {
      return res.status(400).json({ error: 'Name and creator name are required' });
    }

    const db = readDB();
    const album = {
      id: uuidv4(),
      name,
      creatorName,
      shareCode: uuidv4().substring(0, 8),
      photos: [],
      createdAt: new Date().toISOString()
    };

    db.albums.push(album);
    writeDB(db);

    console.log(`Album created: ${album.name} (${album.shareCode})`);
    res.json({ album });
  } catch (error) {
    console.error('Error creating album:', error);
    res.status(500).json({ error: 'Failed to create album' });
  }
});

// Get album by share code
app.get('/api/albums/:shareCode', (req, res) => {
  try {
    const { shareCode } = req.params;
    const db = readDB();
    const album = db.albums.find(a => a.shareCode === shareCode);

    if (!album) {
      return res.status(404).json({ error: 'Album not found' });
    }

    res.json({ album });
  } catch (error) {
    console.error('Error fetching album:', error);
    res.status(500).json({ error: 'Failed to fetch album' });
  }
});

// Upload photo to album
app.post('/api/albums/:shareCode/photos', upload.single('photo'), (req, res) => {
  try {
    const { shareCode } = req.params;
    const { uploaderName } = req.body;
    
    if (!req.file) {
      return res.status(400).json({ error: 'No photo uploaded' });
    }

    if (!uploaderName) {
      return res.status(400).json({ error: 'Uploader name is required' });
    }

    const db = readDB();
    const album = db.albums.find(a => a.shareCode === shareCode);

    if (!album) {
      return res.status(404).json({ error: 'Album not found' });
    }

    const photo = {
      id: uuidv4(),
      filename: req.file.filename,
      originalName: req.file.originalname,
      uploaderName,
      uploadedAt: new Date().toISOString(),
      url: `/uploads/${req.file.filename}`
    };

    album.photos.push(photo);
    writeDB(db);

    console.log(`Photo uploaded to ${album.name}: ${photo.originalName} by ${uploaderName}`);
    res.json({ photo });
  } catch (error) {
    console.error('Error uploading photo:', error);
    res.status(500).json({ error: 'Failed to upload photo' });
  }
});

// Get user's albums
app.get('/api/my-albums/:creatorName', (req, res) => {
  try {
    const { creatorName } = req.params;
    const db = readDB();
    const userAlbums = db.albums.filter(a => a.creatorName === creatorName);

    res.json({ albums: userAlbums });
  } catch (error) {
    console.error('Error fetching user albums:', error);
    res.status(500).json({ error: 'Failed to fetch albums' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});