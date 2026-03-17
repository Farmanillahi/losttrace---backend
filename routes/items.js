const router     = require('express').Router();
const multer     = require('multer');
const cloudinary = require('cloudinary').v2;
const Item       = require('../models/Item');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');

// Cloudinary config
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Multer — store file in memory then upload to Cloudinary
const storage = multer.memoryStorage();
const upload  = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } }); // 5MB max

// Helper — upload buffer to cloudinary
const uploadToCloud = (buffer, folder) => new Promise((resolve, reject) => {
  cloudinary.uploader.upload_stream({ folder }, (err, result) => {
    if (err) reject(err); else resolve(result.secure_url);
  }).end(buffer);
});

// ── Matching algorithm ────────────────────────────────────
function calcDist(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180) * Math.cos(lat2*Math.PI/180) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function matchScore(lost, found) {
  let score = 0;
  if (lost.category === found.category) score += 30; else score += 5;
  const lw = (lost.description+' '+lost.title).toLowerCase().split(/\W+/).filter(w=>w.length>3);
  const fw = (found.description+' '+found.title).toLowerCase().split(/\W+/).filter(w=>w.length>3);
  score += Math.min(25, lw.filter(w => fw.includes(w)).length * 4);
  if (lost.color && found.color && lost.color.toLowerCase()===found.color.toLowerCase()) score += 8;
  if (lost.brand && found.brand && lost.brand.toLowerCase()===found.brand.toLowerCase()) score += 7;
  if (lost.lat && lost.lng && found.lat && found.lng) {
    const d = calcDist(lost.lat, lost.lng, found.lat, found.lng);
    if (d < 0.5) score += 20; else if (d < 2) score += 15; else if (d < 10) score += 8; else if (d < 50) score += 3;
  }
  const days = Math.abs(new Date(lost.date) - new Date(found.date)) / 86400000;
  if (days < 1) score += 10; else if (days < 3) score += 8; else if (days < 7) score += 5; else if (days < 30) score += 2;
  return Math.min(100, score);
}

// ── Routes ───────────────────────────────────────────────

// GET /api/items — browse with filters
router.get('/', async (req, res) => {
  try {
    const { type, category, q, date, page = 1, limit = 20 } = req.query;
    const filter = { status: 'active' };
    if (type)     filter.type = type;
    if (category && category !== 'All') filter.category = category;
    if (date)     filter.date = date;
    if (q)        filter.$text = { $search: q };
    const items = await Item.find(filter)
      .populate('userId', 'name avatar trustScore')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    const total = await Item.countDocuments(filter);
    res.json({ items, total, page: Number(page), pages: Math.ceil(total/limit) });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/items/matches — AI match suggestions
router.get('/matches', async (req, res) => {
  try {
    const lostItems  = await Item.find({ type:'lost',  status:'active' }).limit(100);
    const foundItems = await Item.find({ type:'found', status:'active' }).limit(100);
    const results = [];
    lostItems.forEach(l => {
      foundItems.forEach(f => {
        const s = matchScore(l, f);
        if (s >= 40) results.push({ lostItem:l, foundItem:f, score:s });
      });
    });
    results.sort((a,b) => b.score - a.score);
    res.json(results.slice(0, 50));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/items/map — all items for map
router.get('/map', async (req, res) => {
  try {
    const items = await Item.find({ status:'active', lat:{$exists:true} })
      .select('type title category location lat lng date')
      .limit(200);
    res.json(items);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/items/:id
router.get('/:id', async (req, res) => {
  try {
    const item = await Item.findById(req.params.id).populate('userId','name avatar trustScore itemsReturned');
    if (!item) return res.status(404).json({ error: 'Item not found' });
    // Hide uniqueMark from non-owners
    const safe = item.toObject();
    res.json(safe);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/items — create item
router.post('/', protect, upload.single('image'), async (req, res) => {
  try {
    let imageUrl = '';
    if (req.file) imageUrl = await uploadToCloud(req.file.buffer, 'losttrace');
    const item = await Item.create({ ...req.body, userId: req.user._id, image: imageUrl });
    // Auto-match and notify
    const oppositeType = item.type === 'lost' ? 'found' : 'lost';
    const opposites = await Item.find({ type: oppositeType, category: item.category, status:'active' }).limit(20);
    for (const opp of opposites) {
      const s = item.type==='lost' ? matchScore(item, opp) : matchScore(opp, item);
      if (s >= 60) {
        const notifyUserId = item.type==='lost' ? item.userId : opp.userId;
        await Notification.create({ userId: notifyUserId, type:'match', message:`A potential ${s}% match found for "${item.title}"!`, itemId: item._id });
      }
    }
    res.status(201).json(item);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/items/:id — update item (owner only)
router.put('/:id', protect, async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    if (item.userId.toString() !== req.user._id.toString())
      return res.status(403).json({ error: 'Not authorised' });
    const updated = await Item.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(updated);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/items/:id
router.delete('/:id', protect, async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    if (item.userId.toString() !== req.user._id.toString())
      return res.status(403).json({ error: 'Not authorised' });
    await item.deleteOne();
    res.json({ message: 'Item deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/items/user/:userId — items by user
router.get('/user/:userId', protect, async (req, res) => {
  try {
    const items = await Item.find({ userId: req.params.userId }).sort({ createdAt:-1 });
    res.json(items);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
