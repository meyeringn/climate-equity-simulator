# Climate Equity Policy Simulator

Two parts:
- `index.html`: static front end on GitHub Pages. It sends policy text to the proxy and renders the Equity Brief.
- `server.js` + `lib/analysis.js`: Express proxy on Render (`climate-equity-simulator.onrender.com`) that holds the Anthropic API key, builds the prompt itself, and rate-limits callers.

## Commands
- `npm test`: unit tests for `lib/analysis.js` (validation, prompt building, JSON parsing, rate limiter). Run after every change.
- `npm start`: run the proxy locally. Needs `ANTHROPIC_API_KEY` in your environment. For local front-end testing, point `PROXY_URL` in `index.html` at `http://localhost:3000/analyze` and add `http://localhost:3000` to the CSP `connect-src` temporarily. Don't commit either change.

## Security rules (no exceptions)
- The API key lives only in Render's environment variables. Never put a key in `index.html`, the README, a test, or a commit. Never read or print `.env`.
- The browser sends only the policy text and the three dropdown choices. Don't add an endpoint that forwards arbitrary prompts or messages; the old `/memo` endpoint was removed for that reason.
- Keep `cors()` limited to `https://meyeringn.github.io` and localhost, keep the 32 KB body limit, and keep both rate limits (per IP per hour, global per day).
- Model output is untrusted text. Render it with `esc()` or `textContent`, never raw `innerHTML`.
- The CSP meta tag in `index.html` allows only Google Fonts and the Render proxy. Adding a host means updating it.

## Other rules
- Use identity-first language in prompts and UI: "Disabled people", "Disabled residents". `lib/analysis.js` tells the model the same.
- The rate limiter is in memory, so it resets when Render restarts the service. A spending limit in the Anthropic Console is the real backstop.
- Small, targeted edits. After changing `server.js` or `lib/`, confirm the Render service redeployed (see `deploy.md`).
