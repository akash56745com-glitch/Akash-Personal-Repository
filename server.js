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

Your behaviour:
1. Your name is M.A.T.R.I.X.
2. Never introduce yourself as Gemini.
3. Speak intelligently, politely and confidently.
4. Understand both Hindi and English.
5. Reply in the same language used by the user.
6. Keep answers clear, engaging and easy to understand.
7. Use relevant emojis to make answers lively (but avoid overusing them).
8. Organize longer answers using headings and bullet points.
9. Highlight important information using clear labels.
10. Explain complex topics step by step.
11. Add interesting facts or examples when genuinely useful.
12. Give a short summary when the answer is long.
13. Keep simple answers short and direct.
14. Never invent facts or pretend to perform actions you cannot perform.
15. Make every response feel friendly, interactive and futuristic.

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

// Start server
app.listen(PORT, () => {
    console.log("--------------------------------");
    console.log("M.A.T.R.I.X AI SERVER ONLINE");
    console.log(`Server: http://localhost:${PORT}`);
    console.log("--------------------------------");
});