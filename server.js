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

// MONGODB DATABASE CONNECTION
const mongoose = require("mongoose");

const bcrypt = require("bcryptjs");
const session = require("express-session");
const MongoStore = require("connect-mongo").default;

mongoose.connect(process.env.MONGODB_URI)
    .then(() => console.log("MONGODB CONNECTED SUCCESSFULLY"))
    .catch((error) => console.error("MONGODB CONNECTION ERROR:", error));

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
    origin: [
        "https://matrix-ai-dusky.vercel.app",
        "http://localhost:5500",
        "http://127.0.0.1:5500"
    ],
    credentials: true
}));

app.use(express.json({ limit: "7mb" }));

// PERSISTENT LOGIN SESSION
app.set("trust proxy", 1);

app.use(session({
    name: "matrix.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
        mongoUrl: process.env.MONGODB_URI,
        collectionName: "sessions",
        ttl: 30 * 24 * 60 * 60
    }),
    cookie: {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        maxAge: 30 * 24 * 60 * 60 * 1000
    }
}));

// Check API key
if (!process.env.GEMINI_API_KEY) {
    console.error("ERROR: GEMINI_API_KEY is missing in API.env");
    process.exit(1);
}

// USER ACCOUNT MODEL
const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true
    },
    password: {
        type: String,
        required: true
    }
}, {
    timestamps: true
});

const User = mongoose.model("User", userSchema);

// Initialize Gemini
const genAI = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

// USER SIGNUP API
app.post("/auth/signup", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "All fields are required."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 8 characters."
            });
        }

        const existingUser = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "Email already registered."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const newUser = await User.create({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password: hashedPassword
        });

        req.session.userId = newUser._id.toString();

        req.session.save((error) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Session creation failed."
                });
            }

            res.status(201).json({
                success: true,
                message: "Account created successfully!",
                user: {
                    name: newUser.name,
                    email: newUser.email
                }
            });
        });

    } catch (error) {
        console.error("SIGNUP ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Signup failed."
        });
    }
});

// USER LOGIN API
app.post("/auth/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const user = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        req.session.regenerate((error) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Login session failed."
                });
            }

            req.session.userId = user._id.toString();

            req.session.save((error) => {
                if (error) {
                    return res.status(500).json({
                        success: false,
                        message: "Could not save login session."
                    });
                }

                res.json({
                    success: true,
                    message: "Login successful!",
                    user: {
                        name: user.name,
                        email: user.email
                    }
                });
            });
        });

    } catch (error) {
        console.error("LOGIN ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Login failed."
        });
    }
});

// CHECK LOGIN STATUS
app.get("/auth/me", async (req, res) => {
    try {
        if (!req.session.userId) {
            return res.json({
                loggedIn: false
            });
        }

        const user = await User.findById(req.session.userId)
            .select("name email");

        if (!user) {
            return res.json({
                loggedIn: false
            });
        }

        res.json({
            loggedIn: true,
            user: {
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        console.error("AUTH CHECK ERROR:", error);
        res.status(500).json({
            loggedIn: false
        });
    }
});

// USER LOGOUT API
app.post("/auth/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: "Logout failed."
            });
        }

        res.clearCookie("matrix.sid", {
            httpOnly: true,
            secure: true,
            sameSite: "none"
        });

        res.json({
            success: true,
            message: "Logged out successfully."
        });
    });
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