import unittest
import io
from unittest.mock import patch

from app import app


class EvaluationRetryTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()
        self.interview_id = "00000000-0000-0000-0000-000000000001"
        self.question = "How did you test the API?"
        self.answer = "I tested the Flask endpoint and verified the database row."
        self.scorecard = {
            "technical": 6.5,
            "communication": 8.5,
            "role_fit": 7,
            "total_score": 73,
            "feedback": "Clear explanation of the test.",
        }

        # Simulate a database row for an already-completed interview.
        db = self.enterContext(patch("app.get_connection"))
        connection = db.return_value.__enter__.return_value
        connection.execute.return_value.fetchone.return_value = (
            "Backend Developer",
            [self.question],
            [{"question": self.question, "answer": self.answer}],
            self.scorecard,
        )
        self.connection = connection
        self.gemini = self.enterContext(patch("app.genai.Client"))

    def submit(self, answer):
        return self.client.post(
            "/evaluate",
            json={"interview_id": self.interview_id, "answers": [answer]},
        )

    def test_identical_answers_return_saved_scorecard(self):
        response = self.submit(self.answer)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.get_json(),
            {"interview_id": self.interview_id, **self.scorecard},
        )
        self.gemini.assert_not_called()
        self.connection.execute.assert_called_once()

    def test_changed_answer_is_rejected(self):
        response = self.submit("A different answer.")

        self.assertEqual(response.status_code, 409)
        self.assertEqual(
            response.get_json()["error"],
            "This interview was already scored with different answers.",
        )
        self.gemini.assert_not_called()
        self.connection.execute.assert_called_once()

    def test_gemini_unavailable_leaves_interview_unscored(self):
        # This interview has questions but no saved answers or evaluation yet.
        self.connection.execute.return_value.fetchone.return_value = (
            "Backend Developer",
            [self.question],
            None,
            None,
        )

        class GeminiUnavailable(Exception):
            status_code = 503

        client = self.gemini.return_value.__enter__.return_value
        client.interactions.create.side_effect = GeminiUnavailable("Service busy")

        settings = {"GEMINI_API_KEY": "test-key", "GEMINI_MODEL": "test-model"}
        with patch("app.dotenv_values", return_value=settings):
            response = self.submit(self.answer)

        self.assertEqual(response.status_code, 503)
        self.assertIn("retry", response.get_json()["error"].lower())
        client.interactions.create.assert_called_once()

        # The only SQL operation should be the initial interview lookup.
        self.connection.execute.assert_called_once()
        sql = self.connection.execute.call_args.args[0]
        self.assertTrue(sql.lstrip().upper().startswith("SELECT"))

    def test_resume_upload_can_retry_when_gemini_is_busy(self):
        class GeminiUnavailable(Exception):
            status_code = 503

        client = self.gemini.return_value.__enter__.return_value
        client.interactions.create.side_effect = GeminiUnavailable("Service busy")

        settings = {"GEMINI_API_KEY": "test-key", "GEMINI_MODEL": "test-model"}
        with patch("app.dotenv_values", return_value=settings):
            response = self.client.post(
                "/resume-score",
                data={
                    "role": "Backend Developer",
                    "resume": (io.BytesIO(b"Built a Flask API."), "resume.txt"),
                },
            )

        self.assertEqual(response.status_code, 503)
        self.assertIn("retry", response.get_json()["error"].lower())
        client.interactions.create.assert_called_once()
        self.connection.execute.assert_not_called()

    def test_gemini_quota_limit_returns_429_on_all_three_routes(self):
        class QuotaExceeded(Exception):
            status_code = 429

        client = self.gemini.return_value.__enter__.return_value
        client.interactions.create.side_effect = QuotaExceeded("Daily limit reached")

        # /evaluate needs an existing interview that has not been scored yet.
        self.connection.execute.return_value.fetchone.return_value = (
            "Backend Developer", [self.question], None, None
        )

        settings = {"GEMINI_API_KEY": "test-key", "GEMINI_MODEL": "test-model"}
        with patch("app.dotenv_values", return_value=settings):
            responses = {
                "/resume-score": self.client.post(
                    "/resume-score",
                    data={
                        "role": "Backend Developer",
                        "resume": (io.BytesIO(b"Built a Flask API."), "resume.txt"),
                    },
                ),
                "/interview": self.client.post(
                    "/interview",
                    json={"jobRole": "Backend Developer", "numQuestions": 1},
                ),
                "/evaluate": self.submit(self.answer),
            }

        for route, response in responses.items():
            with self.subTest(route=route):
                self.assertEqual(response.status_code, 429)
                self.assertIn("limit", response.get_json()["error"].lower())