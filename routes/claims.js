const router  = require('express').Router();
const Claim   = require('../models/Claim');
const Item    = require('../models/Item');
const User    = require('../models/User');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');

// POST /api/claims — submit a claim
router.post('/', protect, async (req, res) => {
  try {
    const { itemId, color, brand, uniqueMark } = req.body;
    const item = await Item.findById(itemId);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    if (item.userId.toString() === req.user._id.toString())
      return res.status(400).json({ error: 'Cannot claim your own item' });
    const exists = await Claim.findOne({ itemId, claimantId: req.user._id });
    if (exists) return res.status(400).json({ error: 'You already submitted a claim for this item' });
    const claim = await Claim.create({
      itemId, claimantId: req.user._id,
      verificationAnswers: { color: color||'', brand: brand||'', uniqueMark: uniqueMark||'' }
    });
    // Notify item owner
    await Notification.create({
      userId: item.userId, type:'claim',
      message: `${req.user.name} submitted a claim for "${item.title}"`,
      itemId: item._id,
    });
    res.status(201).json(claim);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/claims/received — claims on my found items
router.get('/received', protect, async (req, res) => {
  try {
    const myItems = await Item.find({ userId: req.user._id, type:'found' }).select('_id');
    const ids     = myItems.map(i => i._id);
    const claims  = await Claim.find({ itemId: { $in: ids } })
      .populate('claimantId', 'name avatar trustScore')
      .populate('itemId', 'title image');
    res.json(claims);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/claims/sent — my own claims
router.get('/sent', protect, async (req, res) => {
  try {
    const claims = await Claim.find({ claimantId: req.user._id })
      .populate('itemId', 'title image type location');
    res.json(claims);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/claims/:id — accept or reject
router.put('/:id', protect, async (req, res) => {
  try {
    const { status, finderNote } = req.body;
    if (!['accepted','rejected'].includes(status))
      return res.status(400).json({ error: 'Status must be accepted or rejected' });
    const claim = await Claim.findById(req.params.id).populate('itemId');
    if (!claim) return res.status(404).json({ error: 'Claim not found' });
    if (claim.itemId.userId.toString() !== req.user._id.toString())
      return res.status(403).json({ error: 'Not authorised' });
    claim.status     = status;
    claim.finderNote = finderNote || '';
    await claim.save();
    // Update item status
    if (status === 'accepted') {
      await Item.findByIdAndUpdate(claim.itemId._id, { status:'claimed' });
      // Boost trust scores
      await User.findByIdAndUpdate(req.user._id,          { $inc: { trustScore:5, itemsReturned:1 } });
      await User.findByIdAndUpdate(claim.claimantId, { $inc: { trustScore:3 } });
    }
    // Notify claimant
    await Notification.create({
      userId: claim.claimantId, type:'claim',
      message: status==='accepted'
        ? `✅ Your claim was accepted! Contact the finder to arrange collection.`
        : `❌ Your claim was reviewed and declined.`,
      itemId: claim.itemId._id,
    });
    res.json(claim);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
