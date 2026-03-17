const mongoose = require('mongoose');

const ClaimSchema = new mongoose.Schema({
  itemId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  claimantId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status:      { type: String, enum: ['pending','accepted','rejected'], default: 'pending' },
  verificationAnswers: {
    color:      { type: String, default: '' },
    brand:      { type: String, default: '' },
    uniqueMark: { type: String, default: '' },
  },
  finderNote: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('Claim', ClaimSchema);
