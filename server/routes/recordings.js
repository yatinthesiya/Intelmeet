const express  = require('express');
const router   = express.Router();
const multer   = require('multer');
const protect  = require('../middleware/auth');
const {
  startRecording, uploadChunk, stopRecording,
  getMeetingRecordings, downloadRecording, deleteRecording,
} = require('../controllers/recordingController');

const upload = multer({ storage: multer.memoryStorage() });

router.post('/start',                 protect, startRecording);
router.post('/upload',                protect, upload.single('chunk'), uploadChunk);
router.put('/:id/stop',               protect, stopRecording);
router.get('/meeting/:meetingId',     protect, getMeetingRecordings);
router.get('/:id/download',           protect, downloadRecording);
router.delete('/:id',                 protect, deleteRecording);

module.exports = router;