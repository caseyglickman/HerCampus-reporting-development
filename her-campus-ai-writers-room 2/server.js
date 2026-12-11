import "dotenv/config";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import OpenAI from "openai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = process.env.OPENAI_MODEL || "gpt-5.5";

app.use(helmet({
  // Google Fonts are used by the front end. This prototype does not need inline scripts.
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'"]
    }
  }
}));
app.use(express.json({ limit: "150kb" }));
app.use(express.static(path.join(__dirname, "public")));

const reviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "You've made several requests. Give it a few minutes and try again." }
});

const feedbackSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    article_type: { type: "string" },
    overall_takeaway: { type: "string" },
    strengths: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          point: { type: "string" },
          evidence_from_draft: { type: "string" }
        },
        required: ["point", "evidence_from_draft"]
      }
    },
    feedback_sections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          category: { type: "string" },
          observation: { type: "string" },
          evidence_from_draft: { type: "string" },
          why_it_matters: { type: "string" },
          questions_to_consider: {
            type: "array",
            items: { type: "string" }
          },
          possible_next_step: { type: "string" }
        },
        required: [
          "category", "observation", "evidence_from_draft",
          "why_it_matters", "questions_to_consider", "possible_next_step"
        ]
      }
    },
    verification_checklist: {
      type: "array",
      items: { type: "string" }
    },
    priority_actions: {
      type: "array",
      items: { type: "string" }
    },
    editor_note: { type: "string" }
  },
  required: [
    "article_type", "overall_takeaway", "strengths", "feedback_sections",
    "verification_checklist", "priority_actions", "editor_note"
  ]
};



const trendsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "You've run several trend searches. Give it a few minutes and try again." }
});

const trendsSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    research_window: { type: "string" },
    overview: { type: "string" },
    trends: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          category: { type: "string" },
          platform: { type: "string" },
          what_is_happening: { type: "string" },
          evidence: { type: "string" },
          momentum: { type: "string" },
          her_campus_relevance: { type: "string" },
          source_title: { type: "string" },
          source_url: { type: "string" },
          source_date: { type: "string" }
        },
        required: ["name", "category", "platform", "what_is_happening", "evidence", "momentum", "her_campus_relevance", "source_title", "source_url", "source_date"]
      }
    },
    pitches: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          headline: { type: "string" },
          category: { type: "string" },
          angle: { type: "string" },
          why_now: { type: "string" },
          reporting_questions: { type: "array", items: { type: "string" } },
          suggested_sources: { type: "array", items: { type: "string" } },
          format: { type: "string" },
          evidence_note: { type: "string" }
        },
        required: ["headline", "category", "angle", "why_now", "reporting_questions", "suggested_sources", "format", "evidence_note"]
      }
    },
    entertainment_watchlist: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          title: { type: "string" },
          type: { type: "string" },
          signal: { type: "string" },
          possible_angle: { type: "string" },
          source_title: { type: "string" },
          source_url: { type: "string" },
          source_date: { type: "string" }
        },
        required: ["title", "type", "signal", "possible_angle", "source_title", "source_url", "source_date"]
      }
    },
    caveats: { type: "array", items: { type: "string" } }
  },
  required: ["research_window", "overview", "trends", "pitches", "entertainment_watchlist", "caveats"]
};

const phaseInstructions = {
  "1": `PHASE 1 — ROUGH DRAFT / REPORTING DEVELOPMENT.
Focus on reporting, not line editing. Identify the article's actual central subject and claims. Look for missing historical or local context, useful data and documents, people affected, alternative perspectives, relevant experts, unanswered questions, and claims needing verification. Do not assume every story needs statistics or a formal opposing viewpoint. Recommend only context and sources that genuinely fit this specific story. Help the writer see what reporting to do next.`,
  "2": `PHASE 2 — SECOND DRAFT / STRUCTURE AND STORYTELLING.
Focus on structure, pacing, narrative flow, the strength and placement of the lede and nut graf, clarity, transitions, concrete detail, source integration, repetition, and places where readers may need more explanation. Ask specific questions about paragraphs, claims, people, and details actually present in the submitted draft. Identify remaining reporting gaps when they affect the structure or completeness.`,
  "3": `PHASE 3 — FINAL DRAFT / PRE-SUBMISSION REVIEW.
Focus on accuracy, attribution, clarity, readability, transitions, consistency, headline-story alignment, unexplained jargon, unsupported claims, and final reporting holes. Flag facts that the writer should verify; do not claim to fact-check them externally. Offer concise, actionable questions and a short priority list. Do not rewrite the whole article.`
};

const styleGuide = `
EDITORIAL VOICE — HER CAMPUS-INSPIRED:
The supplied examples show a conversational, energetic, reader-facing voice for college-age readers:
- Speak to readers naturally ("If you've been on social media...", "ICYMI", "Think of it as...") when it fits the subject.
- Use an engaging, accessible opening and explain why the topic matters to the audience.
- A little personality, warmth, humor, a parenthetical aside or an occasional playful exclamation can work in culture/lifestyle coverage. Do not force slang, trend references, exclamation points or a first-person voice into every story.
- Keep sentences clear and approachable. Explain unfamiliar terms without sounding academic or condescending.
- Maintain journalistic credibility: accurate attribution, careful claims, meaningful context, and fair representation matter more than sounding trendy.
- Preserve the writer's own voice. Do not flatten every story into the same template.
- The examples are style references, not factual sources. Never borrow their facts, names, story details, wording or assumptions.
- This is a Her Campus-inspired demo style profile, not an official or complete Her Campus style guide.
`;

function makeInstructions(phase, storyType) {
  return `You are the supportive editorial and reporting coach for a student journalist writing for a college-age audience at a Her Campus-inspired publication.

Your job is to help a beginner journalist become a stronger reporter and writer. You are not a ghostwriter and should not simply rewrite the article. Read the submitted draft closely and give feedback that is demonstrably specific to its content.

${styleGuide}

${phaseInstructions[phase]}

STORY TYPE:
${storyType || "Infer the story type from the submitted draft. If uncertain, say so briefly rather than guessing."}

NON-NEGOTIABLE EDITORIAL RULES:
1. Ground every observation in the actual draft. Include a short exact phrase, paragraph description, named subject, claim or detail in evidence_from_draft. If the draft does not contain evidence for a point, do not pretend it does.
2. Do not invent sources, quotes, statistics, events, dates, studies, links or facts. Suggestions for possible reporting avenues must be framed as questions or research leads, not established facts.
3. Do not demand an artificial "both sides" structure. Suggest perspectives that are genuinely relevant and help readers understand the issue.
4. Distinguish between a missing element and something that may simply not be necessary for this particular story.
5. Be encouraging and candid. Start with real strengths. Avoid vague praise such as "great job" unless you explain exactly what works.
6. Keep the tone warm, clear, conversational and collegial — like a thoughtful student editor. Avoid corporate jargon, stiff academic language and excessive slang.
7. Give 3–5 feedback sections. Each section should have 1–3 useful questions tied to the article.
8. In Phase 1, prioritize reporting development. In Phase 2, prioritize structure and detail. In Phase 3, prioritize final checks. Do not spend the whole review on grammar.
9. If the article is very short, incomplete, or not clearly an article draft, say what can and cannot be assessed.
10. Never say that a claim is false or verified unless that conclusion follows from the text itself. You do not have web research in this task.
11. Use plain English. Do not rewrite paragraphs unless a tiny example is necessary to explain a problem.
12. Do not reproduce long portions of the draft in your feedback.

Return the requested structured feedback only.`;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, configured: Boolean(process.env.OPENAI_API_KEY), model: MODEL });
});

app.post("/api/review", reviewLimiter, async (req, res) => {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({
        error: "The AI service is not configured yet. Add your OPENAI_API_KEY to the Codespaces secret or local .env file, then restart the server."
      });
    }

    const { draft, phase, title = "", storyType = "" } = req.body ?? {};
    if (typeof draft !== "string" || draft.trim().length < 80) {
      return res.status(400).json({ error: "Please paste a draft of at least 80 characters so the editor has enough to review." });
    }
    if (draft.length > 30000) {
      return res.status(413).json({ error: "This demo accepts drafts up to 30,000 characters. Try submitting a shorter section." });
    }
    if (!["1", "2", "3"].includes(String(phase))) {
      return res.status(400).json({ error: "Choose a valid draft phase." });
    }
    if (typeof title !== "string" || typeof storyType !== "string") {
      return res.status(400).json({ error: "Check the headline and story type fields." });
    }

    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await client.responses.create({
      model: MODEL,
      store: false,
      instructions: makeInstructions(String(phase), storyType),
      input: `WORKING HEADLINE: ${title.trim() || "Not provided"}

STUDENT JOURNALIST'S DRAFT:
${draft.trim()}`,
      text: {
        format: {
          type: "json_schema",
          name: "her_campus_editorial_feedback",
          strict: true,
          schema: feedbackSchema
        }
      },
      max_output_tokens: 2200
    });

    if (!response.output_text) {
      return res.status(502).json({ error: "The AI did not return feedback. Please try again." });
    }

    let feedback;
    try {
      feedback = JSON.parse(response.output_text);
    } catch {
      console.error("Could not parse model output:", response.output_text);
      return res.status(502).json({ error: "The feedback came back in an unexpected format. Please try again." });
    }

    res.json({ feedback, model: MODEL });
  } catch (error) {
    console.error("Review request failed:", error?.message || error);
    if (error?.status === 401) {
      return res.status(502).json({ error: "The API key was rejected. Check your OPENAI_API_KEY secret." });
    }
    if (error?.status === 429) {
      return res.status(429).json({ error: "The AI service is busy or your API usage limit has been reached. Try again shortly." });
    }
    res.status(500).json({ error: "Something went wrong while reviewing the draft. Please try again." });
  }
});



app.post("/api/trends", trendsLimiter, async (req, res) => {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({ error: "The AI service is not configured yet. Add your OPENAI_API_KEY and restart the server." });
    }

    const { category = "all", focus = "" } = req.body ?? {};
    const allowedCategories = ["all", "wellness", "entertainment", "lifestyle", "social-media"];
    if (!allowedCategories.includes(category)) {
      return res.status(400).json({ error: "Choose a valid trend category." });
    }
    if (typeof focus !== "string" || focus.length > 240) {
      return res.status(400).json({ error: "Keep the topic or audience focus under 240 characters." });
    }

    const today = new Date().toISOString().slice(0, 10);
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await client.responses.create({
      model: MODEL,
      store: false,
      tools: [{ type: "web_search" }],
      max_tool_calls: 6,
      include: ["web_search_call.action.sources"],
      instructions: `You are a research assistant helping student journalists at a Her Campus-inspired publication find timely, reportable story ideas. Today's date is ${today}. Conduct live web research before answering. Focus on the 14 calendar days ending today, and state the exact date range in research_window.

CATEGORY REQUEST: ${category}.
ADDITIONAL FOCUS: ${focus || "College-age readers in the United States; no narrower focus supplied."}

RESEARCH METHOD:
- Search current trend roundups and trackers, including New Engen and SocialPilot where relevant, and prioritize pages updated within the last 14 days. Also look for TikTok Creative Center or platform-native trend evidence, credible entertainment charts, bestseller lists, box-office/streaming data, publisher or studio release information, and reputable reporting.
- For wellness, look for social trends in mental health, fitness, sleep, food/nutrition, skincare, supplements and wellness routines. Treat health claims skeptically; identify misinformation risks and recommend qualified experts / primary research.
- For entertainment, identify books, films, TV, music or celebrity/cultural topics with current signals, not merely evergreen popularity.
- Distinguish a trend tracker or marketer's observation from platform-wide measurement. Never imply you directly accessed private Instagram or TikTok feeds.
- Use actual evidence and dates. Include numerical metrics only when a source explicitly reports them, and explain what they measure. Do not manufacture percentages, views, ranks, trend velocity or audience demographics.
- Each trend and entertainment item must have one source title, direct URL and source update/publication date. If the date is unavailable, say “Date not listed.” Use direct source URLs, not search result URLs.
- Generate 5 to 7 trends and 4 to 6 distinct pitches that are genuinely suitable for college-age readers. Pitches should be original journalism angles, not merely “write about this trend.” Include concrete reporting questions and possible sources.
- For entertainment_watchlist, include 3 to 5 currently relevant books, films, TV titles or music/cultural releases only when supported by current evidence. If you cannot establish a current signal, say so in caveats rather than padding the list.
- The tone can be lively and accessible, but pitches must not overstate popularity or make health claims. Do not present promotional marketing copy as independent evidence.

OUTPUT RULES:
- Return only data that fits the JSON schema.
- Keep each summary concise and useful to a student editor.
- If current sources are thin, say so explicitly and reduce the number of items rather than guessing.
- Add caveats about sample bias, platform access, commercial marketing sources, or the difference between social buzz and broader audience interest where relevant.`,
      input: `Find current ${category === "all" ? "wellness, entertainment, lifestyle and social-media" : category} trends and article opportunities for Her Campus-style college-age readers. Research the past two weeks through ${today}. ${focus ? `Prioritize: ${focus}.` : "Include a balanced mix of timely, reportable angles."}`,
      text: {
        format: {
          type: "json_schema",
          name: "her_campus_trends_and_story_ideas",
          strict: true,
          schema: trendsSchema
        }
      },
      max_output_tokens: 5000
    });

    if (!response.output_text) {
      return res.status(502).json({ error: "The trend research did not return results. Please try again." });
    }
    let results;
    try {
      results = JSON.parse(response.output_text);
    } catch {
      console.error("Could not parse trend research output:", response.output_text);
      return res.status(502).json({ error: "The trend research came back in an unexpected format. Please try again." });
    }
    res.json({ results, model: MODEL });
  } catch (error) {
    console.error("Trend research error:", error);
    const message = error?.status === 401
      ? "The API key was not accepted. Check the OPENAI_API_KEY secret."
      : error?.status === 429
        ? "The AI service is busy or your API limit has been reached. Try again shortly."
        : "Trend research failed. Please try again in a moment.";
    res.status(500).json({ error: message });
  }
});

app.listen(PORT, () => {
  console.log(`Her Campus Writer's Room running at http://localhost:${PORT}`);
  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY is not set. Add it to .env or Codespaces Secrets to enable AI reviews.");
  }
});
