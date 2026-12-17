from pathlib import Path
from flask import Flask, has_request_context, request
from flask.json.provider import DefaultJSONProvider
from .db import public_times


class WorkspaceJSON(DefaultJSONProvider):
    def response(self, *args, **kwargs):
        # Preserve raw data in backups. Normal responses are projected once,
        # after note revision hashes have been computed from the database.
        if has_request_context() and request.endpoint not in ('export_data', 'common_v1_export_data'):
            args, kwargs = public_times(args), public_times(kwargs)
        return super().response(*args, **kwargs)



ROOT = Path(__file__).resolve().parents[1]
app = Flask(__name__, template_folder=str(ROOT/'templates'), static_folder=str(ROOT/'static'))
app.json = WorkspaceJSON(app)
app.config['MAX_CONTENT_LENGTH'] = 8 * 1024 * 1024
