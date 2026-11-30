const express = require('express');
const cors = require('cors');
const {
  validateRequest, buildSystemPrompt, buildUserPrompt,
  parseModelJson, createRateLimiter,
} = require('./lib/analysis');

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const limiter = createRateLimiter({
  perIpPerHour: Number(process.env.RATE_LIMIT_PER_HOUR) || 10,
  globalPerDay: Number(process.env.RATE_LIMIT_PER_DAY) || 300,
});

// Render sits behind one proxy hop; this makes req.ip the visitor's address.
app.set('trust proxy', 1);

// CORS only stops other websites' browsers. The real protection is below:
// the server builds the prompt itself and rate-limits every caller.
app.use(cors({
  origin: ['https://meyeringn.github.io', 'http://localhost:8000', 'http://localhost:3000'],
  methods: ['GET', 'POST'],
}));
app.use(express.json({ limit: '32kb' }));

app.get('/', (req, res) => {
  res.json({ status: 'Climate Equity Policy Simulator proxy is running.' });
});

// The browser sends only the policy text and three dropdown choices.
// It can no longer send its own system prompt or messages.
app.post('/analyze', async (req, res) => {
  const input = validateRequest(req.body);
  if (!input.ok) return res.status(400).json({ error: input.error });

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'API key not configured on server.' });

  const gate = limiter(req.ip);
  if (!gate.allowed) {
    res.set('Retry-After', String(gate.retryAfterSec));
    const msg = gate.reason === 'daily'
      ? 'The tool has reached its daily analysis limit. Please try again tomorrow.'
      : 'You have run several analyses in the last hour. Please wait a bit and try again.';
    return res.status(429).json({ error: msg });
  }

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2000,
        system: buildSystemPrompt(),
        messages: [{ role: 'user', content: buildUserPrompt(input.value) }],
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      console.error('Anthropic error', response.status, err.error?.message);
      return res.status(502).json({ error: 'The analysis service returned an error. Please try again.' });
    }

    const data = await response.json();
    const text = (data.content || []).map(b => b.text || '').join('');
    let result;
    try {
      result = parseModelJson(text);
    } catch {
      return res.status(502).json({ error: 'Could not read the analysis. Please try again, or shorten the policy description.' });
    }
    res.json({ result });
  } catch (err) {
    console.error('Proxy error:', err);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

// The old /memo endpoint was removed: nothing in the current repos calls it,
// and it forwarded any messages to Claude on this server's API key.

if (require.main === module) {
  app.listen(PORT, () => console.log(`Proxy server running on port ${PORT} (model: ${MODEL})`));
}

module.exports = app;
