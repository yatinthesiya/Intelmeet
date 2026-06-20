const mongoose = require('mongoose');
const Reaction  = require('../models/Reaction');   // ✅ fixed path

exports.saveReaction = async (req, res) => {
  try {
    const { meetingId, type } = req.body;
    const allowed = ['raise-hand', 'thumbs-up', 'clap', 'heart', 'laugh', 'surprised'];
    if (!allowed.includes(type))
      return res.status(400).json({ message: `Invalid type. Allowed: ${allowed.join(', ')}` });

    const reaction = await Reaction.create({ meeting: meetingId, user: req.user.id, type });
    const populated = await Reaction.findById(reaction._id).populate('user', 'name');
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getMeetingReactions = async (req, res) => {
  try {
    const reactions = await Reaction.find({ meeting: req.params.meetingId })
      .populate('user', 'name')
      .sort({ createdAt: -1 });
    res.json(reactions);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getReactionSummary = async (req, res) => {
  try {
    const summary = await Reaction.aggregate([
      { $match: { meeting: new mongoose.Types.ObjectId(req.params.meetingId) } },
      { $group: { _id: '$type', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);
    res.json(summary);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};