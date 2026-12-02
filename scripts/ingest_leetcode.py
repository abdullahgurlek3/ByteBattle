#!/usr/bin/env python3
"""Ingest newfacade/LeetCodeDataset JSONL files into ByteBattle SQLite database."""

import ast
import json
import os
import re
import sqlite3
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "bytebattle.db"
RAW_FILES = [
    ROOT / "data" / "raw" / "LeetCodeDataset-train.jsonl",
    ROOT / "data" / "raw" / "LeetCodeDataset-test.jsonl",
]

MAX_CASES_PER_PROBLEM = 15


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def map_py_type(annotation_node) -> str | None:
    if annotation_node is None:
        return None
    src = ast.unparse(annotation_node).replace(" ", "")
    # Unwrap Optional[...]
    if src.startswith("Optional[") and src.endswith("]"):
        src = src[len("Optional[") : -1]

    mapping = {
        "int": "int",
        "str": "String",
        "bool": "boolean",
        "float": "double",
        "List[int]": "int[]",
        "list[int]": "int[]",
        "List[str]": "List<String>",
        "list[str]": "List<String>",
        "List[float]": "double[]",
        "list[float]": "double[]",
        "List[bool]": "boolean[]",
        "list[bool]": "boolean[]",
        "List[List[int]]": "List<List<Integer>>",
        "list[list[int]]": "List<List<Integer>>",
        "List[List[str]]": "List<List<String>>",
        "list[list[str]]": "List<List<String>>",
        "ListNode": "ListNode",
        "TreeNode": "TreeNode",
    }
    return mapping.get(src)


def parse_starter(starter_code: str):
    """Extract method name, params, and return type from Python class Solution."""
    try:
        tree = ast.parse(starter_code)
    except SyntaxError:
        try:
            tree = ast.parse(starter_code.rstrip() + "\n        pass\n")
        except SyntaxError:
            return None

    sol_class = None
    for node in tree.body:
        if isinstance(node, ast.ClassDef) and node.name == "Solution":
            sol_class = node
            break
    if sol_class is None:
        return None

    methods = [n for n in sol_class.body if isinstance(n, ast.FunctionDef) and not n.name.startswith("__")]
    if len(methods) != 1:
        return None

    fn = methods[0]
    ret_type = map_py_type(fn.returns)
    if not ret_type:
        return None

    params = []
    for arg in fn.args.args:
        if arg.arg == "self":
            continue
        jtype = map_py_type(arg.annotation)
        if not jtype:
            return None
        params.append({"name": arg.arg, "type": jtype})

    if not params:
        return None

    return {
        "methodName": fn.name,
        "params": params,
        "returnType": ret_type,
        "compareMode": "EXACT",
    }


def build_java_starter(driver_config: dict) -> str:
    params_str = ", ".join(f"{p['type']} {p['name']}" for p in driver_config["params"])
    ret = driver_config["returnType"]
    method = driver_config["methodName"]
    return (
        f"class Solution {{\n"
        f"    public {ret} {method}({params_str}) {{\n"
        f"        \n"
        f"    }}\n"
        f"}}"
    )


def parse_input_str(input_str: str, expected_param_names: list[str]) -> dict | None:
    """Parse 'n = 7, queries = [[0,5],[1,6]]' safely via Python AST."""
    try:
        call_expr = ast.parse(f"__f({input_str})", mode="eval").body
        if not isinstance(call_expr, ast.Call):
            return None
        if call_expr.keywords:
            result = {}
            for kw in call_expr.keywords:
                if kw.arg is None:
                    return None
                result[kw.arg] = ast.literal_eval(kw.value)
            if set(result.keys()) != set(expected_param_names):
                return None
            return result
        elif len(call_expr.args) == len(expected_param_names):
            return {
                name: ast.literal_eval(arg_node)
                for name, arg_node in zip(expected_param_names, call_expr.args)
            }
    except Exception:
        return None
    return None


def parse_output_str(output_str: str):
    try:
        return True, ast.literal_eval(output_str)
    except Exception:
        return False, None


def main():
    if not DB_PATH.exists():
        raise SystemExit(f"Database not found at {DB_PATH}. Initialize it first.")

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("PRAGMA journal_mode = WAL;")
    cur.execute("PRAGMA foreign_keys = ON;")

    existing_slugs = {row[0] for row in cur.execute("SELECT slug FROM problems")}
    tag_cache = {row[0]: row[1] for row in cur.execute("SELECT slug, id FROM tags")}

    inserted = 0
    skipped = 0

    conn.execute("BEGIN")
    try:
        for path in RAW_FILES:
            if not path.exists():
                continue
            with path.open("r", encoding="utf-8") as f:
                for line in f:
                    if not line.strip():
                        continue
                    rec = json.loads(line)
                    slug = rec.get("task_id")
                    if not slug or slug in existing_slugs:
                        skipped += 1
                        continue

                    driver = parse_starter(rec.get("starter_code") or "")
                    if not driver:
                        skipped += 1
                        continue

                    param_names = [p["name"] for p in driver["params"]]
                    raw_cases = rec.get("input_output") or []
                    parsed_cases = []
                    for tc in raw_cases[:MAX_CASES_PER_PROBLEM]:
                        inp = parse_input_str(tc.get("input", ""), param_names)
                        ok_out, exp = parse_output_str(tc.get("output", ""))
                        if inp is None or not ok_out:
                            continue
                        parsed_cases.append((inp, exp))

                    if len(parsed_cases) < 2:
                        skipped += 1
                        continue

                    diff = (rec.get("difficulty") or "MEDIUM").upper()
                    if diff not in ("EASY", "MEDIUM", "HARD"):
                        diff = "MEDIUM"

                    title = " ".join(w.capitalize() for w in slug.split("-"))
                    qid = rec.get("question_id")
                    desc = rec.get("problem_description") or ""
                    java_starter = {"java": build_java_starter(driver)}

                    if qid and isinstance(qid, int):
                        cur.execute(
                            """
                            INSERT OR IGNORE INTO problems
                              (id, slug, title, difficulty, description_md, starter_code_json, driver_config_json, time_limit_ms, memory_limit_kb)
                            VALUES (?, ?, ?, ?, ?, ?, ?, 2000, 262144)
                            """,
                            (
                                qid,
                                slug,
                                title,
                                diff,
                                desc,
                                json.dumps(java_starter),
                                json.dumps(driver),
                            ),
                        )
                        if cur.rowcount == 0:
                            cur.execute(
                                """
                                INSERT INTO problems
                                  (slug, title, difficulty, description_md, starter_code_json, driver_config_json, time_limit_ms, memory_limit_kb)
                                VALUES (?, ?, ?, ?, ?, ?, 2000, 262144)
                                """,
                                (
                                    slug,
                                    title,
                                    diff,
                                    desc,
                                    json.dumps(java_starter),
                                    json.dumps(driver),
                                ),
                            )
                            problem_id = cur.lastrowid
                        else:
                            problem_id = qid
                    else:
                        cur.execute(
                            """
                            INSERT INTO problems
                              (slug, title, difficulty, description_md, starter_code_json, driver_config_json, time_limit_ms, memory_limit_kb)
                            VALUES (?, ?, ?, ?, ?, ?, 2000, 262144)
                            """,
                            (
                                slug,
                                title,
                                diff,
                                desc,
                                json.dumps(java_starter),
                                json.dumps(driver),
                            ),
                        )
                        problem_id = cur.lastrowid

                    existing_slugs.add(slug)

                    for tag_name in rec.get("tags") or []:
                        t_slug = slugify(tag_name)
                        if not t_slug:
                            continue
                        if t_slug not in tag_cache:
                            cur.execute(
                                "INSERT OR IGNORE INTO tags (slug, name) VALUES (?, ?)",
                                (t_slug, tag_name),
                            )
                            row = cur.execute("SELECT id FROM tags WHERE slug = ?", (t_slug,)).fetchone()
                            tag_cache[t_slug] = row[0]
                        cur.execute(
                            "INSERT OR IGNORE INTO problem_tags (problem_id, tag_id) VALUES (?, ?)",
                            (problem_id, tag_cache[t_slug]),
                        )

                    for idx, (inp, exp) in enumerate(parsed_cases):
                        cur.execute(
                            """
                            INSERT INTO test_cases (id, problem_id, ordinal, is_sample, input_data, expected_output)
                            VALUES (?, ?, ?, ?, ?, ?)
                            """,
                            (
                                str(uuid.uuid4()),
                                problem_id,
                                idx + 1,
                                1 if idx < 2 else 0,
                                json.dumps(inp),
                                json.dumps(exp),
                            ),
                        )

                    inserted += 1

        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    print(f"Ingestion complete: inserted={inserted}, skipped={skipped}")


if __name__ == "__main__":
    main()
