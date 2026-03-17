const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
  senderId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  receiverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  itemId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  message:    { type: String, required: true, maxlength: 1000 },
  read:       { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('Message', MessageSchema);
