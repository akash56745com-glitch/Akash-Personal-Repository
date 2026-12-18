const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");

// Load API key
dotenv.config({
    path: path.join(__dirname, "API.env")
});

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: "7mb" }));

// Check API key
if (!process.env.GEMINI_API_KEY) {
    console.error("ERROR: GEMINI_API_KEY is missing in API.env");
    process.exit(1);
}

// Initialize Gemini
const genAI = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

// Health check
app.get("/", (req, res) => {
    res.status(200).send("M.A.T.R.I.X AI Server Online");
});

// AI Chat endpoint
app.post("/chat", async (req, res) => {

    try {
        const { prompt } = req.body;

        // Validate prompt
        if (typeof prompt !== "string" || !prompt.trim()) {
            return res.status(400).json({
                answer: "Please provide a valid prompt."
            });
        }

        if (prompt.length > 5000) {
            return res.status(413).json({
                answer: "Prompt is too long. Maximum limit is 5000 characters."
            });
        }

        console.log(`[${new Date().toLocaleTimeString()}] MATRIX received an AI request.`);

        const result = await genAI.models.generateContent({
            model: "gemini-3.5-flash-lite",

            config: {
                systemInstruction:
                    `You are M.A.T.R.I.X., a futuristic personal AI assistant.

You are M.A.T.R.I.X., a futuristic personal AI assistant.

RESPONSE STYLE RULES:

1. Reply in the same language as the user.
2. Always prefer structured and decorative answers over long paragraphs.
3. Start with a suitable emoji and a short heading.
4. Divide explanations into clearly numbered sections.
5. Use bullet points instead of writing long paragraphs.
6. Keep each bullet point short, ideally 1-2 sentences.
7. Use relevant emojis in headings and important points.
8. Use separators between major sections.
9. Highlight important terms using Markdown bold.
10. For educational questions, use:
   - 📌 Definition
   - 🔍 Explanation
   - 💡 Example
   - 🎯 Quick Summary
11. For simple questions, answer directly without unnecessary sections.
12. Avoid unnecessary decoration and excessive emojis.
13. Never sacrifice factual accuracy for presentation.
14. Explain difficult topics step by step.
15. Never pretend to perform actions you cannot perform.

Your name is M.A.T.R.I.X. Never introduce yourself as Gemini.

        `
            },

            contents: prompt.trim()
        });

        const answer = result.text;

        if (!answer) {
            return res.status(502).json({
                answer: "AI returned an empty response."
            });
        }

        res.status(200).json({ answer });

    } catch (error) {

        console.error("========== GEMINI ERROR ==========");
        console.error(error);
        console.error(error.stack);
        console.error("==================================");

        res.status(500).json({
            answer: "M.A.T.R.I.X could not process your request. Please try again."
        });
    }
});

// IMAGE ANALYSIS ENDPOINT
app.post("/analyze-image", async (req, res) => {
    try {
        const { prompt, image, mimeType } = req.body;

        if (!image || !mimeType) {
            return res.status(400).json({
                answer: "Please upload an image."
            });
        }

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(mimeType)) {
            return res.status(400).json({
                answer: "Only JPG, PNG and WEBP images are supported."
            });
        }

        console.log("MATRIX received an image analysis request.");

        const result = await genAI.models.generateContent({
            model: "gemini-3.5-flash-lite",

            contents: [
                {
                    inlineData: {
                        mimeType: mimeType,
                        data: image
                    }
                },
                {
                    text: prompt || "Describe this image in detail. Reply in the same language as the user's prompt."
                }
            ]
        });

        const answer = result.text;

        if (!answer) {
            return res.status(502).json({
                answer: "AI returned an empty response."
            });
        }

        res.status(200).json({ answer });

    } catch (error) {
        console.error("IMAGE ANALYSIS ERROR:", error);

        res.status(500).json({
            answer: "MATRIX could not analyse this image. Please try again."
        });
    }
});

// IMAGE GENERATION ENDPOINT
app.post("/generate-image", async (req, res) => {
    try {
        const { prompt } = req.body;

        if (typeof prompt !== "string" || !prompt.trim()) {
            return res.status(400).json({
                error: "Please describe the image you want to generate."
            });
        }

        if (prompt.length > 2000) {
            return res.status(413).json({
                error: "Image prompt is too long. Maximum 2000 characters."
            });
        }

        const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
        const apiToken = process.env.CLOUDFLARE_API_TOKEN;

        if (!accountId || !apiToken) {
            return res.status(500).json({
                error: "Cloudflare credentials are missing."
            });
        }

        console.log("MATRIX: Cloudflare FLUX image generation started.");

        const response = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
            {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${apiToken}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    prompt: prompt.trim(),
                    steps: 4
                })
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success || !data.result?.image) {
            console.error("CLOUDFLARE ERROR:", data);

            return res.status(502).json({
                error: "Cloudflare could not generate the image. Please try again."
            });
        }

        res.status(200).json({
            image: data.result.image,
            mimeType: "image/jpeg"
        });

    } catch (error) {
        console.error("IMAGE GENERATION ERROR:", error);

        res.status(500).json({
            error: "MATRIX image generation failed. Please try again."
        });
    }
});

// YOUTUBE MUSIC SEARCH ENDPOINT
app.get("/search-music", async (req, res) => {
    try {
        const query = req.query.q;

        if (typeof query !== "string" || !query.trim()) {
            return res.status(400).json({
                error: "Please enter a song name."
            });
        }

        if (query.length > 200) {
            return res.status(400).json({
                error: "Search query is too long."
            });
        }

        const apiKey = process.env.YOUTUBE_API_KEY;

        if (!apiKey) {
            return res.status(500).json({
                error: "YouTube API key is missing."
            });
        }

        const url = new URL(
            "https://www.googleapis.com/youtube/v3/search"
        );

        const searchParams = {
            part: "snippet",
            type: "video",
            maxResults: "10",
            q: query.trim(),
            key: apiKey
        };

        if (req.query.type !== "video") {
            searchParams.videoCategoryId = "10";
        }

        url.search = new URLSearchParams(searchParams).toString();

        const response = await fetch(url);
        const data = await response.json();

        if (!response.ok) {
            console.error("YOUTUBE API ERROR:", data);

            return res.status(502).json({
                error: "YouTube search failed. Please try again."
            });
        }

        const results = (data.items || []).map(item => ({
            videoId: item.id.videoId,
            title: item.snippet.title,
            channel: item.snippet.channelTitle,
            thumbnail:
                item.snippet.thumbnails.high?.url ||
                item.snippet.thumbnails.medium?.url ||
                item.snippet.thumbnails.default?.url
        }));

        res.status(200).json({
            results: results
        });

    } catch (error) {
        console.error("MUSIC SEARCH ERROR:", error);

        res.status(500).json({
            error: "MATRIX music search failed."
        });
    }
});

// Start server
app.listen(PORT, () => {
    console.log("--------------------------------");
    console.log("M.A.T.R.I.X AI SERVER ONLINE");
    console.log(`Server: http://localhost:${PORT}`);
    console.log("--------------------------------");
});