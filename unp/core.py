from pathlib import Path
from flask import Flask
ROOT = Path(__file__).resolve().parents[1]
app = Flask(__name__, template_folder=str(ROOT/'templates'), static_folder=str(ROOT/'static'))
app.config['MAX_CONTENT_LENGTH'] = 8 * 1024 * 1024
