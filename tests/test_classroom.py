"""Smoke tests for session boundaries and the learning workflow."""
import base64
import io
import json
from pathlib import Path
import unittest
import zipfile

from classroom.service import Classroom


class ClassroomTest(unittest.TestCase):
    def setUp(self):
        self.session = Classroom()

    def test_writing(self):
        example = "guess = 35\nprint(guess)"
        for code in [example, "print(35)"]:
            result = self.session.dispatch("class", {"code": code, "writing": {"example": example}})
            self.assertEqual(result["writing"]["ok"], code == example)
        with self.assertRaises(ValueError):
            self.session.dispatch("class", {"code": "import os"})

    def test_validation_and_export(self):
        data = self.session.dispatch("table", {})
        self.assertIsNone(data["prior"])
        cfg = {"target": "yield_wt_pct", "group": "paper_id", "features": ["temperature_C"],
               "model": "ridge", "params": {"alpha": 1}}
        result = self.session.dispatch("cv", {"token": data["token"], "cfg": cfg})
        self.assertEqual(len(result["points"]), 288)
        self.assertEqual(len(result["folds"]), 3)
        req = {"run": result["run"]}
        first = self.session.dispatch("test", req)
        self.assertEqual(len(first["points"]), 48)
        self.assertFalse(first["prior"])
        self.assertTrue(self.session.dispatch("test", req)["prior"])
        other = Classroom()
        self.assertIsNone(other.dispatch("table", {})["prior"])
        with self.assertRaises(ValueError):
            other.dispatch("export", req)
        blob = self.session.dispatch("export", {"run": first["run"]})
        with zipfile.ZipFile(io.BytesIO(base64.b64decode(blob))) as package:
            self.assertIsNone(package.testzip())
            self.assertIn("test.csv", package.namelist())
            self.assertEqual(len(json.loads(package.read("results.json"))["points"]), 48)
            compile(package.read("reproduce.py"), "reproduce.py", "exec")

    def test_project_holdout(self):
        folder = Path(__file__).resolve().parents[1] / "classroom/static/project"
        def upload(name):
            data = (folder / name).read_bytes()
            return {"file": {"name": name, "data": base64.b64encode(data).decode()}}
        with self.assertRaises(ValueError):
            self.session.dispatch("table", upload("test.csv"))
        project = self.session.dispatch("table", upload("develop.csv"))
        self.assertTrue(project["project"])
        cfg = {"target": "产油率_pct", "group": "文献来源", "features": ["温度_C"],
               "model": "tree", "params": {}}
        result = self.session.dispatch("cv", {"token": project["token"], "cfg": cfg})
        held = self.session.dispatch("test", {"run": result["run"], **upload("test.csv")})
        self.assertEqual(len(held["points"]), 45)
