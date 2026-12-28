import os
import unittest
from unittest.mock import patch

from gamewiki_agent.config import Settings


class ModelConfigTest(unittest.TestCase):
    def test_existing_openai_configuration_still_works(self):
        with patch.dict(os.environ, {"GAMEWIKI_MODEL": "gpt-4o-mini", "OPENAI_API_KEY": "test-key"}, clear=True):
            settings = Settings.from_environment()
        self.assertEqual(settings.model_provider, "openai")

    def test_deepseek_never_falls_back_to_the_openai_key(self):
        env = {
            "GAMEWIKI_MODEL_PROVIDER": "deepseek", "GAMEWIKI_MODEL": "deepseek-flash",
            "OPENAI_API_KEY": "openai-test-key",
        }
        with patch.dict(os.environ, env, clear=True):
            with self.assertRaisesRegex(ValueError, "DEEPSEEK_API_KEY"):
                Settings.from_environment()

        with patch.dict(os.environ, {**env, "DEEPSEEK_API_KEY": "deepseek-test-key"}, clear=True):
            settings = Settings.from_environment()
        self.assertEqual(settings.model_api_key, "deepseek-test-key")
        self.assertNotIn("deepseek-test-key", repr(settings))

    def test_invalid_provider_is_not_silently_treated_as_openai(self):
        with patch.dict(os.environ, {"GAMEWIKI_MODEL_PROVIDER": "deep-seek"}, clear=True):
            with self.assertRaisesRegex(ValueError, "GAMEWIKI_MODEL_PROVIDER"):
                Settings.from_environment()
