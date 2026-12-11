# Her Campus Writer's Room — AI demo

An AI-powered editorial coach for student journalists. The browser sends the draft to a small Node/Express server, which calls the OpenAI Responses API. The API key stays on the server.

## Project structure

```text
.
├── public/
│   ├── index.html
│   ├── styles.css
│   └── script.js
├── server.js
├── package.json
├── .env.example
└── .gitignore
```

## Run in GitHub Codespaces

1. Upload this project to a GitHub repository and open it in Codespaces.
2. In the terminal, install dependencies:

   ```bash
   npm install
   ```

3. Create an API key in the OpenAI developer dashboard.
4. In Codespaces, open **Settings → Secrets and variables → Codespaces**, add a secret named `OPENAI_API_KEY`, and restart/rebuild the Codespace so the secret is available. For local development, copy `.env.example` to `.env` and add your key there.
5. Start the server:

   ```bash
   npm start
   ```

6. In the **Ports** tab, open port `3000`.

The model can be changed using the `OPENAI_MODEL` environment variable. The default in `.env.example` is `gpt-5.5`; use a model available to your API project.

## What the demo does

- Sends the actual article draft to the model for article-specific feedback.
- Uses different instructions for rough, second and final drafts.
- Includes a Trends & Story Ideas workspace that uses live web search through the OpenAI Responses API to find current social, wellness, lifestyle and entertainment signals, then generate pitches with reporting questions and linked sources.
- Displays source dates and evidence notes so writers can distinguish reported metrics from qualitative trend observations.
- Lets the writer identify a story category or asks the model to infer one.
- Uses a Her Campus-inspired conversational voice based on the two examples supplied for this prototype.
- Returns structured sections: strengths, specific observations, evidence from the draft, questions to consider, verification checklist and priority actions.
- Does not intentionally store the response (`store: false`) and does not save drafts in an app database.

## Important limitations

- This is a prototype, not an official Her Campus product or official style guide.
- Feedback is AI-generated and can be wrong. It does not independently verify facts, links, quotes, sources or statistics.
- Trend research searches public web sources. It does not directly monitor private Instagram or TikTok feeds, and results depend on the coverage and update frequency of accessible sources. A marketing trend roundup is not the same as a representative platform-wide measurement. Verify metrics and trend claims before using them in a pitch.
- Draft text is transmitted to the AI provider to generate the response. Do not submit confidential source details, private information or sensitive unpublished reporting.
- API usage may incur charges. Set usage limits in your API account and monitor usage.
- The simple in-memory rate limiter is suitable for a demo, not a multi-instance production service.
- Before public deployment, add authentication, stronger abuse protection, privacy disclosures, retention policies, logging controls, and editorial review/testing.

## API implementation

Uses the official OpenAI JavaScript SDK and the Responses API. The server requests structured JSON output so the browser can display feedback consistently. Trend research enables the Responses API `web_search` tool and returns source URLs alongside summaries.
