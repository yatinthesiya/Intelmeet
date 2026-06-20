const path      = require('path');
const fs        = require('fs');
const Recording = require('../models/Recording');   // ✅ fixed path

const UPLOAD_DIR = path.join(__dirname, '..', 'recordings');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const safeSend = (res, status, data) => {
  if (res.headersSent || !res.writable) return;
  res.status(status).json(data);
};

const isClientDisconnect = (err) =>
  ['ECONNABORTED', 'ECONNRESET', 'EPIPE'].includes(err.code);

exports.startRecording = async (req, res) => {
  try {
    const { meetingId } = req.body;
    if (!meetingId) return safeSend(res, 400, { message: 'meetingId is required' });

    const existing = await Recording.findOne({ meeting: meetingId, status: 'recording' });
    if (existing) return safeSend(res, 400, { message: 'Already recording this meeting' });

    const fileName = `recording_${meetingId}_${Date.now()}.webm`;
    const filePath = path.join(UPLOAD_DIR, fileName);

    const recording = await Recording.create({
      meeting: meetingId, host: req.user.id,
      fileName, filePath, status: 'recording', startedAt: new Date(),
    });
    safeSend(res, 201, { message: 'Recording started', recording });
  } catch (err) {
    if (isClientDisconnect(err)) return;
    safeSend(res, 500, { message: err.message });
  }
};

exports.uploadChunk = async (req, res) => {
  req.on('aborted', () => console.warn('⚠️ Upload aborted by client'));
  try {
    const { recordingId } = req.body;
    const recording = await Recording.findById(recordingId);
    if (!recording) return safeSend(res, 404, { message: 'Recording not found' });

    const chunk = req.file?.buffer;
    if (!chunk) return safeSend(res, 400, { message: 'No chunk data received' });

    await fs.promises.appendFile(recording.filePath, chunk);
    safeSend(res, 200, { message: 'Chunk saved' });
  } catch (err) {
    if (isClientDisconnect(err)) return;
    safeSend(res, 500, { message: err.message });
  }
};

exports.stopRecording = async (req, res) => {
  try {
    const recording = await Recording.findById(req.params.id);
    if (!recording) return safeSend(res, 404, { message: 'Recording not found' });

    let fileSize = 0;
    if (fs.existsSync(recording.filePath))
      fileSize = fs.statSync(recording.filePath).size;

    const stoppedAt = new Date();
    const duration  = Math.round((stoppedAt - recording.startedAt) / 1000);

    const updated = await Recording.findByIdAndUpdate(
      req.params.id,
      { status: 'saved', stoppedAt, fileSize, duration },
      { new: true }
    );
    safeSend(res, 200, { message: 'Recording saved', recording: updated });
  } catch (err) {
    if (isClientDisconnect(err)) return;
    safeSend(res, 500, { message: err.message });
  }
};

exports.getMeetingRecordings = async (req, res) => {
  try {
    const recordings = await Recording.find({ meeting: req.params.meetingId })
      .populate('host', 'name email')
      .sort({ createdAt: -1 });
    safeSend(res, 200, recordings);
  } catch (err) {
    if (isClientDisconnect(err)) return;
    safeSend(res, 500, { message: err.message });
  }
};

exports.downloadRecording = async (req, res) => {
  try {
    const recording = await Recording.findById(req.params.id);
    if (!recording) return safeSend(res, 404, { message: 'Recording not found' });
    if (!fs.existsSync(recording.filePath))
      return safeSend(res, 404, { message: 'File not found on server' });

    const fileStream = fs.createReadStream(recording.filePath);
    fileStream.on('error', (err) => {
      if (isClientDisconnect(err)) return;
      console.error('Stream error:', err.message);
    });
    res.on('close', () => fileStream.destroy());
    res.setHeader('Content-Disposition', `attachment; filename="${recording.fileName}"`);
    res.setHeader('Content-Type', 'video/webm');
    fileStream.pipe(res);
  } catch (err) {
    if (isClientDisconnect(err)) return;
    safeSend(res, 500, { message: err.message });
  }
};

exports.deleteRecording = async (req, res) => {
  try {
    const recording = await Recording.findById(req.params.id);
    if (!recording) return safeSend(res, 404, { message: 'Recording not found' });
    if (fs.existsSync(recording.filePath)) fs.unlinkSync(recording.filePath);
    await Recording.findByIdAndDelete(req.params.id);
    safeSend(res, 200, { message: 'Recording deleted' });
  } catch (err) {
    if (isClientDisconnect(err)) return;
    safeSend(res, 500, { message: err.message });
  }
};