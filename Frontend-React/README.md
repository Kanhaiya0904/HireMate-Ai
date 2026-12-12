# HireMate Interview Studio

Extract the Frontend-React folder beside the existing Flask app.py. Stop the old frontend with Ctrl+C and keep Flask running on 127.0.0.1:5000. From the HireMate-Ai-main project folder in PowerShell:

    cd .\Frontend-React
    npm ci
    npm start

Open http://localhost:5173 so the browser origin matches the existing Flask CORS setting. Requires Node.js and npm. The client uses React and esbuild. To compile static files into dist, use npm run build. Local assets are copied when the script starts; restart it after editing assets or index.html.

Edit src/main.jsx for screens and API requests and src/style.css for layout and colors. The original logo is assets/mark.png. The hero uses locally bundled, responsive WebP images. There are no runtime external fonts or image services.

The client posts multipart resume and role to /resume-score, JSON jobRole/companyName/numQuestions/optional resume_id to /interview, then interview_id and an ordered array of answer strings to /evaluate. Errors retain the current form and answers. A completed scorecard can be downloaded as a text report. A refresh starts a new browser session. Optional dictation uses the browser's speech recognition and microphone permission.
