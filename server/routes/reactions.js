const express = require('express');
const router  = express.Router();
const protect = require('../middleware/auth');
const {
  saveReaction, getMeetingReactions, getReactionSummary,
} = require('../controllers/reactionController');

router.post('/',                          protect, saveReaction);
router.get('/meeting/:meetingId',         protect, getMeetingReactions);
router.get('/meeting/:meetingId/summary', protect, getReactionSummary);

module.exports = router;