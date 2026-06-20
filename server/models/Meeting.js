const mongoose = require('mongoose');

const meetingSchema = new mongoose.Schema({
  
  meetingId: {
    type:    String,
    unique:  true,
    sparse:  true,
    index:   true,
  },
  title:   { type: String, required: true, trim: true },
  purpose: { type: String, trim: true },
  host: {
    type:     mongoose.Schema.Types.ObjectId,
    ref:      'User',
    required: true,
  },
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  status: {
    type:    String,
    enum:    ['scheduled', 'ongoing', 'ended'],
    default: 'scheduled',
  },
  startedAt: { type: Date },
  endedAt:   { type: Date },
  summary: {
    text:        { type: String, default: '' },
    actionItems: [{ type: String }],
    generatedAt: { type: Date },
  },
}, { timestamps: true });

module.exports = mongoose.model('Meeting', meetingSchema);