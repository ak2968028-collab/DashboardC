"""Keeps media/blog/posts.json and media/blog/covers/ in sync with admin blog posts.

When `docker compose down -v` resets PostgreSQL, script/database/blog/blog_posts.py
replays every entry in media/blog/posts.json (along with its cover image file under
media/blog/covers/) back into `blog_posts` so user-created blogs survive rebuilds.
"""
import fcntl
import json
import os
import re
import tempfile
from datetime import datetime
from pathlib import Path

from fastapi.concurrency import run_in_threadpool

from app.conf.logging.applog import logger
from app.conf.settings import settings

BLOG_DIR = settings.MEDIA_DIR / "blog"
POSTS_JSON = BLOG_DIR / "posts.json"
COVERS_DIR = BLOG_DIR / "covers"


def _store_paths(blog_dir: Path | None = None) -> tuple[Path, Path, Path, Path]:
    root = blog_dir or BLOG_DIR
    return root, root / "posts.json", root / "covers", root / ".blog_posts.lock"


def _safe_filename(slug: str, filename: str) -> str:
    base = Path(filename).name
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._") or "cover"
    safe_slug = re.sub(r"[^a-z0-9_-]+", "-", slug.lower()).strip("-") or "post"
    return f"{safe_slug}_{cleaned}"


def _read_store_sync(posts_json: Path) -> dict:
    if not posts_json.exists():
        return {"posts": {}}
    try:
        data = json.loads(posts_json.read_text(encoding="utf-8"))
        posts = data.get("posts")
        return {"posts": posts if isinstance(posts, dict) else {}}
    except Exception:
        logger.exception("Could not read %s", posts_json)
        return {"posts": {}}


def _write_store_locked(mutate_fn, blog_dir: Path | None = None):
    root, posts_json, _, lock_path = _store_paths(blog_dir)
    root.mkdir(parents=True, exist_ok=True)
    with open(lock_path, "w", encoding="utf-8") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        store = _read_store_sync(posts_json)
        result = mutate_fn(store["posts"])
        fd, tmp = tempfile.mkstemp(dir=root, prefix=".blog_posts.", suffix=".json")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(store, f, ensure_ascii=False, indent=2)
        os.chmod(tmp, 0o664)
        os.replace(tmp, posts_json)
        return result


def _write_cover_atomic(covers_dir: Path, filename: str, data: bytes):
    covers_dir.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=covers_dir, prefix=".cover.", suffix=".tmp")
    with os.fdopen(fd, "wb") as f:
        f.write(data)
    os.chmod(tmp, 0o664)
    os.replace(tmp, covers_dir / filename)


def _unlink_cover(covers_dir: Path, cover_file: str | None):
    if not cover_file:
        return
    path = covers_dir / Path(cover_file).name
    try:
        if path.exists():
            path.unlink()
    except OSError:
        logger.warning("Could not remove old blog cover %s", path)


def _iso(value: datetime | str | None) -> str | None:
    if value is None:
        return None
    if isinstance(value, str):
        return value
    return value.isoformat()


def load_blog_backups(blog_dir: Path | None = None) -> list[dict]:
    """Reads all backed-up blog entries from media/blog/posts.json."""
    _, posts_json, _, _ = _store_paths(blog_dir)
    return list(_read_store_sync(posts_json)["posts"].values())


def has_cover_backup(slug: str, blog_dir: Path | None = None) -> bool:
    """Returns True if a backed-up post already has a readable cover file on disk."""
    _, posts_json, covers_dir, _ = _store_paths(blog_dir)
    entry = _read_store_sync(posts_json)["posts"].get(slug)
    cover_file = entry.get("cover_file") if isinstance(entry, dict) else None
    return bool(cover_file and (covers_dir / Path(cover_file).name).is_file())


def read_cover_bytes(cover_file: str | None, blog_dir: Path | None = None) -> bytes | None:
    """Reads backed-up cover image bytes from media/blog/covers/ if present."""
    if not cover_file:
        return None
    _, _, covers_dir, _ = _store_paths(blog_dir)
    path = covers_dir / Path(cover_file).name
    if not path.is_file():
        return None
    return path.read_bytes()


def _save_sync(
    entry: dict,
    cover_data: bytes | None = None,
    remove_cover: bool = False,
    blog_dir: Path | None = None,
) -> dict:
    _, _, covers_dir, _ = _store_paths(blog_dir)
    slug = entry["slug"]

    def _put(posts: dict) -> dict:
        prev = posts.get(slug) if isinstance(posts.get(slug), dict) else {}
        old_cover_file = prev.get("cover_file")
        next_cover_file = old_cover_file

        if remove_cover or not entry.get("cover_filename"):
            _unlink_cover(covers_dir, old_cover_file)
            next_cover_file = None
        elif cover_data is not None:
            next_cover_file = _safe_filename(slug, entry["cover_filename"])
            if old_cover_file and old_cover_file != next_cover_file:
                _unlink_cover(covers_dir, old_cover_file)
            _write_cover_atomic(covers_dir, next_cover_file, cover_data)

        record = {
            "slug": slug,
            "title": entry["title"],
            "excerpt": entry.get("excerpt"),
            "body": entry["body"],
            "category": entry["category"],
            "published": bool(entry.get("published")),
            "published_at": _iso(entry.get("published_at")),
            "created_at": _iso(entry.get("created_at")) or prev.get("created_at"),
            "author_username": entry.get("author_username") or prev.get("author_username"),
            "cover_filename": entry.get("cover_filename"),
            "cover_type": entry.get("cover_type"),
            "cover_file": next_cover_file,
        }
        posts[slug] = record
        return record

    return _write_store_locked(_put, blog_dir=blog_dir)


def _remove_sync(slug: str, blog_dir: Path | None = None) -> bool:
    _, _, covers_dir, _ = _store_paths(blog_dir)

    def _del(posts: dict) -> bool:
        prev = posts.pop(slug, None)
        if isinstance(prev, dict):
            _unlink_cover(covers_dir, prev.get("cover_file"))
            return True
        return False

    return _write_store_locked(_del, blog_dir=blog_dir)


async def save_blog_backup(
    post,
    author_username: str | None,
    cover_data: bytes | None = None,
    remove_cover: bool = False,
    created_at: datetime | str | None = None,
    blog_dir: Path | None = None,
) -> dict:
    """Writes or updates a blog post backup entry in media/blog/ off the event loop."""
    entry = {
        "slug": post.slug,
        "title": post.title,
        "excerpt": post.excerpt,
        "body": post.body,
        "category": post.category,
        "published": bool(post.published),
        "published_at": post.published_at,
        "created_at": created_at if created_at is not None else getattr(post, "created_at", None),
        "author_username": author_username,
        "cover_filename": post.cover_filename,
        "cover_type": post.cover_type,
    }
    return await run_in_threadpool(_save_sync, entry, cover_data, remove_cover, blog_dir)


async def remove_blog_backup(slug: str, blog_dir: Path | None = None) -> bool:
    """Removes a deleted blog post and its cover file from media/blog/ off the event loop."""
    return await run_in_threadpool(_remove_sync, slug, blog_dir)
