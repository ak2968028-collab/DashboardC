"""Replays backed-up blog posts from media/blog/posts.json and media/blog/covers/ into PostgreSQL."""
import os
import sys
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db_connection import engine  # noqa: E402
from app.api.service.blog_svc.media_store import load_blog_backups, read_cover_bytes  # noqa: E402
from app.database.models import BlogPost, User  # noqa: E402


def _parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None


def load_blog_posts_to_db():
    """Inserts backed-up blog posts whose slugs are not yet present in `blog_posts`."""
    entries = load_blog_backups()
    if not entries:
        print("No saved blog posts in media/blog/posts.json; skipping.")
        return

    with engine.begin() as conn:
        user_ids = dict(conn.execute(select(User.username, User.id)).all())
        existing_slugs = set(conn.execute(select(BlogPost.slug)).scalars())

        inserted = 0
        for entry in entries:
            slug = entry.get("slug")
            if not slug or slug in existing_slugs:
                continue

            cover_data = read_cover_bytes(entry.get("cover_file"))
            cover_filename = entry.get("cover_filename") if cover_data is not None else None
            cover_type = entry.get("cover_type") if cover_data is not None else None

            row = {
                "slug": slug,
                "title": entry["title"],
                "excerpt": entry.get("excerpt"),
                "body": entry["body"],
                "category": entry.get("category") or "Update",
                "published": bool(entry.get("published")),
                "published_at": _parse_dt(entry.get("published_at")),
                "author_id": user_ids.get(entry.get("author_username")),
                "cover_filename": cover_filename,
                "cover_type": cover_type,
                "cover_data": cover_data,
            }
            created_at = _parse_dt(entry.get("created_at"))
            if created_at is not None:
                row["created_at"] = created_at

            stmt = insert(BlogPost).values(**row).on_conflict_do_nothing(index_elements=["slug"])
            res = conn.execute(stmt)
            if res.rowcount:
                inserted += 1
                existing_slugs.add(slug)

    print(f"Loaded {inserted} blog post(s) from media/blog/ ({len(entries)} in backup).")


if __name__ == "__main__":
    load_blog_posts_to_db()
