const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema({
  userId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type:    { type: String, enum: ['match','claim','message','return'], required: true },
  message: { type: String, required: true },
  itemId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Item' },
  read:    { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('Notification', NotificationSchema);
