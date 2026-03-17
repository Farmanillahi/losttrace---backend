const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Item = require('../models/Item');
const { protect } = require('../middleware/auth');

// @GET /api/users/leaderboard
router.get('/leaderboard', async (req, res) => {
  try {
    const users = await User.find().sort({ itemsReturned: -1, trustScore: -1 }).limit(10).select('name avatar trustScore itemsReturned badges');
    res.json({ success: true, users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @GET /api/users/:id/profile
router.get('/:id/profile', async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password -notifications');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const items = await Item.find({ userId: req.params.id }).sort({ createdAt: -1 }).limit(10);
    res.json({ success: true, user, items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @GET /api/users/dashboard - authenticated user's full dashboard
router.get('/me/dashboard', protect, async (req, res) => {
  try {
    const userId = req.user._id;
    const myItems = await Item.find({ userId }).sort({ createdAt: -1 });
    const lostItems = myItems.filter(i => i.type === 'lost');
    const foundItems = myItems.filter(i => i.type === 'found');
    const returnedItems = myItems.filter(i => i.status === 'returned');
    const user = await User.findById(userId);
    res.json({
      success: true,
      user,
      lostItems,
      foundItems,
      returnedItems,
      stats: {
        totalReports: myItems.length,
        activeReports: myItems.filter(i => i.status === 'active').length,
        itemsReturned: returnedItems.length
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
