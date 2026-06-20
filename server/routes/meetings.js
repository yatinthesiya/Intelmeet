const express = require('express');
const router  = express.Router();
const protect = require('../middleware/auth');
const {
  createMeeting, getMeeting,
  getUserMeetings, endMeeting, saveSummary,
} = require('../controllers/meetingController');

router.post('/create',         protect, createMeeting);
router.get('/user/:userId',    protect, getUserMeetings);
router.get('/:id',             protect, getMeeting);
router.put('/:id/end',         protect, endMeeting);
router.put('/:id/summary',     protect, saveSummary);

module.exports = router;