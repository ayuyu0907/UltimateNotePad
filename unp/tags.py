"""Tag management and relationships."""
import sqlite3,re
from datetime import datetime
from contextlib import closing
from flask import request,jsonify
from .core import app
from .db import connect_db

def safe_tag_color(value):
    return value.lower() if isinstance(value, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", value) else "#64748b"


def tag_dict(row):
    item = dict(row)
    item["color"] = safe_tag_color(item["color"])
    return item


def load_tags():
    with closing(connect_db()) as connection:
        connection.row_factory = sqlite3.Row
        return [tag_dict(row) for row in connection.execute(
            "SELECT * FROM tags ORDER BY name COLLATE NOCASE, id"
        )]


def load_note_tags(note_ids):
    """Batch relationship lookups; do not query once per note."""
    ids = list(dict.fromkeys(note_ids))
    result = {note_id: [] for note_id in ids}
    if not ids:
        return result
    with closing(connect_db()) as connection:
        connection.row_factory = sqlite3.Row
        for start in range(0, len(ids), 400):
            batch = ids[start:start + 400]
            placeholders = ",".join("?" for _ in batch)
            sql = f"""
                SELECT nt.note_id, t.id, t.name, t.color, t.created_at
                FROM note_tags AS nt JOIN tags AS t ON t.id = nt.tag_id
                WHERE nt.note_id IN ({placeholders})
                ORDER BY t.name COLLATE NOCASE, t.id
            """
            for row in connection.execute(sql, batch):
                item = tag_dict(row)
                result[item.pop("note_id")].append(item)
    return result


def tag_error(code, status):
    return jsonify(ok=False, error=code), status


def tag_fields():
    name = request.form.get("name", "").strip()
    color = request.form.get("color", "#64748b")
    if not 1 <= len(name) <= 40 or any(ord(char) < 32 or ord(char) == 127 for char in name):
        return None
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        return None
    return name, color.lower()


@app.get("/api/tags")
def tag_state():
    """The editor may be outside the active sidebar filter."""
    raw_id = request.args.get("note_id")
    note_id = request.args.get("note_id", type=int)
    if raw_id is not None and (note_id is None or not 1 <= note_id <= 2**63 - 1):
        return tag_error("invalid", 400)
    try:
        with closing(connect_db()) as connection:
            connection.row_factory = sqlite3.Row
            connection.execute("BEGIN")
            tags = [tag_dict(row) for row in connection.execute(
                "SELECT * FROM tags ORDER BY name COLLATE NOCASE, id"
            )]
            assigned = []
            exists = note_id is not None and connection.execute(
                "SELECT 1 FROM notes WHERE id = ?", (note_id,)
            ).fetchone() is not None
            if exists:
                assigned = [row[0] for row in connection.execute(
                    "SELECT tag_id FROM note_tags WHERE note_id = ?", (note_id,)
                )]
            return jsonify(ok=True, tags=tags, assigned=assigned, note_exists=exists)
    except sqlite3.Error:
        app.logger.exception("Tag state failed")
        return tag_error("database", 500)


@app.post("/tags/create")
def create_tag():
    fields = tag_fields()
    if fields is None:
        return tag_error("invalid", 400)
    try:
        with closing(connect_db()) as connection, connection:
            cursor = connection.execute(
                "INSERT INTO tags (name, color, created_at) VALUES (?, ?, ?)",
                (*fields, datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
            )
            tag_id = cursor.lastrowid
        return jsonify(ok=True, id=tag_id), 201
    except sqlite3.IntegrityError:
        return tag_error("duplicate", 409)
    except sqlite3.Error:
        app.logger.exception("Create tag failed")
        return tag_error("database", 500)


@app.post("/tags/<int:tag_id>/update")
def update_tag(tag_id):
    if not 1 <= tag_id <= 2**63 - 1:
        return tag_error("not_found", 404)
    fields = tag_fields()
    if fields is None:
        return tag_error("invalid", 400)
    try:
        with closing(connect_db()) as connection, connection:
            cursor = connection.execute(
                "UPDATE tags SET name = ?, color = ? WHERE id = ?", (*fields, tag_id)
            )
            if cursor.rowcount == 0:
                return tag_error("not_found", 404)
        return jsonify(ok=True)
    except sqlite3.IntegrityError:
        return tag_error("duplicate", 409)
    except sqlite3.Error:
        app.logger.exception("Update tag failed")
        return tag_error("database", 500)


@app.post("/tags/<int:tag_id>/delete")
def delete_tag(tag_id):
    if not 1 <= tag_id <= 2**63 - 1:
        return tag_error("not_found", 404)
    try:
        with closing(connect_db()) as connection, connection:
            cursor = connection.execute("DELETE FROM tags WHERE id = ?", (tag_id,))
            if cursor.rowcount == 0:
                return tag_error("not_found", 404)
        return jsonify(ok=True)
    except sqlite3.Error:
        app.logger.exception("Delete tag failed")
        return tag_error("database", 500)


@app.post("/notes/<int:note_id>/tags/<int:tag_id>")
def set_note_tag(note_id, tag_id):
    assigned = request.form.get("assigned", type=int)
    if assigned not in (0, 1):
        return tag_error("invalid", 400)
    if not all(1 <= value <= 2**63 - 1 for value in (note_id, tag_id)):
        return tag_error("not_found", 404)
    try:
        with closing(connect_db()) as connection, connection:
            # Serialize the existence checks with the relationship mutation.
            connection.execute("BEGIN IMMEDIATE")
            if (connection.execute("SELECT 1 FROM notes WHERE id = ? AND deleted_at IS NULL", (note_id,)).fetchone() is None
                    or connection.execute("SELECT 1 FROM tags WHERE id = ?", (tag_id,)).fetchone() is None):
                return tag_error("not_found", 404)
            if assigned:
                connection.execute("""
                    INSERT INTO note_tags (note_id, tag_id) VALUES (?, ?)
                    ON CONFLICT(note_id, tag_id) DO NOTHING
                """, (note_id, tag_id))
            else:
                connection.execute("DELETE FROM note_tags WHERE note_id = ? AND tag_id = ?", (note_id, tag_id))
        return jsonify(ok=True, assigned=assigned)
    except sqlite3.Error:
        app.logger.exception("Set note tag failed")
        return tag_error("database", 500)


