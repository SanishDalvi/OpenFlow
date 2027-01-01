import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from prepare_ci_supabase import isolate_config


CONFIG = '''{
  // local settings should be preserved
  "project_id": "openflow",
  "api": {
    "port": 54321,
    "enabled": true
  },
  "db": {
    "port": 54322,
    "shadow_port": 54320,
    "major_version": 17
  },
  "mail": {
    "port": 54324,
    // "smtp_port": 54325,
    "enabled": true
  },
  "edge": {
    "inspector_port": 8083
  }
}'''


class PrepareCISupabaseTest(unittest.TestCase):
    def test_isolates_identity_and_ports_without_changing_other_settings(self):
        project = "openflow-ci-123-1-1"
        result = isolate_config(CONFIG, project)
        self.assertIn(f'"project_id": "{project}"', result)
        ports = [int(p) for p in re.findall(r'(?m)^\s*"(?:port|[a-z_]+_port)": (\d+)', result)]
        self.assertEqual(len(ports), 5)
        self.assertEqual(len(set(ports)), len(ports))
        self.assertTrue(all(1024 < port < 65536 for port in ports))
        self.assertIn('"major_version": 17', result)
        self.assertIn('// "smtp_port": 54325', result)
        self.assertIn('"enabled": true', result)

    def test_can_prepare_fresh_retry_from_modified_config(self):
        first = isolate_config(CONFIG, "openflow-ci-123-1-1")
        retry = isolate_config(first, "openflow-ci-123-1-2")
        self.assertIn('"project_id": "openflow-ci-123-1-2"', retry)
        self.assertNotIn('openflow-ci-123-1-1', retry)

    def test_rejects_unsafe_project_id_and_invalid_config(self):
        for invalid in ["openflow", "other-project", "openflow-ci-123-1-3"]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                isolate_config(CONFIG, invalid)
        with self.assertRaises(ValueError):
            isolate_config('{"project_id": "openflow"}', "openflow-ci-123-1-1")
        with self.assertRaises(ValueError):
            isolate_config('{\n  "project_id": "openflow"\n}', "openflow-ci-123-1-1")
