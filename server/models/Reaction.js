const mongoose = require('mongoose');

const reactionSchema = new mongoose.Schema({
  meeting: { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting', required: true },
  user:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: {
    type: String,
    enum: ['raise-hand', 'thumbs-up', 'clap', 'heart', 'laugh', 'surprised'],
    required: true,
  },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Reaction', reactionSchema);