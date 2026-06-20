const express = require('express');
const router = express.Router();

// POST /api/ai/summary
router.post('/summary', async (req, res) => {
  const { meetingTitle, duration, participantCount, chatMessages, transcript } = req.body;

  const GEMINI_KEY = process.env.GEMINI_API_KEY;

  if (!GEMINI_KEY) {
    return res.status(500).json({ message: 'GEMINI_API_KEY not set in .env' });
  }

  try {
    // Build prompt from available data
    const context = [
      `Meeting: "${meetingTitle || 'Untitled Meeting'}"`,
      duration ? `Duration: ${duration} minutes` : null,
      participantCount ? `Participants: ${participantCount}` : null,
      chatMessages?.length
        ? `\nChat messages:\n${chatMessages.join('\n')}`
        : null,
      transcript
        ? `\nTranscript:\n${transcript}`
        : null,
    ].filter(Boolean).join('\n');

    const prompt = `You are an AI meeting assistant. Analyze this meeting and respond ONLY with a valid JSON object.

${context}

Respond with this exact JSON format (no markdown, no backticks, just raw JSON):
{
  "summary": "2-3 sentence summary of what was discussed",
  "actionItems": ["action item 1", "action item 2", "action item 3"],
  "confidence": "0.85",
  "model": "gemini-3-flash-preview"
}`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${GEMINI_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 1024 },
        }),
      }
    );

    if (!response.ok) {
      const err = await response.json();
      console.error('Gemini error:', err);
      return res.status(502).json({ message: err.error?.message || 'Gemini API error' });
    }

    const geminiData = await response.json();
    const rawText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || '';

    // Parse JSON from response (strip any accidental markdown fences)
    const cleaned = rawText.replace(/```json|```/g, '').trim();
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      // If Gemini didn't return valid JSON, build a fallback
      parsed = {
        summary: rawText || 'Meeting summary could not be parsed.',
        actionItems: [],
        confidence: '0.7',
        model: 'gemini-3-flash-preview',
      };
    }

    return res.json({
      ...parsed,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('AI summary error:', err);
    return res.status(500).json({ message: 'Failed to generate summary' });
  }
});

module.exports = router;