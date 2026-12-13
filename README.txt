AI TIMES — DAILY AI NEWSPAPER (UPDATED)
=======================================

IMPORTANT: This version uses a local Node.js server to fetch RSS feeds.
Do NOT open index.html directly and do NOT use VS Code Live Server.
The browser-only RSS proxies in the old version were the reason all five
sections could fail together with CORS/proxy errors.

WINDOWS QUICK START
-------------------
1. Install Node.js 18 or newer: https://nodejs.org/
2.  Extract Zip file and open the  ai-times-newspaper-main folder in File Explorer.
3. Click the address bar, type cmd, and press Enter.
4. In Command Prompt, run: node -v (requires Node.js 18 or newer).
5. Then run: node server.js
6. Keep that terminal window open. Open http://127.0.0.1:3000/ in your browser.
7. Press the newspaper Refresh button to fetch again.

This package intentionally has no .bat launcher. Start the server manually
from Command Prompt or the VS Code terminal; do not disable Smart App Control.

MANUAL START (Windows / macOS / Linux)
--------------------------------------
Open a terminal in this folder and run:
  node server.js
Then open:
  http://127.0.0.1:3000/

No npm install is required. The server uses Node.js built-in modules only.

NEWS SOURCES AND REFRESH
-----------------------
- Google News RSS search feeds for OpenAI, Anthropic, Google AI, AI Industry,
  and AI Research.
- Bing News RSS is attempted as an independent fallback when a category's
  Google News feeds return no items.
- Searches cover the last 7 days and sort newest publication dates first.
- News is fetched on page load, manually on Refresh, and every 15 minutes
  while the page is open. The server caches a successful response for 10 min.
- The original publisher link and publication date are shown for each story.

TROUBLESHOOTING
---------------
- If the page says it cannot reach the news server, make sure START-AI-TIMES.bat
  is still running and open http://127.0.0.1:3000/ (not port 3001/3002).
- If the server starts but reports cannot load, check internet access, firewall,
  VPN/proxy settings, or whether Google News/Bing RSS is blocked on your network.
- Open http://127.0.0.1:3000/api/health to check the local server.
- Open http://127.0.0.1:3000/api/news to inspect feed results and source errors.
- This is a local live-news reader. It does not run scheduled jobs when the
  computer is off. For unattended daily collection, deploy the backend online.


