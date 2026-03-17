const mongoose = require('mongoose');

const ItemSchema = new mongoose.Schema({
  type:       { type: String, enum: ['lost','found'], required: true },
  title:      { type: String, required: true, trim: true },
  description:{ type: String, required: true },
  category:   { type: String, required: true,
                enum: ['Electronics','Documents','Jewelry','Bags','Keys','Clothing','Pets','Vehicles','Books','Sports','Other'] },
  location:   { type: String, required: true },
  lat:        { type: Number },
  lng:        { type: Number },
  date:       { type: String, required: true },
  color:      { type: String, default: '' },
  brand:      { type: String, default: '' },
  uniqueMark: { type: String, default: '' },   // kept private — used for verification
  reward:     { type: String, default: '' },
  image:      { type: String, default: '' },   // Cloudinary URL
  userId:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status:     { type: String, enum: ['active','claimed','returned','closed'], default: 'active' },
}, { timestamps: true });

// Full-text search index
ItemSchema.index({ title: 'text', description: 'text', location: 'text' });

module.exports = mongoose.model('Item', ItemSchema);
