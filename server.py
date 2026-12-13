"""
SYQORVA TECHNOLOGIES — Local Production-Style Backend & Static Server
Provides:
  - Static site hosting for /, /services/, /portfolio/, /admin/, /client/dashboard/
  - Real SQLite database persistence (data/syqorva.db)
  - PBKDF2 password hashing + HMAC-SHA256 token authentication (/auth/v1/*)
  - Role-based access control & client row isolation (/rest/v1/*)
  - Private file storage for resumes & project documents (/storage/v1/*)
  - /api/chat endpoint (uses GEMINI_API_KEY/OPENAI_API_KEY env vars if set, else FAQ mode)
  - /api/health endpoint for automatic local-backend detection when cloud Supabase is not set
"""

import base64
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import time
import urllib.parse
import urllib.request
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
STORAGE_DIR = DATA_DIR / "storage"
DB_PATH = DATA_DIR / "syqorva.db"
SECRET_PATH = DATA_DIR / ".jwt_secret"

FOUNDER_ADMIN_EMAIL = "sakshiydv788@gmail.com"
PORT = int(os.environ.get("PORT", "4173"))


def ensure_dirs_and_secret() -> bytes:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    for bucket in ("resumes", "project-documents", "portfolio-assets"):
        (STORAGE_DIR / bucket).mkdir(parents=True, exist_ok=True)
    if SECRET_PATH.exists():
        return SECRET_PATH.read_bytes().strip()
    secret = secrets.token_hex(32).encode("utf-8")
    SECRET_PATH.write_bytes(secret)
    return secret


JWT_SECRET = ensure_dirs_and_secret()


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    with get_db() as conn:
        conn.executescript(
            """
            create table if not exists profiles (
              id text primary key,
              email text not null unique,
              password_hash text not null,
              full_name text default '',
              company_name text default '',
              phone text default '',
              role text not null default 'client',
              created_at text not null
            );

            create table if not exists services (
              id text primary key,
              slug text not null unique,
              title text not null,
              summary text not null,
              description text not null,
              features text not null default '[]',
              benefits text not null default '[]',
              process_steps text not null default '[]',
              faqs text not null default '[]',
              sort_order integer not null default 0,
              is_published integer not null default 1,
              created_at text not null
            );

            create table if not exists portfolio_projects (
              id text primary key,
              slug text not null unique,
              title text not null,
              industry text not null,
              category text not null,
              project_type text not null,
              location text,
              description text not null,
              highlights text not null default '[]',
              screenshot_url text,
              website_url text,
              is_published integer not null default 1,
              sort_order integer not null default 0,
              created_at text not null
            );

            create table if not exists enquiries (
              id text primary key,
              name text not null,
              business_name text not null,
              email text not null,
              phone text default '',
              service_type text not null,
              complexity text,
              selected_features text not null default '[]',
              estimated_budget text,
              details text not null,
              status text not null default 'New',
              internal_notes text default '',
              assigned_project_code text default '',
              created_at text not null
            );

            create table if not exists projects (
              id text primary key,
              project_code text unique,
              client_id text,
              client_email text not null,
              project_name text not null,
              service_category text not null,
              status text not null default 'Discovery',
              progress_percent integer not null default 10,
              expected_delivery_date text,
              is_completed integer not null default 0,
              created_at text not null,
              updated_at text not null
            );

            create table if not exists project_milestones (
              id text primary key,
              project_id text not null,
              title text not null,
              due_date text,
              is_completed integer not null default 0,
              sort_order integer not null default 0,
              created_at text not null
            );

            create table if not exists project_updates (
              id text primary key,
              project_id text not null,
              author_role text not null default 'admin',
              author_name text not null,
              message text not null,
              is_client_visible integer not null default 1,
              created_at text not null
            );

            create table if not exists project_documents (
              id text primary key,
              project_id text not null,
              file_name text not null,
              storage_path text not null,
              uploaded_by text,
              created_at text not null
            );

            create table if not exists pricing_settings (
              id text primary key,
              project_type text not null unique,
              base_price real,
              per_page_price real default 0,
              basic_multiplier real not null default 1.0,
              standard_multiplier real not null default 1.25,
              advanced_multiplier real not null default 1.6,
              enterprise_multiplier real not null default 2.2,
              discount_percent real not null default 0,
              maintenance_charge real not null default 0,
              estimated_days text,
              is_configured integer not null default 0,
              updated_at text not null
            );

            create table if not exists pricing_features (
              id text primary key,
              group_name text not null,
              feature_key text not null unique,
              label text not null,
              price real default 0,
              is_active integer not null default 1,
              sort_order integer not null default 0
            );

            create table if not exists career_openings (
              id text primary key,
              slug text not null unique,
              title text not null,
              category text not null,
              location text not null default 'Remote / Hybrid',
              type text not null default 'Internship',
              description text not null,
              is_active integer not null default 0,
              created_at text not null
            );

            create table if not exists career_applications (
              id text primary key,
              opening_id text,
              applicant_name text not null,
              email text not null,
              phone text not null,
              location text not null,
              education text not null,
              skills text not null,
              position_applied text not null,
              experience text not null,
              resume_path text,
              cover_message text not null,
              status text not null default 'New',
              internal_notes text default '',
              created_at text not null
            );

            create table if not exists chatbot_faq (
              id text primary key,
              keywords text not null,
              question text not null,
              answer text not null,
              action_label text,
              action_url text,
              is_active integer not null default 1,
              sort_order integer not null default 0
            );

            create table if not exists contact_messages (
              id text primary key,
              name text not null,
              email text not null,
              phone text,
              subject text,
              message text not null,
              status text not null default 'New',
              created_at text not null
            );

            create table if not exists newsletter_subscribers (
              id text primary key,
              email text not null unique,
              language text not null default 'en',
              subscribed_at text not null
            );

            create table if not exists site_settings (
              key text primary key,
              value text not null,
              updated_at text not null
            );
            """
        )


def now_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, expected_hex = stored.split("$", 1)
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
        return hmac.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


def b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def b64url_decode(val: str) -> bytes:
    pad = "=" * ((4 - len(val) % 4) % 4)
    return base64.urlsafe_b64decode(val + pad)


def create_token(user_id: str, email: str, role: str, ttl: int = 86400) -> str:
    header = b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode("utf-8"))
    payload = b64url_encode(
        json.dumps(
            {"sub": user_id, "email": email, "role": role, "exp": int(time.time()) + ttl}
        ).encode("utf-8")
    )
    msg = f"{header}.{payload}".encode("ascii")
    sig = b64url_encode(hmac.new(JWT_SECRET, msg, hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"


def verify_token(token: str) -> dict | None:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        header, payload, sig = parts
        msg = f"{header}.{payload}".encode("ascii")
        expected = b64url_encode(hmac.new(JWT_SECRET, msg, hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected):
            return None
        data = json.loads(b64url_decode(payload).decode("utf-8"))
        if int(data.get("exp", 0)) < int(time.time()):
            return None
        return data
    except Exception:
        return None


JSON_COLS = {"features", "benefits", "process_steps", "faqs", "highlights", "selected_features", "value"}
BOOL_COLS = {"is_published", "is_completed", "is_client_visible", "is_configured", "is_active"}


def row_to_dict(row: sqlite3.Row) -> dict:
    d = dict(row)
    d.pop("password_hash", None)
    for k in list(d.keys()):
        if k in JSON_COLS and isinstance(d[k], str):
            try:
                d[k] = json.loads(d[k])
            except Exception:
                pass
        elif k in BOOL_COLS:
            d[k] = bool(d[k])
    return d


def sanitize_storage_path(bucket: str, rel_path: str) -> Path | None:
    clean = rel_path.lstrip("/").replace("\\", "/")
    if ".." in clean.split("/"):
        return None
    target = (STORAGE_DIR / bucket / clean).resolve()
    bucket_root = (STORAGE_DIR / bucket).resolve()
    if not str(target).startswith(str(bucket_root)):
        return None
    return target


class SyqorvaHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def log_message(self, format, *args):
        # Keep logs clean
        pass

    def end_headers(self):
        if self.path.endswith((".html", ".js", ".css", "/")) or "." not in urllib.parse.urlparse(self.path).path.split("/")[-1]:
            if "Cache-Control" not in self._headers_buffer_str():
                self.send_header("Cache-Control", "no-cache, must-revalidate")
        super().end_headers()

    def _headers_buffer_str(self) -> str:
        return b"".join(getattr(self, "_headers_buffer", [])).decode("latin1", errors="ignore")

    def send_json(self, status: int, payload) -> None:
        raw = json.dumps(payload).encode("utf-8") if payload is not None else b""
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if raw:
            self.wfile.write(raw)

    def read_body(self) -> bytes:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length > 6 * 1024 * 1024:
            raise ValueError("Payload too large")
        return self.rfile.read(length) if length > 0 else b""

    def read_json(self) -> dict:
        raw = self.read_body()
        return json.loads(raw.decode("utf-8")) if raw else {}

    def get_auth_user(self) -> dict | None:
        auth = self.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return None
        token = auth[7:].strip()
        claims = verify_token(token)
        if not claims:
            return None
        with get_db() as conn:
            row = conn.execute(
                "select id, email, full_name, company_name, role from profiles where id = ?",
                (claims["sub"],),
            ).fetchone()
            return dict(row) if row else None

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            return self.send_json(200, {"ok": True, "localBackend": True, "storage": "sqlite"})

        if path.startswith("/rest/v1/"):
            return self.handle_rest_get(path, parsed.query)

        if path.startswith("/storage/v1/object/download/"):
            return self.handle_storage_download(path, parsed.query)

        if path.startswith("/storage/v1/object/public/"):
            return self.handle_storage_public(path)

        # Clean directory routing for /, /services/, /portfolio/, /admin/, /client/dashboard/
        candidate = ROOT_DIR / path.lstrip("/")
        if path != "/" and not candidate.exists():
            if not Path(path).suffix and (ROOT_DIR / path.lstrip("/") / "index.html").exists():
                self.path = path.rstrip("/") + "/index.html"
            elif (ROOT_DIR / "404.html").exists() and not path.startswith("/assets/"):
                raw = (ROOT_DIR / "404.html").read_bytes()
                self.send_response(404)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return

        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/chat":
            return self.handle_chat()
        if path == "/auth/v1/signup":
            return self.handle_signup()
        if path == "/auth/v1/token":
            return self.handle_login()
        if path == "/auth/v1/logout":
            return self.send_json(200, {"ok": True})
        if path == "/auth/v1/user":
            return self.handle_update_password()
        if path.startswith("/rest/v1/"):
            return self.handle_rest_post(path)
        if path.startswith("/storage/v1/object/sign/"):
            return self.handle_storage_sign(path)
        if path.startswith("/storage/v1/object/"):
            return self.handle_storage_upload(path)

        return self.send_json(404, {"error": "Endpoint not found"})

    def do_PATCH(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/rest/v1/"):
            return self.handle_rest_patch(parsed.path, parsed.query)
        return self.send_json(404, {"error": "Endpoint not found"})

    # ---------------- Auth Handlers ----------------
    def handle_signup(self):
        try:
            body = self.read_json()
        except Exception:
            return self.send_json(400, {"error": "Invalid JSON body"})

        email = str(body.get("email") or "").strip().lower()
        password = str(body.get("password") or "")
        meta = body.get("data") if isinstance(body.get("data"), dict) else {}
        full_name = str(meta.get("full_name") or "").strip()
        company_name = str(meta.get("company_name") or "").strip()

        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            return self.send_json(400, {"error": "Please enter a valid email address."})
        if len(password) < 6:
            return self.send_json(400, {"error": "Password must be at least 6 characters."})

        role = "admin" if email == FOUNDER_ADMIN_EMAIL else "client"
        uid = str(uuid.uuid4())
        pw_hash = hash_password(password)
        created = now_iso()

        with get_db() as conn:
            existing = conn.execute("select id from profiles where lower(email) = ?", (email,)).fetchone()
            if existing:
                return self.send_json(400, {"error": "An account with this email already exists."})
            conn.execute(
                """
                insert into profiles (id, email, password_hash, full_name, company_name, role, created_at)
                values (?, ?, ?, ?, ?, ?, ?)
                """,
                (uid, email, pw_hash, full_name, company_name, role, created),
            )

        token = create_token(uid, email, role)
        return self.send_json(
            200,
            {
                "access_token": token,
                "expires_in": 86400,
                "user": {"id": uid, "email": email, "role": role},
            },
        )

    def handle_login(self):
        try:
            body = self.read_json()
        except Exception:
            return self.send_json(400, {"error": "Invalid JSON body"})

        email = str(body.get("email") or "").strip().lower()
        password = str(body.get("password") or "")

        with get_db() as conn:
            row = conn.execute("select * from profiles where lower(email) = ?", (email,)).fetchone()
        if not row or not verify_password(password, row["password_hash"]):
            return self.send_json(401, {"error": "Invalid email or password."})

        token = create_token(row["id"], row["email"], row["role"])
        return self.send_json(
            200,
            {
                "access_token": token,
                "expires_in": 86400,
                "user": {"id": row["id"], "email": row["email"], "role": row["role"]},
            },
        )

    def handle_update_password(self):
        user = self.get_auth_user()
        if not user:
            return self.send_json(401, {"error": "Authentication required."})
        try:
            body = self.read_json()
        except Exception:
            return self.send_json(400, {"error": "Invalid JSON body"})
        new_pw = str(body.get("password") or "")
        if len(new_pw) < 6:
            return self.send_json(400, {"error": "Password must be at least 6 characters."})
        pw_hash = hash_password(new_pw)
        with get_db() as conn:
            conn.execute("update profiles set password_hash = ? where id = ?", (pw_hash, user["id"]))
        return self.send_json(200, {"ok": True})

    # ---------------- REST GET ----------------
    def handle_rest_get(self, path: str, query_str: str):
        table = path.removeprefix("/rest/v1/").strip("/")
        params = urllib.parse.parse_qs(query_str)
        user = self.get_auth_user()
        is_admin = bool(user and user["role"] == "admin")

        public_tables = {
            "services",
            "portfolio_projects",
            "pricing_settings",
            "pricing_features",
            "career_openings",
            "chatbot_faq",
            "site_settings",
        }
        admin_only_tables = {"enquiries", "career_applications", "newsletter_subscribers", "contact_messages"}
        auth_scoped_tables = {"profiles", "projects", "project_milestones", "project_updates", "project_documents"}

        if table not in public_tables | admin_only_tables | auth_scoped_tables:
            return self.send_json(404, {"error": "Unknown table"})

        if table in admin_only_tables and not is_admin:
            return self.send_json(403, {"error": "Admin privileges required."})

        if table in auth_scoped_tables and not user:
            return self.send_json(401, {"error": "Authentication required."})

        clauses = []
        args = []

        # Parse simple Supabase eq filters e.g. ?id=eq.123
        for key, vals in params.items():
            if key in {"select", "order"}:
                continue
            v = vals[0]
            if v.startswith("eq.") and re.match(r"^[a-zA-Z0-9_]+$", key):
                val = v[3:]
                if val == "true":
                    val = 1
                elif val == "false":
                    val = 0
                clauses.append(f"{key} = ?")
                args.append(val)

        # Enforce server-side row isolation
        if table == "profiles" and not is_admin:
            clauses.append("id = ?")
            args.append(user["id"])
        elif table == "projects" and not is_admin:
            clauses.append("(client_id = ? or lower(client_email) = lower(?))")
            args.extend([user["id"], user["email"]])
        elif table in {"project_milestones", "project_updates", "project_documents"} and not is_admin:
            clauses.append(
                "project_id in (select id from projects where client_id = ? or lower(client_email) = lower(?))"
            )
            args.extend([user["id"], user["email"]])
            if table == "project_updates":
                clauses.append("is_client_visible = 1")
        elif table in {"services", "portfolio_projects", "career_openings", "chatbot_faq"} and not is_admin:
            active_col = "is_active" if table in {"career_openings", "chatbot_faq"} else "is_published"
            clauses.append(f"{active_col} = 1")

        where_sql = f" where {' and '.join(clauses)}" if clauses else ""
        order_sql = ""
        if "order" in params:
            order_raw = params["order"][0]
            if re.match(r"^[a-zA-Z0-9_]+\.(asc|desc)$", order_raw):
                col, dir_ = order_raw.split(".")
                order_sql = f" order by {col} {dir_}"

        with get_db() as conn:
            rows = conn.execute(f"select * from {table}{where_sql}{order_sql}", args).fetchall()
        return self.send_json(200, [row_to_dict(r) for r in rows])

    # ---------------- REST POST ----------------
    def handle_rest_post(self, path: str):
        table = path.removeprefix("/rest/v1/").strip("/")
        try:
            body = self.read_json()
        except Exception:
            return self.send_json(400, {"error": "Invalid JSON"})

        user = self.get_auth_user()
        is_admin = bool(user and user["role"] == "admin")

        public_insert_tables = {"enquiries", "newsletter_subscribers", "career_applications", "contact_messages"}
        admin_write_tables = {
            "services",
            "portfolio_projects",
            "projects",
            "project_milestones",
            "project_documents",
            "pricing_settings",
            "pricing_features",
            "career_openings",
            "chatbot_faq",
            "site_settings",
        }

        if table in public_insert_tables:
            pass
        elif table == "project_updates":
            if not user:
                return self.send_json(401, {"error": "Authentication required."})
            if not is_admin:
                proj_id = body.get("project_id")
                with get_db() as conn:
                    own = conn.execute(
                        "select id from projects where id = ? and (client_id = ? or lower(client_email) = lower(?))",
                        (proj_id, user["id"], user["email"]),
                    ).fetchone()
                if not own:
                    return self.send_json(403, {"error": "Forbidden project access."})
                body["author_role"] = "client"
                body["is_client_visible"] = 1
        elif table in admin_write_tables:
            if not is_admin:
                return self.send_json(403, {"error": "Admin privileges required."})
        else:
            return self.send_json(404, {"error": "Unknown table"})

        # Validate emails where present
        if "email" in body and body["email"]:
            if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", str(body["email"]).strip()):
                return self.send_json(400, {"error": "Invalid email address."})

        # Normalize & insert
        record = dict(body)
        if table != "site_settings" and "id" not in record:
            record["id"] = str(uuid.uuid4())
        ts = now_iso()
        if table in {"enquiries", "projects", "project_milestones", "project_updates", "project_documents", "career_openings", "career_applications", "contact_messages", "services", "portfolio_projects"}:
            record.setdefault("created_at", ts)
        if table in {"projects", "pricing_settings", "site_settings"}:
            record["updated_at"] = ts
        if table == "newsletter_subscribers":
            record.setdefault("subscribed_at", ts)

        # Prevent client injecting admin/approved statuses on public tables
        if table == "enquiries" and not is_admin:
            record["status"] = "New"
            record["internal_notes"] = ""
            record["assigned_project_code"] = ""
        if table == "career_applications" and not is_admin:
            record["status"] = "New"
            record["internal_notes"] = ""

        cols = []
        vals = []
        with get_db() as conn:
            table_cols = {r[1] for r in conn.execute(f"pragma table_info({table})").fetchall()}
            for k, v in record.items():
                if k not in table_cols:
                    continue
                cols.append(k)
                if k in JSON_COLS:
                    vals.append(json.dumps(v))
                elif k in BOOL_COLS:
                    vals.append(1 if v else 0)
                else:
                    vals.append(v)

            placeholders = ", ".join(["?"] * len(cols))
            col_sql = ", ".join(cols)
            prefer = self.headers.get("Prefer", "")
            conflict_sql = "or replace " if "merge-duplicates" in prefer else ""
            try:
                conn.execute(f"insert {conflict_sql}into {table} ({col_sql}) values ({placeholders})", vals)
            except sqlite3.IntegrityError as exc:
                msg = str(exc)
                if "UNIQUE" in msg:
                    return self.send_json(409, {"code": "23505", "message": "Duplicate record already exists."})
                return self.send_json(400, {"message": msg})

            if table != "site_settings":
                row = conn.execute(f"select * from {table} where id = ?", (record["id"],)).fetchone()
                return self.send_json(201, [row_to_dict(row)] if row else [])
            return self.send_json(201, [record])

    # ---------------- REST PATCH ----------------
    def handle_rest_patch(self, path: str, query_str: str):
        table = path.removeprefix("/rest/v1/").strip("/")
        user = self.get_auth_user()
        if not user or user["role"] != "admin":
            return self.send_json(403, {"error": "Admin privileges required."})

        params = urllib.parse.parse_qs(query_str)
        id_vals = params.get("id", [])
        if not id_vals or not id_vals[0].startswith("eq."):
            return self.send_json(400, {"error": "Missing id=eq.<id> filter"})
        target_id = id_vals[0][3:]

        body = self.read_json()
        with get_db() as conn:
            table_cols = {r[1] for r in conn.execute(f"pragma table_info({table})").fetchall()}
            sets = []
            args = []
            for k, v in body.items():
                if k not in table_cols or k == "id":
                    continue
                sets.append(f"{k} = ?")
                if k in JSON_COLS:
                    args.append(json.dumps(v))
                elif k in BOOL_COLS:
                    args.append(1 if v else 0)
                else:
                    args.append(v)
            if not sets:
                return self.send_json(400, {"error": "No valid columns to update"})
            args.append(target_id)
            conn.execute(f"update {table} set {', '.join(sets)} where id = ?", args)
            row = conn.execute(f"select * from {table} where id = ?", (target_id,)).fetchone()
        return self.send_json(200, [row_to_dict(row)] if row else [])

    # ---------------- Private & Portfolio Storage ----------------
    def handle_storage_upload(self, path: str):
        rest = path.removeprefix("/storage/v1/object/").lstrip("/")
        parts = rest.split("/", 1)
        if len(parts) != 2:
            return self.send_json(400, {"error": "Invalid storage path"})
        bucket, rel_path = parts
        if bucket not in {"resumes", "project-documents", "portfolio-assets"}:
            return self.send_json(404, {"error": "Unknown bucket"})

        user = self.get_auth_user()
        is_admin = bool(user and user["role"] == "admin")
        if bucket != "resumes" and not is_admin:
            return self.send_json(403, {"error": "Admin privileges required."})

        if bucket == "resumes" and not re.search(r"\.(pdf|doc|docx)$", rel_path, re.I):
            return self.send_json(400, {"error": "Only PDF, DOC, and DOCX files are allowed."})

        target = sanitize_storage_path(bucket, rel_path)
        if not target:
            return self.send_json(400, {"error": "Invalid file path"})

        raw = self.read_body()
        if bucket == "resumes" and len(raw) > 5 * 1024 * 1024:
            return self.send_json(400, {"error": "Resume file exceeds 5 MB limit."})

        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
        return self.send_json(200, {"Key": f"{bucket}/{rel_path}"})

    def handle_storage_sign(self, path: str):
        rest = path.removeprefix("/storage/v1/object/sign/").lstrip("/")
        parts = rest.split("/", 1)
        if len(parts) != 2:
            return self.send_json(400, {"error": "Invalid storage sign path"})
        bucket, rel_path = parts
        user = self.get_auth_user()
        if not user:
            return self.send_json(401, {"error": "Authentication required."})
        if bucket == "resumes" and user["role"] != "admin":
            return self.send_json(403, {"error": "Admin privileges required."})
        if bucket == "project-documents" and user["role"] != "admin":
            proj_id = rel_path.split("/", 1)[0]
            with get_db() as conn:
                own = conn.execute(
                    "select id from projects where id = ? and (client_id = ? or lower(client_email) = lower(?))",
                    (proj_id, user["id"], user["email"]),
                ).fetchone()
            if not own:
                return self.send_json(403, {"error": "Forbidden document access."})

        exp = int(time.time()) + 300
        sig = hmac.new(JWT_SECRET, f"{bucket}/{rel_path}:{exp}".encode("utf-8"), hashlib.sha256).hexdigest()
        qs = urllib.parse.urlencode({"exp": str(exp), "sig": sig})
        return self.send_json(200, {"signedURL": f"/object/download/{bucket}/{rel_path}?{qs}"})

    def handle_storage_download(self, path: str, query_str: str):
        rest = path.removeprefix("/storage/v1/object/download/").lstrip("/")
        parts = rest.split("/", 1)
        if len(parts) != 2:
            return self.send_json(400, {"error": "Invalid download path"})
        bucket, rel_path = parts
        params = urllib.parse.parse_qs(query_str)
        exp = int((params.get("exp") or ["0"])[0])
        sig = (params.get("sig") or [""])[0]
        expected = hmac.new(JWT_SECRET, f"{bucket}/{rel_path}:{exp}".encode("utf-8"), hashlib.sha256).hexdigest()
        if exp < int(time.time()) or not hmac.compare_digest(sig, expected):
            return self.send_json(403, {"error": "Invalid or expired download URL."})

        target = sanitize_storage_path(bucket, rel_path)
        if not target or not target.exists():
            return self.send_json(404, {"error": "File not found."})

        raw = target.read_bytes()
        ctype, _ = mimetypes.guess_type(str(target))
        self.send_response(200)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Disposition", f'attachment; filename="{target.name}"')
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def handle_storage_public(self, path: str):
        rest = path.removeprefix("/storage/v1/object/public/").lstrip("/")
        parts = rest.split("/", 1)
        if len(parts) != 2 or parts[0] != "portfolio-assets":
            return self.send_json(403, {"error": "Private bucket"})
        target = sanitize_storage_path(parts[0], parts[1])
        if not target or not target.exists():
            return self.send_json(404, {"error": "Not found"})
        raw = target.read_bytes()
        ctype, _ = mimetypes.guess_type(str(target))
        self.send_response(200)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    # ---------------- SYQORVA AI API Endpoint ----------------
    def handle_chat(self):
        try:
            body = self.read_json()
        except Exception:
            return self.send_json(400, {"error": "Invalid JSON"})

        message = str(body.get("message") or "").strip()
        if not message or len(message) > 1200:
            return self.send_json(400, {"error": "Message must be between 1 and 1200 characters."})

        gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not gemini_key:
            return self.send_json(200, {"configured": False, "mode": "faq", "reply": None})

        req_payload = json.dumps(
            {
                "contents": [{"role": "user", "parts": [{"text": message}]}],
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={urllib.parse.quote(gemini_key)}",
            data=req_payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
            return self.send_json(200, {"configured": True, "mode": "ai", "reply": text})
        except Exception:
            return self.send_json(200, {"configured": False, "mode": "faq", "reply": None})


if __name__ == "__main__":
    import socket

    init_db()
    host = os.environ.get("HOST", "0.0.0.0")
    server = ThreadingHTTPServer((host, PORT), SyqorvaHandler)
    print(f"SYQORVA TECHNOLOGIES server running on http://127.0.0.1:{PORT}/")
    try:
        lan_ip = socket.gethostbyname(socket.gethostname())
        if lan_ip and not lan_ip.startswith("127."):
            print(f"Open on phone (same Wi-Fi): http://{lan_ip}:{PORT}/")
    except Exception:
        pass
    server.serve_forever()
