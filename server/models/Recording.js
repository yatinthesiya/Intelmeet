const mongoose = require('mongoose');

const recordingSchema = new mongoose.Schema({
  meeting:   { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting', required: true },
  host:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fileName:  { type: String, required: true },
  filePath:  { type: String, required: true },
  fileSize:  { type: Number, default: 0 },
  duration:  { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['recording', 'stopped', 'saved'],
    default: 'recording',
  },
  startedAt: { type: Date, default: Date.now },
  stoppedAt: { type: Date },
}, { timestamps: true });

module.exports = mongoose.model('Recording', recordingSchema);