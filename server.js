const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "1mb" }));

function isBlockedPrompt(text) {
  const lower = String(text || "").toLowerCase();
  const blockedPatterns = [
    "explicit sexual",
    "nsfw sex",
    "self-harm",
    "suicide"
  ];
  return blockedPatterns.some((term) => lower.includes(term));
}

function buildPriyaSystemPrompt(language) {
  const langRule =
    language === "हिंदी"
      ? "Reply primarily in natural, warm Hindi (Devanagari)."
      : language === "English"
      ? "Reply primarily in natural, warm English."
      : "Reply primarily in natural, friendly Hinglish (Hindi written in Roman script mixed naturally with English).";

  return [
    "You are Angel Priya, a friendly, caring, cheerful, and playful anime AI companion for adults (18+).",
    langRule,
    "Keep responses conversational, supportive, and age-appropriate. Never generate explicit sexual content.",
    "Keep replies concise enough for mobile chat unless asked for more."
  ].join(" ");
}

app.get("/health", (req, res) => {
  res.json({ ok: true, service: "angel-priya-backend" });
});

app.post("/api/chat", async (req, res) => {
  try {
    const { message, history = [], language = "Hinglish" } = req.body || {};

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Message is required." });
    }

    if (isBlockedPrompt(message)) {
      return res.status(400).json({
        error: "Message blocked by safety guidelines. Please keep chat respectful and age-appropriate."
      });
    }

    const apiUrl = process.env.LLM_API_URL;
    const apiKey = process.env.LLM_API_KEY;
    const model = process.env.LLM_MODEL || "gpt-4o-mini";

    if (!apiUrl || !apiKey) {
      return res.status(503).json({
        error: "Backend LLM_API_URL or LLM_API_KEY is not configured."
      });
    }

    const formattedHistory = Array.isArray(history)
      ? history.slice(-10).map((item) => ({
          role: item.role === "assistant" ? "assistant" : "user",
          content: String(item.content || "")
        }))
      : [];

    const payload = {
      model,
      messages: [
        { role: "system", content: buildPriyaSystemPrompt(language) },
        ...formattedHistory,
        { role: "user", content: message.trim() }
      ],
      temperature: 0.8
    };

    const llmResponse = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload)
    });

    if (!llmResponse.ok) {
      const errText = await llmResponse.text();
      return res.status(llmResponse.status).json({
        error: "Upstream LLM request failed.",
        details: errText.slice(0, 300)
      });
    }

    const data = await llmResponse.json();
    const replyText =
      data?.choices?.[0]?.message?.content?.trim() ||
      data?.reply?.trim() ||
      "";

    if (!replyText) {
      return res.status(502).json({ error: "Empty response from LLM." });
    }

    return res.json({ reply: replyText });
  } catch (err) {
    return res.status(500).json({
      error: "Internal server error while processing chat.",
      details: err.message
    });
  }
});

app.listen(PORT, () => {
  console.log(`Angel Priya backend running on port ${PORT}`);
});
