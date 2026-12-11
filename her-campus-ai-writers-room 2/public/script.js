const phaseSelect = document.getElementById("draft-phase");
const phaseHint = document.getElementById("phase-hint");
const draftInput = document.getElementById("draft-text");
const titleInput = document.getElementById("story-title");
const storyTypeInput = document.getElementById("story-type");
const wordCount = document.getElementById("word-count");
const reviewButton = document.getElementById("review-button");
const statusMessage = document.getElementById("status-message");
const feedbackSection = document.getElementById("feedback-section");

const phaseHints = {
  1: "Big-picture reporting feedback",
  2: "Structure, clarity and storytelling",
  3: "Final checks before your editor"
};

phaseSelect.addEventListener("change", () => {
  phaseHint.textContent = phaseHints[phaseSelect.value];
});

draftInput.addEventListener("input", () => {
  const count = draftInput.value.trim().match(/\S+/g)?.length || 0;
  wordCount.textContent = `${count} ${count === 1 ? "word" : "words"}`;
});

document.getElementById("clear-button").addEventListener("click", () => {
  draftInput.value = "";
  titleInput.value = "";
  wordCount.textContent = "0 words";
  statusMessage.textContent = "";
  draftInput.focus();
});

document.getElementById("back-button").addEventListener("click", () => {
  document.querySelector(".workspace").scrollIntoView({ behavior: "smooth" });
  draftInput.focus();
});

reviewButton.addEventListener("click", async () => {
  const draft = draftInput.value.trim();
  if (draft.length < 80) {
    statusMessage.textContent = "Paste a little more of your draft (at least 80 characters) so the AI can give useful, specific feedback.";
    draftInput.focus();
    return;
  }

  setLoading(true);
  statusMessage.textContent = "Reading your draft and putting together editorial notes…";
  feedbackSection.hidden = true;

  try {
    const response = await fetch("/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        draft,
        title: titleInput.value.trim(),
        phase: phaseSelect.value,
        storyType: storyTypeInput.value
      })
    });

    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Couldn't review this draft.");

    renderFeedback(payload.feedback);
    statusMessage.textContent = `Review complete · ${payload.model || "AI model"}`;
    feedbackSection.hidden = false;
    feedbackSection.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    statusMessage.textContent = error.message || "Something went wrong. Please try again.";
  } finally {
    setLoading(false);
  }
});

function setLoading(loading) {
  reviewButton.disabled = loading;
  reviewButton.querySelector("span:first-child").textContent =
    loading ? "Reading your draft..." : "Get AI editorial feedback";
}

function renderFeedback(data) {
  const title = titleInput.value.trim();
  document.getElementById("feedback-summary").textContent =
    `${title ? `For “${title}” · ` : ""}${data.article_type || "Article review"} · ${phaseSelect.options[phaseSelect.selectedIndex].text}.`;

  const strengths = document.getElementById("feedback-strengths");
  strengths.replaceChildren();
  const strengthsHeading = document.createElement("h3");
  strengthsHeading.textContent = "What's already working";
  strengths.append(strengthsHeading);
  (data.strengths || []).forEach(item => {
    const wrapper = document.createElement("div");
    wrapper.className = "strength-item";
    const strong = document.createElement("strong");
    strong.textContent = item.point;
    const detail = document.createElement("p");
    detail.textContent = item.evidence_from_draft;
    wrapper.append(strong, detail);
    strengths.append(wrapper);
  });

  const grid = document.getElementById("feedback-grid");
  grid.replaceChildren();
  (data.feedback_sections || []).forEach(section => {
    const card = document.createElement("article");
    card.className = "feedback-card";
    addText(card, "span", "card-kicker", section.category);
    addText(card, "h3", "", section.observation);
    addText(card, "p", "", section.why_it_matters);

    if (section.evidence_from_draft) {
      addText(card, "p", "evidence", `In your draft: “${section.evidence_from_draft}”`);
    }
    const list = document.createElement("ul");
    (section.questions_to_consider || []).forEach(question => addText(list, "li", "", question));
    card.append(list);
    if (section.possible_next_step) addText(card, "p", "", `A possible next step: ${section.possible_next_step}`);
    grid.append(card);
  });

  renderList("verification-list", data.verification_checklist || [], "ul");
  renderList("priority-list", data.priority_actions || [], "ol");
  document.getElementById("editor-note").textContent = data.editor_note || "Keep asking questions and use your editor as a partner in the process.";
}

function addText(parent, tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = value || "";
  parent.append(element);
}

function renderList(id, items, tagName) {
  const list = document.getElementById(id);
  list.replaceChildren();
  items.forEach(item => addText(list, "li", "", item));
  if (!items.length) {
    addText(list, "li", "", "No additional items flagged in this review.");
  }
}


// Live trend research and pitch generation
const trendButton = document.getElementById("trend-button");
const trendStatus = document.getElementById("trend-status");
const trendResults = document.getElementById("trend-results");

trendButton.addEventListener("click", async () => {
  trendButton.disabled = true;
  trendButton.querySelector("span:first-child").textContent = "Researching current trends...";
  trendStatus.textContent = "Searching recent trend trackers, entertainment sources and public reporting. This can take a little longer than draft feedback.";
  trendResults.hidden = true;
  try {
    const response = await fetch("/api/trends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: document.getElementById("trend-category").value,
        focus: document.getElementById("trend-focus").value.trim()
      })
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Couldn't research current trends.");
    renderTrends(payload.results);
    trendStatus.textContent = `Research complete · ${payload.model || "AI model"}`;
    trendResults.hidden = false;
    trendResults.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    trendStatus.textContent = error.message || "Something went wrong. Please try again.";
  } finally {
    trendButton.disabled = false;
    trendButton.querySelector("span:first-child").textContent = "Find trends & pitches";
  }
});

function renderTrends(data) {
  document.getElementById("trend-window").textContent = data.research_window || "Recent public web research";
  document.getElementById("trend-overview").textContent = data.overview || "Here are the current signals and possible story directions.";
  const trendCards = document.getElementById("trend-cards");
  trendCards.replaceChildren();
  (data.trends || []).forEach(item => {
    const card = document.createElement("article");
    card.className = "trend-card";
    addText(card, "span", "card-kicker", `${item.category} · ${item.platform}`);
    addText(card, "h4", "", item.name);
    addText(card, "p", "", item.what_is_happening);
    addText(card, "p", "trend-evidence", item.evidence);
    addText(card, "p", "trend-momentum", `Signal: ${item.momentum}`);
    addText(card, "p", "", item.her_campus_relevance);
    addSourceLink(card, item.source_title, item.source_url, item.source_date);
    trendCards.append(card);
  });
  if (!trendCards.children.length) addText(trendCards, "p", "", "No well-supported trend signals were returned for this search window.");

  const pitchCards = document.getElementById("pitch-cards");
  pitchCards.replaceChildren();
  (data.pitches || []).forEach(item => {
    const card = document.createElement("article");
    card.className = "pitch-card";
    addText(card, "span", "card-kicker", item.category);
    addText(card, "h4", "", item.headline);
    addText(card, "p", "", item.angle);
    addText(card, "p", "pitch-why", `Why now: ${item.why_now}`);
    addText(card, "strong", "question-label", "Questions to report out");
    const questions = document.createElement("ul");
    (item.reporting_questions || []).forEach(q => addText(questions, "li", "", q));
    card.append(questions);
    if (item.suggested_sources?.length) addText(card, "p", "pitch-sources", `Potential sources: ${item.suggested_sources.join("; ")}`);
    addText(card, "p", "pitch-format", `Possible format: ${item.format}`);
    addText(card, "p", "pitch-evidence", item.evidence_note);
    pitchCards.append(card);
  });
  if (!pitchCards.children.length) addText(pitchCards, "p", "", "No pitches could be grounded in the available sources this time.");

  const watchlist = document.getElementById("watchlist");
  watchlist.replaceChildren();
  (data.entertainment_watchlist || []).forEach(item => {
    const card = document.createElement("article");
    card.className = "watch-card";
    addText(card, "span", "card-kicker", item.type);
    addText(card, "h4", "", item.title);
    addText(card, "p", "", item.signal);
    addText(card, "p", "", item.possible_angle);
    addSourceLink(card, item.source_title, item.source_url, item.source_date);
    watchlist.append(card);
  });
  if (!watchlist.children.length) addText(watchlist, "p", "", "No entertainment titles met the current-evidence threshold for this search.");
  renderList("trend-caveats", data.caveats || [], "ul");
}

function addSourceLink(parent, title, url, date) {
  const row = document.createElement("p");
  row.className = "source-line";
  const link = document.createElement("a");
  link.textContent = title || "Source";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Invalid URL");
    link.href = parsed.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  } catch {
    link.removeAttribute("href");
    link.textContent += " (link unavailable)";
  }
  row.append(link, document.createTextNode(` · ${date || "Date not listed"}`));
  parent.append(row);
}
