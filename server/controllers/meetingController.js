const mongoose = require('mongoose');
const Meeting  = require('../models/Meeting');
const { v4: uuidv4 } = require('uuid');

const generateMeetingId = () =>
  uuidv4().replace(/-/g, '').substring(0, 8).toUpperCase();

exports.createMeeting = async (req, res) => {
  try {
    const { title, purpose } = req.body;
    if (!title) return res.status(400).json({ message: 'Meeting title is required' });

    let meetingId;
    let attempts = 0;
    while (attempts < 5) {
      const candidate = generateMeetingId();
      const exists = await Meeting.findOne({ meetingId: candidate });
      if (!exists) { meetingId = candidate; break; }
      attempts++;
    }
    if (!meetingId) return res.status(500).json({ message: 'Could not generate unique meeting ID' });

    const meeting = await Meeting.create({
      title,
      purpose:   purpose || '',
      meetingId,
      host:      req.user._id,
      status:    'ongoing',
      startedAt: new Date(),
    });

    res.status(201).json({ meeting });
  } catch (err) {
    console.error('createMeeting error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.getUserMeetings = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId))
      return res.status(400).json({ message: 'Invalid user ID' });

    const meetings = await Meeting.find({ host: new mongoose.Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .populate('host', 'name email');

    res.json({ meetings });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getMeeting = async (req, res) => {
  try {
    const { id } = req.params;
    let meeting;

    if (mongoose.Types.ObjectId.isValid(id)) {
      meeting = await Meeting.findById(id)
        .populate('host', 'name email')
        .populate('participants', 'name email');
    }

    if (!meeting) {
      meeting = await Meeting.findOne({ meetingId: id })
        .populate('host', 'name email')
        .populate('participants', 'name email');
    }

    if (!meeting) return res.status(404).json({ message: 'Meeting not found' });
    res.json({ meeting });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.endMeeting = async (req, res) => {
  try {
    const { id } = req.params;
    const update = { status: 'ended', endedAt: new Date() };
    let meeting;

    if (mongoose.Types.ObjectId.isValid(id)) {
      meeting = await Meeting.findByIdAndUpdate(id, update, { new: true });
    }
    if (!meeting) {
      meeting = await Meeting.findOneAndUpdate({ meetingId: id }, update, { new: true });
    }

    if (!meeting) return res.status(404).json({ message: 'Meeting not found' });
    res.json({ meeting });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.saveSummary = async (req, res) => {
  try {
    const { id } = req.params;
    const { summary, actionItems } = req.body;
    const update = {
      summary: {
        text:        summary || '',
        actionItems: actionItems || [],
        generatedAt: new Date(),
      },
    };

    let meeting;
    if (mongoose.Types.ObjectId.isValid(id)) {
      meeting = await Meeting.findByIdAndUpdate(id, update, { new: true });
    }
    if (!meeting) {
      meeting = await Meeting.findOneAndUpdate({ meetingId: id }, update, { new: true });
    }

    if (!meeting) return res.status(404).json({ message: 'Meeting not found' });
    res.json({ meeting });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};