const router  = require('express').Router();
const Message = require('../models/Message');
const { protect } = require('../middleware/auth');

// GET /api/messages — all conversations for logged-in user
router.get('/', protect, async (req, res) => {
  try {
    const msgs = await Message.find({
      $or: [{ senderId: req.user._id }, { receiverId: req.user._id }]
    })
      .populate('senderId', 'name avatar')
      .populate('receiverId', 'name avatar')
      .populate('itemId', 'title type')
      .sort({ createdAt: -1 });
    // Group into conversations
    const convMap = {};
    msgs.forEach(m => {
      const otherId = m.senderId._id.toString() === req.user._id.toString()
        ? m.receiverId._id.toString() : m.senderId._id.toString();
      const key = [req.user._id.toString(), otherId, m.itemId?._id?.toString()].sort().join('-');
      if (!convMap[key]) convMap[key] = { key, lastMsg: m, otherId, itemId: m.itemId?._id, messages:[] };
      convMap[key].messages.push(m);
    });
    res.json(Object.values(convMap));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/messages/:userId/:itemId — thread
router.get('/:userId/:itemId', protect, async (req, res) => {
  try {
    const msgs = await Message.find({
      itemId: req.params.itemId,
      $or: [
        { senderId: req.user._id, receiverId: req.params.userId },
        { senderId: req.params.userId, receiverId: req.user._id },
      ]
    }).sort({ createdAt: 1 });
    // Mark as read
    await Message.updateMany(
      { senderId: req.params.userId, receiverId: req.user._id, itemId: req.params.itemId, read: false },
      { read: true }
    );
    res.json(msgs);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/messages — send message
router.post('/', protect, async (req, res) => {
  try {
    const { receiverId, itemId, message } = req.body;
    if (!receiverId || !itemId || !message) return res.status(400).json({ error: 'All fields required' });
    if (receiverId === req.user._id.toString()) return res.status(400).json({ error: 'Cannot message yourself' });
    const msg = await Message.create({ senderId: req.user._id, receiverId, itemId, message });
    const populated = await msg.populate([
      { path:'senderId', select:'name avatar' },
      { path:'receiverId', select:'name avatar' }
    ]);
    res.status(201).json(populated);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/messages/unread/count
router.get('/unread/count', protect, async (req, res) => {
  try {
    const count = await Message.countDocuments({ receiverId: req.user._id, read: false });
    res.json({ count });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
