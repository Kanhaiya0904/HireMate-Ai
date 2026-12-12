# HireMate AI — Interview Studio

HireMate is a mock-interview web app. Choose a role, optionally upload a resume, and answer questions tailored to your experience. After the interview, you get a scorecard with feedback on technical knowledge, communication, and role fit.

The React studio runs locally with esbuild. Flask handles uploads, calls Gemini, and saves interviews and scorecards in PostgreSQL.

## Try an interview

1. Open **HireMate → Open studio**. Enter a job role, an optional company, and a question count from 1 to 10.
2. Upload a text-based PDF or UTF-8 TXT resume for a role-specific review, or skip the upload. Select **Prepare interview**.
3. Answer each question by typing or using dictation in a supported browser. You can revisit earlier answers before submitting.
4. Select **Get scorecard** to see your overall score out of 100, three component scores out of 10, and written feedback. Select **Download report** to save the questions, answers, and feedback as a text file.

For a quick demo, choose **Backend Developer**, select **1 question**, and skip the resume. This flow makes one Gemini request for questions and one for scoring. A resume review adds a third request.

## Run locally on Windows

You’ll need Python 3.12, Node.js with npm, PostgreSQL with the `psql` client, and a Gemini API key with access to a text model that supports the Interactions API. The examples use PostgreSQL 19 on port 5432. Adjust its installation path and port if yours differ.

### 1. Clone and install the web backend

```powershell
git clone https://github.com/Kanhaiya0904/HireMate-Ai.git
cd HireMate-Ai
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install Flask flask-cors pdfminer.six "psycopg>=3.2,<4" python-dotenv google-genai
```

These packages cover the Flask app. The older standalone Python interview scripts have separate speech and Gemini SDK dependencies.

### 2. Create the database

From the project root, open PostgreSQL as an administrator:

```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

For a fresh installation, enter these lines at the `postgres=#` prompt. The password prompt sets the password for the application role.

```sql
CREATE ROLE hiremate_app LOGIN;
\password hiremate_app
CREATE DATABASE hiremate_backend OWNER hiremate_app;
\q
```

If you already have that role and database, reuse them. From PowerShell, apply the schema as the application role:

```powershell
& "C:\Program Files\PostgreSQL\19\bin\psql.exe" -h 127.0.0.1 -p 5432 -U hiremate_app -d hiremate_backend -v ON_ERROR_STOP=1 --single-transaction -f .\schema.sql
```

### 3. Configure the environment

Create a file named `.env` **beside `app.py`**. Replace the password, key, and model placeholders with your own values. The model value is the bare model ID available to your API project.

```dotenv
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=hiremate_backend
PGUSER=hiremate_app
PGPASSWORD='your-application-role-password'
PSYCOPG_IMPL=python
POSTGRES_BIN='C:/Program Files/PostgreSQL/19/bin'
GEMINI_API_KEY='your-server-side-key'
GEMINI_MODEL='your-model-id'
```

The Windows setup uses the PostgreSQL client DLLs in `POSTGRES_BIN`. Keep credentials in the local `.env` file. The browser sends requests to Flask and does not need the Gemini key.

### 4. Start Flask and the React studio

**Terminal 1** — from the repository root:

```powershell
.\.venv\Scripts\python.exe .\app.py
```

Open <http://127.0.0.1:5000/health>. The expected response is `{"database":"connected","status":"ok"}`. This checks access to both PostgreSQL tables. A live interview also requires a working Gemini connection and available quota.

**Terminal 2** — from the repository root:

```powershell
cd .\Frontend-React
npm ci
npm start
```

Open **<http://localhost:5173>**. Use this hostname to match Flask’s default allowed origin. On later runs, use `npm start` in the same folder. To generate a static build, run `npm run build`; the output goes to `Frontend-React/dist/`.

## API

| Method and route | Request | Result |
| --- | --- | --- |
| `GET /health` | None | Database readiness |
| `POST /resume-score` | Multipart fields: `role`, `resume` | Resume ID, filename, role, and written evaluation |
| `POST /interview` | JSON: `jobRole`, optional `companyName`, `numQuestions`, `resume_id` | Interview ID and ordered questions with IDs and text |
| `POST /evaluate` | JSON: `interview_id`, `answers` (strings in question order) | Technical, communication, and role-fit scores, overall score, and feedback |

Resume uploads support PDF and TXT up to **5 MiB**. Scanned PDFs need a text layer. Each answer must contain some non-whitespace text and be at most 5,000 characters long.

### Scoring and retries

The backend averages the three component scores, multiplies by 10, and rounds to a whole number. For example, technical **6.5**, communication **8.5**, and role fit **7** produce **73/100**.

PostgreSQL stores resume evaluations in `resume_reviews` and interview questions, submitted answers, and final evaluations in `interviews`. A conditional update protects a completed scorecard from being overwritten. Repeating an already-completed submission with identical answers returns its saved scorecard. Submitting changed answers for that interview returns `409 Conflict`.

If scoring is slow, **Stop waiting** returns to your answers. The server may still finish the request. Retry with the same answers to retrieve a completed score. Refreshing the page starts a new browser session.

## Tests

From the repository root:

```powershell
.\.venv\Scripts\python.exe -m unittest -v test_evaluation
```

The route tests use controlled Gemini responses and database mocks. They cover duplicate submissions, conflicting answers, temporary provider failures, and quota handling. To check persistence after a live interview, connect to `hiremate_backend` and run:

```sql
SELECT role,
       jsonb_array_length(questions) AS question_count,
       jsonb_array_length(qa) AS answer_count,
       evaluation->>'total_score' AS score
FROM public.interviews
WHERE evaluation IS NOT NULL
ORDER BY created_at DESC
LIMIT 5;
```

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Studio loads but cannot reach Flask | Start the backend on port 5000, visit the health endpoint, and open the frontend at `http://localhost:5173`. |
| Psycopg reports a DLL or `libpq` error on Windows | Verify that `POSTGRES_BIN` points to the PostgreSQL directory containing `libpq.dll` and that `PSYCOPG_IMPL=python` is set. |
| Gemini reports `429` | Check the model’s quota in the API project associated with your key. Wait for the indicated reset or use a model available within that project’s quota. |
| Gemini reports `503` or times out | Retry later. During evaluation, keep the tab open to preserve the answers for retry. |
| Port 5173 is occupied | Stop the old frontend process with Ctrl+C before running `npm start` in `Frontend-React`. |

## Project layout

| Path | Purpose |
| --- | --- |
| `app.py` | Flask routes, input validation, Gemini calls, and scorecard persistence |
| `db.py`, `schema.sql` | PostgreSQL connection settings and table definitions |
| `test_evaluation.py` | Backend regression tests |
| `Frontend-React/` | Current React studio, esbuild configuration, and local visual assets |
| `Frontend/` | Earlier Vite frontend retained in the repository |
| `CE.py`, `Execution.py`, `Interview_agent.py`, `Resume_Scoring.py` | Earlier standalone interview and resume tools |

HireMate is a local, single-user practice project. Resume text and interview answers are sent to Gemini for assessment, and reviews and scorecards are stored in the configured database. Use sample candidate data for demonstrations.
